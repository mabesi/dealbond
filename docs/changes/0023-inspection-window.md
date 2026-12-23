# 0023 — Inspection window after a timely receipt (DB-009)

Date: December 23, 2026

Implemented DB-009 as approved: a timely receipt now starts an inspection
window that is a term of the deal, instead of being ignored after the
original deadline. The old locking test
(`submitted_receipt_without_confirmation_still_refunds_after_deadline`) was
replaced, not kept. The public demo deployment, DNS, VPS and relayer key
were not touched; the contract was redeployed to Stellar testnet only.

## Contract (new testnet deployment)

- New testnet contract ID:
  `CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX`
  (wasm hash
  `14a5c4765db5851af2076121ff045029803fddb7362eb39d8f6c96a8a6fad82a`,
  deployed 2026-12-23 with Caatinga `--force`, recorded in
  `start-kit/caatinga.artifacts.json` with the previous contract in its
  history).
- `open_deal` now takes `inspection_window_seconds` (validated `> 0` and
  `<= 7 days = 604800`); deal state gains `inspection_window_seconds`
  and `receipt_at`.
- `submit_receipt`: a receipt at or before the original deadline sets
  `receipt_at`, starts the inspection window (`receipt_at + window`) and
  emits `receipt_recorded` with `(receipt_at, window_end)`. A late
  receipt is recorded for audit only (`receipt_at` stays empty, event
  `receipt_late`) and starts no window.
- `confirm_received`: allowed while the inspection window is open,
  including after the original deadline; refused after the window ends
  (`InspectionWindowEnded`) and for late-only receipts (`DeadlinePassed`).
- `claim_refund`: refused while a timely receipt's inspection window is
  open (`InspectionWindowOpen`) and refused permanently after a timely
  receipt's window ends (`RefundBlockedByReceipt`, the silence outcome
  belongs to the store). With no timely receipt (none or late only),
  after the deadline it still refunds amount + guarantee to the buyer.
- New `claim_release_after_inspection`: callable by anyone after a timely
  receipt's window ends with no confirmation; pays amount + guarantee to
  the store once, emits `inspection_release` with `(window_end, total)`.
- All payout paths require `DealStatus::Open`, so double release,
  release-then-refund and refund-then-release are refused with
  `DealNotOpen` after the first terminal payout.
- Contract tests: 17 passed, including the 8 DB-009 cases:
  1. timely receipt + confirm inside window after original deadline →
     released to store;
  2. timely receipt + silence past window end → anyone releases to
     store; buyer refund afterwards refused;
  3. timely receipt + refund attempt during window → refused;
  4. no receipt + deadline passed → refund amount + guarantee to buyer;
  5. late receipt after deadline → no window, refund still works;
  6. confirm after window end refused; release pays store once;
  7. double release / release-then-refund / refund-then-release refused;
  8. window term zero and over-cap rejected at opening (cap accepted).

## API and demo

- Shared types/server (`start-kit/src/lib/dealbond/rules.ts`,
  `real.ts`, `start-kit/src/lib/server/dealbond/negotiation.ts`,
  `service.ts`, `real.ts`, `errors.ts`): deal hash now includes
  `inspectionWindowSeconds`; simulation and real deals carry
  `inspectionWindowSeconds`, `receiptAt`, `inspectionEndsAt`,
  `buyerReceived`; new contract errors mapped to plain human messages;
  `claim_release_after_inspection` wired for simulation and real flows.
- Real assistants: store rules accept `inspectionWindowSeconds`
  (optional, default 120s, 1s to 7 days); inspection window is frozen in
  the deal and shown in the readable approval; new status
  `inspection_ended`; new endpoints
  `POST /api/owner/negotiations/:id/inspection-release` and
  `POST /api/assistant/negotiations/:id/inspection-release`; confirm is
  allowed inside the window even after the deadline; refund is refused
  after a timely receipt; page auto-calls inspection release when the
  window ends in silence and shows "Inspection window ended — store
  paid".
- Simulation demo gains the third scene **Delivered on time · buyer
  silent** (20-second demo inspection window; default delivered scene
  uses a 2-minute window; missed scene unchanged) with
  `POST /api/demo/inspection-release`, auto-release when the window ends,
  countdown, a distinct receipt and its own transaction link. The two
  existing scenes keep their behaviour. Intro tab and store rules now
  show the inspection window and three endings.
- `docs/assistant-api.md` and `docs/real-assistant-test.md` updated;
  `scripts/real-assistant-test.mjs` now runs Scene C too (three scenes,
  29 checks) and uses the Negotiation tab from change 0020.

## README

`README.md` and `README.pt-BR.md` updated: the deal state machine with
the inspection state (`Open` → `Released`/`Refunded`, derived
`receipt_recorded` / `inspection_ended`), the inspection window in "How
it works", removal of any claim that silence always refunds the buyer,
dispute/arbitration declared as roadmap (not implemented), and the new
contract ID/test status. The previous contract ID remains noted for the
existing public deployment, which is republished separately by the
owners.

## Verification (2026-12-23)

- `cargo test --workspace` — 17 passed, 0 failed; also passed in a clean
  copy of the tree (no `target/`, `node_modules/`, `.git/`).
- `pnpm test:unit -- --run` — 6 files, 19 tests passed.
- `pnpm test:integration` — 4 Playwright tests passed (landing page,
  missed-deadline gating, delivery step links, new silence-scene
  inspection release).
- `pnpm check` — only the 8 pre-existing brand-assets import errors
  recorded in change 0022; no new errors from this change.
- `scripts/real-assistant-test.mjs` against the local dev server with
  the new contract — **29 checks passed**, including Scene A delivery
  confirmed, Scene B deadline missed refund, Scene C delivered on time /
  buyer silent / inspection release, refusals, decline, key revocation
  and regeneration, no browser errors.
- Simulation third scene verified on the local server against the new
  contract: negotiation approved with the 20-second window, receipt
  recorded, inspection release after the window → status `released`,
  `buyerReceived: false`, balances buyer 9990.00 / store 10010.00.

### Testnet transactions on the new contract (one per outcome)

- Confirm-in-window (Scene A, buyer confirmed "received"):
  `88e0300416ab99065e1560d2454ab54324261040631ac01533a0f6e7a8ffe80b`
  (open `47f8dce70ae37b57f6e987494313289fad98093808045d027c1898fe18348925`,
  receipt
  `ca206f8e342ace7e6c20cff6ee68a2a5c5b74533096a0bb7cc6eddf650488f21`).
- Silence-release (Scene C, inspection window ended with no
  confirmation):
  `d0299062a418a69ea0b1a6ca811a905b434369e0ef6da386cfc945e6202b8d3a`
  (open `083e8df1c9a84d01b6ee086ec55b8c9ed9b41319aab617c0a4721dbdfd609733`,
  receipt
  `f83d503dc649524ab36bb92511fa82c9e9b1f20b99938ebf94971b05165df3e3`).
- No-receipt refund (Scene B, deadline missed):
  `dc9d669aea00d483931741187e12b5b0c4556cd3893daecdebbea70100f99372`
  (open `8c6d22248ad72bedb0de4afbcaa19c54a483ffb03a3ee2e563c288203a07e4c9`).

All transactions are on Stellar testnet against
`CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX`.

## Not touched / remaining

- Public demo deployment (DNS, VPS, Caddy, container) was not touched;
  it still serves the previous deployment/contract until the owners
  republish the bundle.
- Relayer activation is out of scope; no relayer key was read, written
  or requested.
- Dispute/arbitration remains roadmap, not implemented.
