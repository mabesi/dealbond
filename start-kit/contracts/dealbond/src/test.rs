#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke};
use soroban_sdk::{token, Address, BytesN, Env, IntoVal};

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


// ---------------------------------------------------------------------------
// DB-010 — delivery contest during the inspection window
// ---------------------------------------------------------------------------

impl Setup<'_> {
    fn open_contested(&self) -> u64 {
        let id = self.open_default();
        self.submit_timely_receipt(&id);
        self.env.ledger().set_timestamp(DEADLINE + 1);
        self.client
            .contest_delivery(&id, &hash(&self.env, 0xdd));
        id
    }

    fn assert_no_further_payout(&self, id: u64) {
        assert_eq!(
            self.client.try_confirm_received(&id),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_claim_refund(&id),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_claim_release_after_inspection(&id),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client
                .try_contest_delivery(&id, &hash(&self.env, 0xee)),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_accept_contest(&id),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_withdraw_contest(&id),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_propose_split(&id, &self.buyer, &5_000u32),
            Err(Ok(Error::DealNotOpen))
        );
        assert_eq!(
            self.client.try_accept_split(&id, &self.store, &5_000u32),
            Err(Ok(Error::DealNotOpen))
        );
    }
}

#[test]
fn contest1_contest_inside_window_freezes_automatic_outcomes() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);

    // Contest inside the window (after the original deadline).
    s.env.ledger().set_timestamp(DEADLINE + 1);
    let reason = hash(&s.env, 0xdd);
    s.client.contest_delivery(&id, &reason);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.contested_at, Some(DEADLINE + 1));
    assert_eq!(deal.contest_reason_hash, Some(reason));
    assert_eq!(deal.status, DealStatus::Open);

    // While the contest is open, even after the inspection window would end,
    // inspection release, deadline refund and confirmation are all frozen.
    for now in [DEADLINE + 2, WINDOW_END + 1] {
        s.env.ledger().set_timestamp(now);
        assert_eq!(
            s.client.try_claim_release_after_inspection(&id),
            Err(Ok(Error::ContestOpen))
        );
        assert_eq!(
            s.client.try_claim_refund(&id),
            Err(Ok(Error::ContestOpen))
        );
        assert_eq!(
            s.client.try_confirm_received(&id),
            Err(Ok(Error::ContestOpen))
        );
    }
    assert_eq!(s.token.balance(&s.contract), 120);
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 980);
}

#[test]
fn contest2_store_accepts_contest_refunds_amount_and_returns_guarantee() {
    let s = setup();
    let id = s.open_contested();

    s.client.accept_contest(&id);
    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Settled);
    assert!(!deal.buyer_received);
    // Buyer gets the deal amount back; the store keeps its own guarantee.
    assert_eq!(s.token.balance(&s.buyer), 1_000);
    assert_eq!(s.token.balance(&s.store), 1_000);
    assert_eq!(s.token.balance(&s.contract), 0);

    s.assert_no_further_payout(id);
}

#[test]
fn contest3_buyer_withdraws_contest_settles_as_released() {
    let s = setup();
    let id = s.open_contested();

    s.client.withdraw_contest(&id);
    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Released);
    assert!(deal.buyer_received);
    assert_eq!(s.token.balance(&s.buyer), 900);
    assert_eq!(s.token.balance(&s.store), 1_100);
    assert_eq!(s.token.balance(&s.contract), 0);

    s.assert_no_further_payout(id);
}

#[test]
fn contest4_mutual_split_exact_division_and_rounding_remainder_to_store() {
    // 33.33% to buyer: 100 * 3333 / 10000 = 33 (floor), remainder 1 to store.
    let s = setup();
    let id = s.open_contested();
    s.client.propose_split(&id, &s.buyer, &3_333u32);
    s.client.accept_split(&id, &s.store, &3_333u32);

    let deal = s.client.get_deal(&id);
    assert_eq!(deal.status, DealStatus::Settled);
    assert!(!deal.buyer_received);
    // Buyer: 900 + 33 = 933. Store: 980 + 67 + 20 guarantee = 1067.
    assert_eq!(s.token.balance(&s.buyer), 933);
    assert_eq!(s.token.balance(&s.store), 1_067);
    assert_eq!(s.token.balance(&s.contract), 0);

    // Store proposes 70% to buyer; buyer accepts: exact division.
    let s2 = setup();
    let id2 = s2.open_contested();
    s2.client.propose_split(&id2, &s2.store, &7_000u32);
    s2.client.accept_split(&id2, &s2.buyer, &7_000u32);
    assert_eq!(s2.client.get_deal(&id2).status, DealStatus::Settled);
    assert_eq!(s2.token.balance(&s2.buyer), 970);
    assert_eq!(s2.token.balance(&s2.store), 1_030);
    assert_eq!(s2.token.balance(&s2.contract), 0);
}

