# DB-010 — Delivery contest during the inspection window

Status: done (2026-12-23)

## Claims

- 2026-12-23 — Implemented, tested and redeployed to Stellar testnet by the implementation agent; see [`docs/changes/0024-delivery-contest.md`](../changes/0024-delivery-contest.md). Public demo deployment, DNS, VPS and relayer key were not touched.

## Decision

Approved by the owner on December 23, 2026. Implement a buyer contest
inside the inspection window created by DB-009, with mutual settlement
and no external arbitrator in this prototype.

## Problem

After a timely receipt, the buyer can only confirm receipt or stay
silent until the store is paid. A buyer who receives the wrong or a
damaged item has no way to stop the automatic release. The mechanism is
asymmetric at exactly the point a jury will press.

## Contract rules

1. `contest_delivery(reason_hash)` is callable only by the buyer, only
   after a timely receipt, and only while the inspection window is open.
2. A contest freezes every automatic outcome: no inspection release, no
   deadline refund, and no confirmation release while the contest is
   open.
3. The reason text stays off-chain. Only its hash is recorded, with a
   `delivery_contested` event carrying the hash and the contest time.
4. Settlement paths, each terminal and payable exactly once:
   - the store accepts the contest: buyer is refunded the deal amount
     and the guarantee returns to the store (the store delivered on
     time, so the guarantee is not forfeited);
   - the buyer withdraws the contest: the deal settles as released,
     amount to the store and guarantee returned;
   - mutual split: either side proposes a split of the deal amount
     (buyer share in basis points, 0–10000), the other side accepts the
     exact proposed split, then the amount is divided accordingly and
     the guarantee returns to the store. A new proposal replaces the
     previous one; acceptance of a stale proposal is refused.
5. With no agreement the funds stay locked. That is a stated prototype
   limit; arbitration stays on the roadmap and the README says so.
6. Contest after the window ends, contest without a timely receipt,
   contest by the store, double contest, and any payout after a
   terminal settlement are refused with precise errors.
7. Existing DB-009 behaviour is unchanged when no contest is opened.

## API, demo and real assistants

1. Simulation gains a fourth scene, **Delivered on time · buyer
   contests**: timely receipt, buyer contests with a readable reason,
   both sides agree a split (for example 70% back to the buyer), final
   state shows the split amounts, the returned guarantee, the reason
   hash and the transaction links.
2. Real-assistant flow exposes contest, accept-contest, withdraw and
   split propose/accept through the same key and owner-approval rules:
   assistants may negotiate the split, but contesting, accepting and
   withdrawing are owner actions on the page, never assistant actions.
3. The negotiation page shows the contest state, the reason in readable
   words, the proposed split and who must act next. Errors are precise
   and human on the page, coded at the API level.
4. `docs/assistant-api.md`, `docs/real-assistant-test.md`, `README.md`
   and `README.pt-BR.md` are updated: state machine with the contested
   state, the three settlement paths, and the no-arbitrator limit stated
   plainly. No claim of dispute resolution beyond mutual agreement.

## Tests

Contract tests, at minimum:

1. contest inside the window freezes inspection release;
2. store accepts contest → amount refunded, guarantee returned;
3. buyer withdraws → released as confirmed;
4. split proposed and accepted → exact division, guarantee returned,
   rounding remainder goes to the store;
5. stale split acceptance refused after a new proposal;
6. contest after window end refused;
7. contest without timely receipt refused;
8. store cannot contest; double contest refused;
9. no payout after any terminal settlement;
10. DB-009 cases still pass unchanged.

Record the total test count. Redeploy the contract to Stellar testnet,
record the new contract ID and the outcome transactions in
`docs/changes/`, and keep the previous contract in the artifacts
history.

## Out of scope

- No external arbitrator, no evidence upload, no mainnet.
- Do not touch the public demo deployment, DNS, VPS or relayer key.
  Publishing the updated demo is a separate owner-approved step.
- Passkey wiring stays a separate decision.

## Delivery

- Code, tests and docs in `mabesi/dealbond`.
- Change record in `docs/changes/` following the existing numbering.
