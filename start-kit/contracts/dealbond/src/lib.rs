#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env, Symbol,
};

/// The store's guarantee is 20% of the deal amount, expressed in basis points.
pub const GUARANTEE_BPS: i128 = 2_000;
const BPS_DENOMINATOR: i128 = 10_000;

/// Maximum inspection window allowed by the contract: 7 days, in seconds.
pub const MAX_INSPECTION_WINDOW_SECONDS: u64 = 7 * 24 * 60 * 60;

/// Short TTL bump for demo deals: threshold / extend-to in ledgers.
const TTL_THRESHOLD: u32 = 17_280;
const TTL_EXTEND_TO: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidDeadline = 2,
    DealNotFound = 3,
    DealNotOpen = 4,
    DeadlinePassed = 5,
    DeadlineNotPassed = 6,
    ReceiptMissing = 7,
    ReceiptAlreadySubmitted = 8,
    InvalidReceipt = 9,
    InvalidInspectionWindow = 10,
    InspectionWindowOpen = 11,
    InspectionWindowEnded = 12,
    RefundBlockedByReceipt = 13,
    InspectionReleaseUnavailable = 14,
    ContestAlreadyOpen = 15,
    ContestNotOpen = 16,
    ContestWindowClosed = 17,
    NoTimelyReceipt = 18,
    InvalidSplit = 19,
    StaleSplitProposal = 20,
    CannotAcceptOwnSplit = 21,
    ContestOpen = 22,
    InvalidContestReason = 23,
    NotDealParty = 24,
    SplitProposalMissing = 25,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DealStatus {
    Open = 0,
    Released = 1,
    Refunded = 2,
    Settled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deal {
    pub buyer: Address,
    pub store: Address,
    pub token: Address,
    pub amount: i128,
    pub guarantee: i128,
    pub deadline: u64,
    /// Term of the deal: how long the buyer has to confirm after a timely
    /// receipt starts the inspection window.
    pub inspection_window_seconds: u64,
    pub deal_hash: BytesN<32>,
    pub status: DealStatus,
    pub receipt_hash: Option<BytesN<32>>,
    /// Set only when a receipt is recorded before (or at) the original
    /// deadline. A late receipt never starts an inspection window.
    pub receipt_at: Option<u64>,
    pub buyer_received: bool,
    /// Contest opened by the buyer inside the inspection window.
    pub contested_at: Option<u64>,
    pub contest_reason_hash: Option<BytesN<32>>,
    /// Latest mutual split proposal while contested (buyer share in bps).
    pub proposed_split_bps: Option<u32>,
    pub split_proposed_by: Option<Address>,
}

#[contracttype]
enum DataKey {
    Deal(u64),
    NextId,
}

/// DealBond: one contract, two locks.
///
/// - DealEscrow: the buyer locks the deal amount.
/// - ResponseBond: the store locks a guarantee of 20% of the amount.
///
/// A timely receipt from the store starts the inspection window agreed at
/// opening. The buyer can confirm "received" inside the window (even after
/// the original deadline), releasing the amount and guarantee to the store.
/// Silence until the window ends releases the same funds to the store,
/// callable by anyone. If no timely receipt exists by the original deadline,
/// the buyer gets the amount back plus the store's guarantee.
#[contract]
pub struct DealBond;

#[contractimpl]
impl DealBond {
    /// Opens a deal and locks both sides atomically: the buyer's amount and
    /// the store's 20% guarantee are transferred into the contract.
    pub fn open_deal(
        env: Env,
        buyer: Address,
        store: Address,
        token: Address,
        amount: i128,
        deadline: u64,
        inspection_window_seconds: u64,
        deal_hash: BytesN<32>,
    ) -> Result<u64, Error> {
        buyer.require_auth();
        store.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let guarantee = Self::guarantee_for(amount);
        if guarantee <= 0 {
            return Err(Error::InvalidAmount);
        }
        if deadline <= env.ledger().timestamp() {
            return Err(Error::InvalidDeadline);
        }
        if inspection_window_seconds == 0 || inspection_window_seconds > MAX_INSPECTION_WINDOW_SECONDS
        {
            return Err(Error::InvalidInspectionWindow);
        }

        let token_client = token::Client::new(&env, &token);
        let contract = env.current_contract_address();
        token_client.transfer(&buyer, &contract, &amount);
        token_client.transfer(&store, &contract, &guarantee);

        let id = Self::next_id(&env);
        let deal = Deal {
            buyer,
            store,
            token,
            amount,
            guarantee,
            deadline,
            inspection_window_seconds,
            deal_hash,
            status: DealStatus::Open,
            receipt_hash: None,
            receipt_at: None,
            buyer_received: false,
            contested_at: None,
            contest_reason_hash: None,
            proposed_split_bps: None,
            split_proposed_by: None,
        };
        Self::save(&env, id, &deal);
        Ok(id)
    }

    /// Records the hash of the receipt signed by the store. The store
    /// authorizes this call with its own key. A receipt recorded before or at
    /// the original deadline starts the inspection window and stores
    /// `receipt_at`; a late receipt is recorded for audit only and starts no
    /// window. This alone does not move funds.
    pub fn submit_receipt(env: Env, deal_id: u64, receipt_hash: BytesN<32>) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        deal.store.require_auth();

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if deal.receipt_hash.is_some() {
            return Err(Error::ReceiptAlreadySubmitted);
        }
        if receipt_hash == zero_hash(&env) || receipt_hash == deal.deal_hash {
            return Err(Error::InvalidReceipt);
        }

        let now = env.ledger().timestamp();
        deal.receipt_hash = Some(receipt_hash);
        if now <= deal.deadline {
            deal.receipt_at = Some(now);
            let window_end = now + deal.inspection_window_seconds;
            env.events().publish(
                (Symbol::new(&env, "receipt_recorded"), deal_id),
                (now, window_end),
            );
        } else {
            // Late receipt: no inspection window starts and the refund path
            // stays available for the buyer.
            env.events()
                .publish((Symbol::new(&env, "receipt_late"), deal_id), now);
        }
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Buyer's "received" confirmation. Allowed while the inspection window
    /// opened by a timely receipt is open, including after the original
    /// deadline. Releases the amount and guarantee to the store.
    pub fn confirm_received(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        deal.buyer.require_auth();

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if deal.contested_at.is_some() {
            return Err(Error::ContestOpen);
        }
        let receipt_at = match deal.receipt_at {
            Some(at) => at,
            None => {
                return if deal.receipt_hash.is_none() {
                    Err(Error::ReceiptMissing)
                } else {
                    // Late receipt: no inspection window was started.
                    Err(Error::DeadlinePassed)
                };
            }
        };
        let window_end = receipt_at + deal.inspection_window_seconds;
        if env.ledger().timestamp() > window_end {
            return Err(Error::InspectionWindowEnded);
        }

        deal.buyer_received = true;
        Self::release_to_store(&env, &mut deal);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// After the deadline passes without a timely receipt (no receipt at all
    /// or only a late receipt), anyone may trigger the refund. Funds always go
    /// to the buyer: the locked amount plus the store's 20% guarantee.
    pub fn claim_refund(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if deal.contested_at.is_some() {
            return Err(Error::ContestOpen);
        }
        let now = env.ledger().timestamp();
        if let Some(receipt_at) = deal.receipt_at {
            let window_end = receipt_at + deal.inspection_window_seconds;
            if now <= window_end {
                return Err(Error::InspectionWindowOpen);
            }
            // A timely receipt's silence outcome releases to the store.
            return Err(Error::RefundBlockedByReceipt);
        }
        if now <= deal.deadline {
            return Err(Error::DeadlineNotPassed);
        }

        deal.status = DealStatus::Refunded;
        let token_client = token::Client::new(&env, &deal.token);
        let contract = env.current_contract_address();
        token_client.transfer(&contract, &deal.buyer, &deal.amount);
        token_client.transfer(&contract, &deal.buyer, &deal.guarantee);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Silence release: after the inspection window opened by a timely
    /// receipt ends without the buyer's confirmation, anyone may call this to
    /// release the amount and guarantee to the store, exactly once.
    pub fn claim_release_after_inspection(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if deal.contested_at.is_some() {
            return Err(Error::ContestOpen);
        }
        let receipt_at = match deal.receipt_at {
            Some(at) => at,
            None => return Err(Error::InspectionReleaseUnavailable),
        };
        let window_end = receipt_at + deal.inspection_window_seconds;
        if env.ledger().timestamp() <= window_end {
            return Err(Error::InspectionWindowOpen);
        }

        env.events().publish(
            (Symbol::new(&env, "inspection_release"), deal_id),
            (window_end, deal.amount + deal.guarantee),
        );
        Self::release_to_store(&env, &mut deal);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Buyer contests the delivery inside the inspection window. Only the
    /// buyer can call it; the reason text stays off-chain and only its hash is
    /// recorded. While the contest is open, every automatic outcome is frozen.
    pub fn contest_delivery(
        env: Env,
        deal_id: u64,
        reason_hash: BytesN<32>,
    ) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        deal.buyer.require_auth();

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if deal.contested_at.is_some() {
            return Err(Error::ContestAlreadyOpen);
        }
        let receipt_at = match deal.receipt_at {
            Some(at) => at,
            None => return Err(Error::NoTimelyReceipt),
        };
        let window_end = receipt_at + deal.inspection_window_seconds;
        let now = env.ledger().timestamp();
        if now > window_end {
            return Err(Error::ContestWindowClosed);
        }
        if reason_hash == zero_hash(&env) || reason_hash == deal.deal_hash {
            return Err(Error::InvalidContestReason);
        }

        deal.contested_at = Some(now);
        deal.contest_reason_hash = Some(reason_hash.clone());
        env.events().publish(
            (Symbol::new(&env, "delivery_contested"), deal_id),
            (reason_hash, now),
        );
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Store accepts the buyer's contest: the deal amount is refunded to the
    /// buyer and the guarantee returns to the store (delivery was on time).
    pub fn accept_contest(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        deal.store.require_auth();
        if deal.contested_at.is_none() {
            return Err(Error::ContestNotOpen);
        }

        deal.status = DealStatus::Settled;
        let token_client = token::Client::new(&env, &deal.token);
        let contract = env.current_contract_address();
        token_client.transfer(&contract, &deal.buyer, &deal.amount);
        token_client.transfer(&contract, &deal.store, &deal.guarantee);
        env.events().publish(
            (Symbol::new(&env, "contest_accepted"), deal_id),
            (deal.amount, deal.guarantee),
        );
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Buyer withdraws the contest: the deal settles as released, paying the
    /// amount to the store and returning the guarantee to it.
    pub fn withdraw_contest(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        deal.buyer.require_auth();
        if deal.contested_at.is_none() {
            return Err(Error::ContestNotOpen);
        }

        deal.buyer_received = true;
        Self::release_to_store(&env, &mut deal);
        env.events()
            .publish((Symbol::new(&env, "contest_withdrawn"), deal_id), deal.amount);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Either side proposes a mutual split of the deal amount while a contest
    /// is open: `buyer_share_bps` in basis points (0–10000). A new proposal
    /// replaces the previous one.
    pub fn propose_split(
        env: Env,
        deal_id: u64,
        proposer: Address,
        buyer_share_bps: u32,
    ) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        proposer.require_auth();
        if proposer != deal.buyer && proposer != deal.store {
            return Err(Error::NotDealParty);
        }
        if deal.contested_at.is_none() {
            return Err(Error::ContestNotOpen);
        }
        if buyer_share_bps > 10_000 {
            return Err(Error::InvalidSplit);
        }

        deal.proposed_split_bps = Some(buyer_share_bps);
        deal.split_proposed_by = Some(proposer);
        env.events().publish(
            (Symbol::new(&env, "split_proposed"), deal_id),
            buyer_share_bps,
        );
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// The other side accepts the exact current split proposal. A stale
    /// proposal (replaced by a newer one) or one's own proposal is refused.
    /// Buyer gets `amount * buyer_share_bps / 10000`; the rounding remainder
    /// and the guarantee go back to the store.
    pub fn accept_split(
        env: Env,
        deal_id: u64,
        accepter: Address,
        buyer_share_bps: u32,
    ) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        accepter.require_auth();
        if accepter != deal.buyer && accepter != deal.store {
            return Err(Error::NotDealParty);
        }
        if deal.contested_at.is_none() {
            return Err(Error::ContestNotOpen);
        }
        let (proposer, proposed) = match (deal.split_proposed_by.clone(), deal.proposed_split_bps) {
            (Some(by), Some(bps)) => (by, bps),
            _ => return Err(Error::SplitProposalMissing),
        };
        if accepter == proposer {
            return Err(Error::CannotAcceptOwnSplit);
        }
        if buyer_share_bps != proposed {
            return Err(Error::StaleSplitProposal);
        }

        let buyer_share = deal
            .amount
            .checked_mul(buyer_share_bps as i128)
            .ok_or(Error::InvalidSplit)?
            / 10_000;
        let store_share = deal.amount - buyer_share;
        let token_client = token::Client::new(&env, &deal.token);
        let contract = env.current_contract_address();
        token_client.transfer(&contract, &deal.buyer, &buyer_share);
        token_client.transfer(&contract, &deal.store, &store_share);
        token_client.transfer(&contract, &deal.store, &deal.guarantee);
        deal.status = DealStatus::Settled;
        env.events().publish(
            (Symbol::new(&env, "split_settled"), deal_id),
            (buyer_share_bps, buyer_share, store_share),
        );
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// The store's guarantee for a given deal amount: 20%, rounded down.
    pub fn guarantee_for(amount: i128) -> i128 {
        amount * GUARANTEE_BPS / BPS_DENOMINATOR
    }

    pub fn get_deal(env: Env, deal_id: u64) -> Result<Deal, Error> {
        Self::load(&env, deal_id)
    }

    fn release_to_store(env: &Env, deal: &mut Deal) {
        deal.status = DealStatus::Released;
        let token_client = token::Client::new(env, &deal.token);
        let contract = env.current_contract_address();
        token_client.transfer(&contract, &deal.store, &deal.amount);
        token_client.transfer(&contract, &deal.store, &deal.guarantee);
    }

    fn next_id(env: &Env) -> u64 {
        let id = env
            .storage()
            .instance()
            .get::<_, u64>(&DataKey::NextId)
            .unwrap_or(0)
            + 1;
        env.storage().instance().set(&DataKey::NextId, &id);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        id
    }

    fn load(env: &Env, deal_id: u64) -> Result<Deal, Error> {
        let key = DataKey::Deal(deal_id);
        let deal: Option<Deal> = env.storage().persistent().get(&key);
        deal.ok_or(Error::DealNotFound)
    }

    fn save(env: &Env, deal_id: u64, deal: &Deal) {
        let key = DataKey::Deal(deal_id);
        env.storage().persistent().set(&key, deal);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
}

fn zero_hash(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[0u8; 32])
}

#[cfg(test)]
mod test;