#[test]
fn contest5_new_split_proposal_replaces_previous_and_stale_acceptance_refused() {
    let s = setup();
    let id = s.open_contested();

    // No proposal yet.
    assert_eq!(
        s.client.try_accept_split(&id, &s.store, &7_000u32),
        Err(Ok(Error::SplitProposalMissing))
    );

    s.client.propose_split(&id, &s.buyer, &7_000u32);
    // Proposer cannot accept its own split.
    assert_eq!(
        s.client.try_accept_split(&id, &s.buyer, &7_000u32),
        Err(Ok(Error::CannotAcceptOwnSplit))
    );

    // A new proposal replaces the previous one.
    s.client.propose_split(&id, &s.store, &6_000u32);
    let deal = s.client.get_deal(&id);
    assert_eq!(deal.proposed_split_bps, Some(6_000));
    assert_eq!(deal.split_proposed_by, Some(s.store.clone()));

    // Accepting the stale 70% proposal is refused.
    assert_eq!(
        s.client.try_accept_split(&id, &s.buyer, &7_000u32),
        Err(Ok(Error::StaleSplitProposal))
    );
    // Accepting the current 60% proposal works: buyer 60, store 40 + 20.
    s.client.accept_split(&id, &s.buyer, &6_000u32);
    assert_eq!(s.client.get_deal(&id).status, DealStatus::Settled);
    assert_eq!(s.token.balance(&s.buyer), 960);
    assert_eq!(s.token.balance(&s.store), 1_040);
    assert_eq!(s.token.balance(&s.contract), 0);
}

#[test]
fn contest6_contest_after_window_end_refused() {
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);
    s.env.ledger().set_timestamp(WINDOW_END + 1);

    assert_eq!(
        s.client
            .try_contest_delivery(&id, &hash(&s.env, 0xdd)),
        Err(Ok(Error::ContestWindowClosed))
    );
    assert_eq!(s.client.get_deal(&id).contested_at, None);
}

#[test]
fn contest7_contest_without_timely_receipt_refused() {
    // No receipt at all.
    let s = setup();
    let id = s.open_default();
    assert_eq!(
        s.client
            .try_contest_delivery(&id, &hash(&s.env, 0xdd)),
        Err(Ok(Error::NoTimelyReceipt))
    );

    // Late receipt (after deadline) starts no inspection window.
    let s2 = setup();
    let id2 = s2.open_default();
    s2.env.ledger().set_timestamp(DEADLINE + 1);
    s2.client.submit_receipt(&id2, &hash(&s2.env, 0xcc));
    assert_eq!(
        s2.client
            .try_contest_delivery(&id2, &hash(&s2.env, 0xdd)),
        Err(Ok(Error::NoTimelyReceipt))
    );
    assert_eq!(s2.client.get_deal(&id2).contested_at, None);

    // Invalid reason hash (zero) is refused while the window is open.
    let s3 = setup();
    let id3 = s3.open_default();
    s3.submit_timely_receipt(&id3);
    s3.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s3.client
            .try_contest_delivery(&id3, &hash(&s3.env, 0x00)),
        Err(Ok(Error::InvalidContestReason))
    );
}

#[test]
fn contest8_store_cannot_contest_and_double_contest_refused() {
    // Double contest by the buyer.
    let s = setup();
    let id = s.open_contested();
    assert_eq!(
        s.client
            .try_contest_delivery(&id, &hash(&s.env, 0xee)),
        Err(Ok(Error::ContestAlreadyOpen))
    );

    // Contest actions require an open contest and valid split bounds.
    let s2 = setup();
    let id2 = s2.open_default();
    s2.submit_timely_receipt(&id2);
    s2.env.ledger().set_timestamp(DEADLINE + 1);
    assert_eq!(
        s2.client.try_accept_contest(&id2),
        Err(Ok(Error::ContestNotOpen))
    );
    assert_eq!(
        s2.client.try_withdraw_contest(&id2),
        Err(Ok(Error::ContestNotOpen))
    );
    assert_eq!(
        s2.client.try_propose_split(&id2, &s2.buyer, &5_000u32),
        Err(Ok(Error::ContestNotOpen))
    );
    assert_eq!(
        s2.client.try_accept_split(&id2, &s2.store, &5_000u32),
        Err(Ok(Error::ContestNotOpen))
    );
    s2.client.contest_delivery(&id2, &hash(&s2.env, 0xdd));
    assert_eq!(
        s2.client.try_propose_split(&id2, &s2.buyer, &10_001u32),
        Err(Ok(Error::InvalidSplit))
    );
    let outsider = Address::generate(&s2.env);
    assert_eq!(
        s2.client.try_propose_split(&id2, &outsider, &5_000u32),
        Err(Ok(Error::NotDealParty))
    );
}

#[test]
fn contest9_store_cannot_contest_without_buyer_auth() {
    // Store auth alone cannot open a contest: require_auth is on the buyer.
    let s = setup();
    let id = s.open_default();
    s.submit_timely_receipt(&id);
    s.env.ledger().set_timestamp(DEADLINE + 1);
    let reason = hash(&s.env, 0xdd);

    s.env.mock_auths(&[MockAuth {
        address: &s.store,
        invoke: &MockAuthInvoke {
            contract: &s.contract,
            fn_name: "contest_delivery",
            args: (id, reason.clone()).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    let result = s.client.try_contest_delivery(&id, &reason);
    assert!(result.is_err(), "store authorization must not allow contest_delivery");
    assert_eq!(s.client.get_deal(&id).contested_at, None);
}

#[test]
fn contest10_no_payout_after_any_terminal_settlement() {
    // Accepted contest → Settled.
    let a = setup();
    let id_a = a.open_contested();
    a.client.accept_contest(&id_a);
    a.assert_no_further_payout(id_a);

    // Withdrawn contest → Released.
    let b = setup();
    let id_b = b.open_contested();
    b.client.withdraw_contest(&id_b);
    b.assert_no_further_payout(id_b);

    // Accepted split → Settled.
    let c = setup();
    let id_c = c.open_contested();
    c.client.propose_split(&id_c, &c.buyer, &7_000u32);
    c.client.accept_split(&id_c, &c.store, &7_000u32);
    c.assert_no_further_payout(id_c);
}
