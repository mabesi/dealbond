# DB-009 — Inspection window after a timely receipt

Status: done (2026-12-23)

## Claims

- 2026-12-23 — Implemented, tested and redeployed to Stellar testnet by the implementation agent; see [`docs/changes/0023-inspection-window.md`](../changes/0023-inspection-window.md). Public demo deployment, DNS, VPS and relayer key were not touched.

Approved by the owner on 23/12/2026. Implement exactly this decision; do not substitute the middle-ground or keep-as-is alternatives.

## Problem

Today `claim_refund` only requires an open deal and a passed deadline; it does
not look at `receipt_hash`. `confirm_received` refuses after the original
deadline. The test
`submitted_receipt_without_confirmation_still_refunds_after_deadline` locks in
the outcome: a store that delivered and recorded the receipt on time loses the
payment **and** its 20% bond if the buyer simply stays silent. "Buyer did not
confirm" is treated as "store did not deliver".

## Approved decision

A timely, valid receipt changes the state instead of being ignored:

1. The inspection window is a **term of the deal**, agreed when the deal opens
   and shown in the summary the owner approves. Proposed cap: 7 days.
   Proposed demo value: short enough to fit the demo scene (e.g. 2 minutes).
2. Recording a receipt before the original deadline stores `receipt_at` and
   starts the inspection window.
3. While the window is open, refund on the original deadline is blocked.
4. The buyer may confirm receipt **inside the window**, even after the
   original deadline; confirmation releases payment + bond as today.
5. Silence until the window ends releases payment + bond to the store,
   callable by anyone (same pattern as the current deadline claim).
6. No receipt by the original deadline: nothing changes — deadline expiry
   refunds value + bond to the buyer.
7. A receipt recorded after the original deadline does not start a window
   and does not block the refund.

Out of scope for this block: dispute/arbitration (declared roadmap), passkey,
relayer activation, production deployment. The public demo stays untouched
until Plínio approves publishing; the OC works only in the repo.

## Contract changes

- Deal terms gain `inspection_window_seconds` (validated: > 0, <= cap).
- Deal state gains `receipt_at` (set once, only before the original deadline).
- `claim_refund`: refuse when a timely receipt exists and the inspection
  window has not ended; refuse always after a timely receipt once the window
  outcome is release-to-store (no double payout either way).
- `confirm_received`: allowed while the window is open, including after the
  original deadline; refused after the window ends.
- New `claim_release_after_inspection` (name to match existing style):
  callable by anyone after the window ends with a timely receipt and no
  confirmation; pays value + bond to the store exactly once.
- Events for: receipt recorded (with window end), inspection release,
  so the demo timeline can show the third outcome.

## Tests (replace the locking test, keep the two current scenes green)

1. Timely receipt + buyer confirms inside window, after original deadline
   -> released to store.
2. Timely receipt + silence past window end -> anyone releases to store;
   buyer refund afterwards is refused.
3. Timely receipt + refund attempt during window -> refused.
4. No receipt + deadline passed -> refund value + bond to buyer (unchanged).
5. Late receipt (after deadline) -> refund still works; no window starts.
6. Confirm after window end -> refused; release still pays store once.
7. Double release / release-then-refund / refund-then-release -> all refused
   after the first terminal payout.
8. Window term validation: zero and over-cap rejected at deal opening.

## API, demo and docs

- Deal summary shown for owner approval includes the inspection window in
  plain language ("If the store records delivery on time, you have X to
  confirm; silence after that releases the payment").
- Demo gains the third scene or extends the deadline scene: delivered on
  time, buyer silent, window ends, store is paid. The two existing scenes
  keep their behaviour.
- README (EN, and PT-BR mirror): state machine updated with the inspection
  state; remove any claim that silence always refunds the buyer; dispute /
  arbitration stays declared as roadmap, not implemented.
- Record the step in `docs/changes/` per repo convention; redeploy to
  testnet and record the new contract ID there. Do not touch the public
  demo deployment, DNS, VPS or the relayer key.

## Acceptance

- Full contract test suite green in a clean clone, including the 8 cases
  above; the old locking test is replaced, not kept.
- Testnet deployment recorded with contract ID and one transaction per
  outcome (confirm-in-window, silence-release, no-receipt refund).
- README state machine matches the contract exactly; no absolute claims
  beyond what the tests prove.
