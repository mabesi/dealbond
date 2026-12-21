#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{token, Address, BytesN, Env};

const START_TIME: u64 = 1_000_000;
const DEADLINE: u64 = START_TIME + 3_600;

struct Setup<'a> {
    env: Env,
    contract: Address,
    client: DealBondClient<'a>,
    token: token::Client<'a>,
    token_admin: token::StellarAssetClient<'a>,
    buyer: Address,
    store: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START_TIME);

    let contract = env.register(DealBond, ());
    let client = DealBondClient::new(&env, &contract);

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token = token::Client::new(&env, &sac.address());
    let token_admin = token::StellarAssetClient::new(&env, &sac.address());

    let buyer = Address::generate(&env);
    let store = Address::generate(&env);
    token_admin.mint(&buyer, &1_000);
    token_admin.mint(&store, &1_000);

    Setup {
        env,
        contract,
        client,
        token,
        token_admin,
        buyer,
        store,
    }
}

fn hash(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

impl Setup<'_> {
    fn open_default(&self) -> u64 {
        self.client.open_deal(
            &self.buyer,
            &self.store,
            &self.token.address,
            &100,
            &DEADLINE,
            &hash(&self.env, 0xaa),
        )
    }
}

#[test]
fn guarantee_is_twenty_percent() {
    let env = Env::default();
    let contract = env.register(DealBond, ());
    let client = DealBondClient::new(&env, &contract);
    assert_eq!(client.guarantee_for(&100), 20);
    assert_eq!(client.guarantee_for(&10), 2);
    assert_eq!(client.guarantee_for(&7), 1);
    assert_eq!(client.guarantee_for(&4), 0);
}

#[test]
fn open_deal_locks_buyer_amount_and_store_guarantee() {
    let s = setup();
    let id = s.open_default();
    assert_eq!(id, 1);

    // Buyer locked 100, store locked 20% = 20, all held by the contract.
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 980);
    assert_eq!(s.token.balance(&s.contract), 120);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.buyer, s.buyer);
    assert_eq!(deal.store, s.store);
    assert_eq!(deal.amount, 100);
    assert_eq!(deal.guarantee, 20);
    assert_eq!(deal.deadline, DEADLINE);
    assert_eq!(deal.status, DealStatus::Open);
    assert_eq!(deal.receipt_hash, None);
    assert!(!deal.buyer_received);

    // A second deal gets the next sequential id.
    let id2 = s.client.open_deal(
        &s.buyer,
        &s.store,
        &s.token.address,
        &50,
        &DEADLINE,
        &hash(&s.env, 0xbb),
    );
    assert_eq!(id2, 2);
    assert_eq!(s.token.balance(&s.contract), 120 + 60);
}

#[test]
fn open_deal_rejects_invalid_inputs() {
    let s = setup();
    let token = s.token.address.clone();

    // Zero and negative amounts.
    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &0,
            &DEADLINE,
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &-10,
            &DEADLINE,
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidAmount))
    );
    // Amount too small to produce a guarantee (20% of 4 rounds down to 0).
    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &4,
            &DEADLINE,
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidAmount))
    );
    // Deadline must be in the future.
    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &100,
            &START_TIME,
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidDeadline))
    );
    assert!(s.client.try_get_deal(&1).is_err());
}

#[test]
fn receipt_alone_does_not_release_the_escrow() {
    let s = setup();
    let id = s.open_default();
    let receipt_hash = hash(&s.env, 0xcc);

    s.client.submit_receipt(&id, &receipt_hash);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.receipt_hash, Some(receipt_hash));
    assert_eq!(deal.status, DealStatus::Open);
    assert!(!deal.buyer_received);
    // Funds are still locked in the contract.
    assert_eq!(s.token.balance(&s.contract), 120);
    assert_eq!(s.token.balance(&s.store), 980);
}

#[test]
fn confirm_received_without_receipt_fails() {
    let s = setup();
    let id = s.open_default();
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::ReceiptMissing))
    );
    assert_eq!(s.token.balance(&s.contract), 120);
}

#[test]
fn receipt_and_received_confirmation_release_both_locks() {
    let s = setup();
    let id = s.open_default();
    let receipt_hash = hash(&s.env, 0xcc);

    s.client.submit_receipt(&id, &receipt_hash);
    s.client.confirm_received(&id);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Released);
    assert!(deal.buyer_received);
    assert_eq!(deal.receipt_hash, Some(receipt_hash));

    // Buyer paid 100. Store got the 100 and its 20 guarantee back: +100 net.
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 1_100);
    assert_eq!(s.token.balance(&s.contract), 0);

    // Closed deal cannot be released again or refunded.
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(
        s.client.try_submit_receipt(&id, &hash(&s.env, 0xdd)),
        Err(Ok(Error::DealNotOpen))
    );
    s.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::DealNotOpen))
    );
}

