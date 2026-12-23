#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{token, Address, BytesN, Env};

const START_TIME: u64 = 1_000_000;
const DEADLINE: u64 = START_TIME + 3_600;
const WINDOW: u64 = 600;
/// A receipt recorded 100 seconds before the original deadline.
const RECEIPT_AT: u64 = DEADLINE - 100;
const WINDOW_END: u64 = RECEIPT_AT + WINDOW;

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
        self.open_with(DEADLINE, WINDOW)
    }

    fn open_with(&self, deadline: u64, window: u64) -> u64 {
        self.client.open_deal(
            &self.buyer,
            &self.store,
            &self.token.address,
            &100,
            &deadline,
            &window,
            &hash(&self.env, 0xaa),
        )
    }

    fn submit_timely_receipt(&self, id: &u64) {
        self.env.ledger().set_timestamp(RECEIPT_AT);
        self.client.submit_receipt(id, &hash(&self.env, 0xcc));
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
    assert_eq!(deal.inspection_window_seconds, WINDOW);
    assert_eq!(deal.status, DealStatus::Open);
    assert_eq!(deal.receipt_hash, None);
    assert_eq!(deal.receipt_at, None);
    assert!(!deal.buyer_received);

    // A second deal gets the next sequential id.
    let id2 = s.client.open_deal(
        &s.buyer,
        &s.store,
        &s.token.address,
        &50,
        &DEADLINE,
        &WINDOW,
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
            &WINDOW,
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
            &WINDOW,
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
            &WINDOW,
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
            &WINDOW,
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
    assert_eq!(deal.receipt_at, Some(START_TIME));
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

// ---------------------------------------------------------------------------
// DB-009 — inspection window cases (1 to 8)
// ---------------------------------------------------------------------------

/// Case 1: timely receipt + buyer confirms inside the window, after the
/// original deadline -> released to the store.
#[test]
fn case1_timely_receipt_confirmed_inside_window_after_deadline_releases_to_store() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);

    let receipt_deal = s.client.get_deal(&id);
    assert_eq!(receipt_deal.receipt_at, Some(RECEIPT_AT));
    assert_eq!(receipt_deal.status, DealStatus::Open);

    // After the original deadline but still inside the inspection window.
    s.env.ledger().set_timestamp(DEADLINE + 1);
    assert!(DEADLINE + 1 <= WINDOW_END);
    s.client.confirm_received(&id);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Released);
    assert!(deal.buyer_received);
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 1_100);
    assert_eq!(s.token.balance(&s.contract), 0);
}

/// Case 2: timely receipt + silence past the window end -> anyone releases
/// to the store; buyer refund afterwards is refused.
#[test]
fn case2_timely_receipt_silence_past_window_releases_to_store_and_blocks_refund() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);

    s.env.ledger().set_timestamp(WINDOW_END + 1);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::RefundBlockedByReceipt))
    );

    s.client.claim_release_after_inspection(&id);
    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Released);
    assert!(!deal.buyer_received);
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 1_100);
    assert_eq!(s.token.balance(&s.contract), 0);

    // Buyer refund after the store was paid is refused.
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::DealNotOpen))
    );
}

/// Case 3: timely receipt + refund attempt during the inspection window is
/// refused (including after the original deadline).
#[test]
fn case3_refund_during_inspection_window_is_refused() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);

    // Even before the original deadline, with a timely receipt the refund is
    // blocked by the open inspection window.
    s.env.ledger().set_timestamp(DEADLINE - 1);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::InspectionWindowOpen))
    );

    // After the original deadline but inside the window.
    s.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::InspectionWindowOpen))
    );

    // Exactly at the window end the window is still open.
    s.env.ledger().set_timestamp(WINDOW_END);
    assert_eq!(
        s.client.try_claim_refund(&id),
        Err(Ok(Error::InspectionWindowOpen))
    );
    assert_eq!(s.token.balance(&s.contract), 120);
}

/// Case 4: no receipt + deadline passed -> refund value + bond to buyer
/// (unchanged behavior).
#[test]
fn case4_no_receipt_after_deadline_refunds_buyer_amount_plus_guarantee() {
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

/// Case 5: late receipt (after deadline) -> refund still works; no window
/// starts.
#[test]
fn case5_late_receipt_after_deadline_starts_no_window_and_refund_works() {
    let s = setup();
    let id = s.open_default();
    let receipt_hash = hash(&s.env, 0xcc);

    s.env.ledger().set_timestamp(DEADLINE + 1);
    s.client.submit_receipt(&id, &receipt_hash);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.receipt_hash, Some(receipt_hash));
    assert_eq!(deal.receipt_at, None);
    assert_eq!(deal.status, DealStatus::Open);

    // No window was started: confirmation is not available, and the release
    // path for a timely receipt is unavailable too.
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::DeadlinePassed))
    );
    assert_eq!(
        s.client.try_claim_release_after_inspection(&id),
        Err(Ok(Error::InspectionReleaseUnavailable))
    );

    // Refund still works and returns the value plus the bond.
    s.client.claim_refund(&id);
    assert_eq!(s.client.get_deal(&id).status, DealStatus::Refunded);
    assert_eq!(s.token.balance(&s.buyer), 1_020);
    assert_eq!(s.token.balance(&s.store), 980);
    assert_eq!(s.token.balance(&s.contract), 0);
}

