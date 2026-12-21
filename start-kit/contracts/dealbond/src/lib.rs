#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env};

/// The store's guarantee is 20% of the deal amount, expressed in basis points.
pub const GUARANTEE_BPS: i128 = 2_000;
const BPS_DENOMINATOR: i128 = 10_000;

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
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DealStatus {
    Open = 0,
    Released = 1,
    Refunded = 2,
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
    pub deal_hash: BytesN<32>,
    pub status: DealStatus,
    pub receipt_hash: Option<BytesN<32>>,
    pub buyer_received: bool,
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
/// Delivery proven by the store's signed receipt (its hash recorded
/// on-chain) plus the buyer's "received" confirmation unlocks both: the
/// store receives the amount and gets its guarantee back. If the deadline
/// passes without a confirmed delivery, the buyer gets the amount back plus
/// the store's guarantee.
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
            deal_hash,
            status: DealStatus::Open,
            receipt_hash: None,
            buyer_received: false,
        };
        Self::save(&env, id, &deal);
        Ok(id)
    }

    /// Records the hash of the receipt signed by the store. The store
    /// authorizes this call with its own key. This alone does not move funds.
    pub fn submit_receipt(env: Env, deal_id: u64, receipt_hash: BytesN<32>) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        deal.store.require_auth();

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if env.ledger().timestamp() > deal.deadline {
            return Err(Error::DeadlinePassed);
        }
        if deal.receipt_hash.is_some() {
            return Err(Error::ReceiptAlreadySubmitted);
        }
        if receipt_hash == zero_hash(&env) || receipt_hash == deal.deal_hash {
            return Err(Error::InvalidReceipt);
        }

        deal.receipt_hash = Some(receipt_hash);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// Buyer's "received" confirmation. With the store's receipt already
    /// recorded, this releases the escrow: the store receives the amount and
    /// its guarantee is unlocked back to it.
    pub fn confirm_received(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;
        deal.buyer.require_auth();

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if env.ledger().timestamp() > deal.deadline {
            return Err(Error::DeadlinePassed);
        }
        if deal.receipt_hash.is_none() {
            return Err(Error::ReceiptMissing);
        }

        deal.buyer_received = true;
        deal.status = DealStatus::Released;
        let token_client = token::Client::new(&env, &deal.token);
        let contract = env.current_contract_address();
        token_client.transfer(&contract, &deal.store, &deal.amount);
        token_client.transfer(&contract, &deal.store, &deal.guarantee);
        Self::save(&env, deal_id, &deal);
        Ok(())
    }

    /// After the deadline passes without a confirmed delivery, anyone may
    /// trigger the refund. Funds always go to the buyer: the locked amount
    /// plus the store's 20% guarantee.
    pub fn claim_refund(env: Env, deal_id: u64) -> Result<(), Error> {
        let mut deal = Self::load(&env, deal_id)?;

        if deal.status != DealStatus::Open {
            return Err(Error::DealNotOpen);
        }
        if env.ledger().timestamp() <= deal.deadline {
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

    /// The store's guarantee for a given deal amount: 20%, rounded down.
    pub fn guarantee_for(amount: i128) -> i128 {
        amount * GUARANTEE_BPS / BPS_DENOMINATOR
    }

    pub fn get_deal(env: Env, deal_id: u64) -> Result<Deal, Error> {
        Self::load(&env, deal_id)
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