#[test]
fn receipt_guards() {
    let s = setup();
    let id = s.open_default();

    // A zero hash or the deal hash itself is not a receipt.
    assert_eq!(
        s.client.try_submit_receipt(&id, &hash(&s.env, 0x00)),
        Err(Ok(Error::InvalidReceipt))
    );
    assert_eq!(
        s.client.try_submit_receipt(&id, &hash(&s.env, 0xaa)),
        Err(Ok(Error::InvalidReceipt))
    );

    s.client.submit_receipt(&id, &hash(&s.env, 0xcc));
    assert_eq!(
        s.client.try_submit_receipt(&id, &hash(&s.env, 0xdd)),
        Err(Ok(Error::ReceiptAlreadySubmitted))
    );

    // A receipt cannot be recorded after the deadline.
    s.env.ledger().set_timestamp(DEADLINE + 1);
    let s2 = setup();
    let id2 = s2.open_default();
    s2.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s2.client.try_submit_receipt(&id2, &hash(&s2.env, 0xcc)),
        Err(Ok(Error::DeadlinePassed))
    );
}

#[test]
fn confirmation_after_deadline_fails() {
    let s = setup();
    let id = s.open_default();
    s.client.submit_receipt(&id, &hash(&s.env, 0xcc));

    s.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::DeadlinePassed))
    );
    assert_eq!(s.token.balance(&s.contract), 120);
}

#[test]
fn refund_before_deadline_fails() {
    let s = setup();
    let id = s.open_default();

    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::DeadlineNotPassed))
    );
    // Exactly at the deadline the refund still cannot be claimed.
    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::DeadlineNotPassed))
    );
    assert_eq!(s.token.balance(&s.contract), 120);
}

#[test]
fn missed_deadline_refunds_buyer_amount_plus_guarantee() {
    let s = setup();
    let id = s.open_default();

    s.env.ledger().set_timestamp(DEADLINE + 1);
    s.client.claim_refund(&id);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Refunded);
    assert!(!deal.buyer_received);

    // Buyer started with 1_000, locked 100, received 100 + 20 guarantee.
    assert_eq!(s.token.balance(&s.buyer), 1_020);
    // Store lost its 20 guarantee.
    assert_eq!(s.token.balance(&s.store), 980);
    assert_eq!(s.token.balance(&s.contract), 0);

    // Cannot claim twice.
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::DealNotOpen))
    );
}

#[test]
fn submitted_receipt_without_confirmation_still_refunds_after_deadline() {
    let s = setup();
    let id = s.open_default();
    s.client.submit_receipt(&id, &hash(&s.env, 0xcc));

    s.env.ledger().set_timestamp(DEADLINE + 1);
    s.client.claim_refund(&id);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Refunded);
    assert_eq!(s.token.balance(&s.buyer), 1_020);
    assert_eq!(s.token.balance(&s.store), 980);
    assert_eq!(s.token.balance(&s.contract), 0);
}

#[test]
fn deals_are_independent() {
    let s = setup();
    let id1 = s.open_default();
    let id2 = s.client.open_deal(
        &s.buyer,
        &s.store,
        &s.token.address,
        &50,
        &(DEADLINE + 100),
        &hash(&s.env, 0xbb),
    );

    // Release deal 1; deal 2 stays open with its own funds.
    s.client.submit_receipt(&id1, &hash(&s.env, 0xcc));
    s.client.confirm_received(&id1);
    assert_eq!(s.client.get_deal(&id1).status, DealStatus::Released);
    assert_eq!(s.client.get_deal(&id2).status, DealStatus::Open);
    assert_eq!(s.token.balance(&s.contract), 60);

    // Deal 2 expires and refunds the buyer 50 + 10 guarantee.
    s.env.ledger().set_timestamp(DEADLINE + 101);
    s.client.claim_refund(&id2);
    assert_eq!(s.client.get_deal(&id2).status, DealStatus::Refunded);
    assert_eq!(s.token.balance(&s.contract), 0);
    // Buyer started with 1_000, paid 100 for deal 1 and 50 for deal 2,
    // then got deal 2's 50 + 10 guarantee back: 910.
    assert_eq!(s.token.balance(&s.buyer), 910);
    assert_eq!(s.token.balance(&s.store), 1_090);
    let _ = s.token_admin;
}