/// Case 6: confirm after the window end is refused; the release still pays
/// the store once.
#[test]
fn case6_confirm_after_window_end_refused_and_release_pays_store_once() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);

    s.env.ledger().set_timestamp(WINDOW_END + 1);
    assert_eq!(
        s.client.try_confirm_received(&id),
        Err(Ok(Error::InspectionWindowEnded))
    );
    assert_eq!(s.token.balance(&s.contract), 120);

    s.client.claim_release_after_inspection(&id);
    assert_eq!(s.client.get_deal(&id).status, DealStatus::Released);
    assert_eq!(s.token.balance(&s.store), 1_100);
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.contract), 0);

    assert_eq!(
        s.client.try_claim_release_after_inspection(&id),
        Err(Ok(Error::DealNotOpen))
    );
}

/// Case 7: double release / release-then-refund / refund-then-release are all
/// refused after the first terminal payout.
#[test]
fn case7_terminal_payouts_refuse_double_release_and_cross_claims() {
    // Path A: buyer confirms, then every other payout path is refused.
    let a = setup();
    let id_a = a.open_default();
    a.submit_timely_receipt(&id_a);
    a.client.confirm_received(&id_a);
    a.env.ledger().set_timestamp(WINDOW_END + 1);
    assert_eq!(
        a.client.try_claim_release_after_inspection(&id_a),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(a.client.try_claim_refund(&id_a), Err(Ok(Error::DealNotOpen)));
    assert_eq!(
        a.client.try_confirm_received(&id_a),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(a.token.balance(&a.buyer), 900);
    assert_eq!(a.token.balance(&a.store), 1_100);

    // Path B: silence release to store, then confirm/release/refund refused.
    let b = setup();
    let id_b = b.open_default();
    b.submit_timely_receipt(&id_b);
    b.env.ledger().set_timestamp(WINDOW_END + 1);
    b.client.claim_release_after_inspection(&id_b);
    assert_eq!(
        b.client.try_claim_release_after_inspection(&id_b),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(b.client.try_claim_refund(&id_b), Err(Ok(Error::DealNotOpen)));
    assert_eq!(
        b.client.try_confirm_received(&id_b),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(b.token.balance(&b.buyer), 900);
    assert_eq!(b.token.balance(&b.store), 1_100);

    // Path C: refund to buyer, then confirm/release/refund refused.
    let c = setup();
    let id_c = c.open_default();
    c.env.ledger().set_timestamp(DEADLINE + 1);
    c.client.claim_refund(&id_c);
    assert_eq!(
        c.client.try_claim_release_after_inspection(&id_c),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(c.client.try_claim_refund(&id_c), Err(Ok(Error::DealNotOpen)));
    assert_eq!(
        c.client.try_confirm_received(&id_c),
        Err(Ok(Error::DealNotOpen))
    );
    assert_eq!(c.token.balance(&c.buyer), 1_020);
    assert_eq!(c.token.balance(&c.store), 980);
}

/// Case 8: window term validation: zero and over-cap rejected at opening.
#[test]
fn case8_inspection_window_term_is_validated_at_opening() {
    let s = setup();
    let token = s.token.address.clone();

    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &100,
            &DEADLINE,
            &0,
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidInspectionWindow))
    );
    assert_eq!(
        s.client.try_open_deal(
            &s.buyer,
            &s.store,
            &token,
            &100,
            &DEADLINE,
            &(MAX_INSPECTION_WINDOW_SECONDS + 1),
            &hash(&s.env, 1)
        ),
        Err(Ok(Error::InvalidInspectionWindow))
    );
    // Nothing moved on the rejected openings.
    assert_eq!(s.token.balance(&s.buyer), 1_000);
    assert_eq!(s.token.balance(&s.store), 1_000);
    assert_eq!(s.token.balance(&s.contract), 0);

    // The cap itself is accepted.
    let id = s.open_with(DEADLINE, MAX_INSPECTION_WINDOW_SECONDS);
    let deal = s.client.get_deal(&id);
    assert_eq!(deal.inspection_window_seconds, MAX_INSPECTION_WINDOW_SECONDS);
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
        &WINDOW,
        &hash(&s.env, 0xbb),
    );

    // Release deal 1; deal 2 stays open with its own funds.
    s.client.submit_receipt(&id1, &hash(&s.env, 0xcc));
    s.client.confirm_received(&id1);
    assert_eq!(s.client.get_deal(&id1).status, DealStatus::Released);
    assert_eq!(s.client.get_deal(&id2).status, DealStatus::Open);
    assert_eq!(s.token.balance(&s.contract), 60);

    // Deal 2 expires (no receipt) and refunds the buyer 50 + 10 guarantee.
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
