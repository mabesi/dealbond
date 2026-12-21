# 0007 — DealBond contract, tests and end-to-end testnet demo

Date: December 21, 2026

Completed step: DB-001 build order, step 2 — minimum contract with the
two locks and the deal screen wired — brought forward from December 22
to December 21 by owner authorization. Both demo outcomes (confirmed
delivery and missed deadline with guarantee) work end to end on Stellar
testnet from the local server, with the relayer and without it.

## Contract

One Soroban contract in `start-kit/contracts/dealbond` (crate
`dealbond`, struct `DealBond`), replacing the Start Kit's crowdfunding
stub (`contracts/crowdfunding` removed, `caatinga.config.ts` updated):

- `open_deal(buyer, store, token, amount, deadline, deal_hash)` — both
  sides authorize; the buyer locks the deal amount and the store locks
  the guarantee of 20% (2000 bps, rounded down, computed on-chain) in
  the same contract, atomically. Sequential deal ids. Rejects zero /
  negative amounts, amounts too small to produce a guarantee, and
  deadlines not in the future.
- `submit_receipt(deal_id, receipt_hash)` — the store authorizes with
  its own key; records the receipt hash on-chain. Alone it moves no
  funds. Rejects zero hash, the deal hash itself, a second receipt, a
  closed deal, or a submission after the deadline.
- `confirm_received(deal_id)` — the buyer authorizes; requires the
  store's receipt hash to be recorded; releases the amount to the store
  and unlocks the guarantee back to the store. Rejected without a
  receipt, on a closed deal, or after the deadline.
- `claim_refund(deal_id)` — permissionless after the deadline; sends
  the buyer the locked amount plus the store's guarantee. Rejected
  before or exactly at the deadline and on closed deals. A receipt that
  was submitted but never confirmed still refunds after the deadline.
- Views: `get_deal(deal_id)`, `guarantee_for(amount)`.

Deployed to Stellar testnet with Caatinga (`npx ctg deploy dealbond
--network testnet --source bob`):

- Contract ID: `CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`
- WASM hash: `4750d05f8e3691eea18ab8229dbf259af5bc6509e4dcaf0630becaad7ebf3462`
- Recorded in `start-kit/caatinga.artifacts.json` (written by Caatinga,
  never hand-edited); the server reads the contract id from there.

## Demo screen and server wiring

`start-kit/src/` (English UI, testnet only):

- `routes/+page.svelte` — one screen with the two simulated assistants
  negotiating, store rules shown as data, owner spending cap input, the
  readable agreement for owner approval (item, price, deadline, 20%
  guarantee, amount and destination in plain language), the on-chain
  deal state with both locks, and a simple receipt with the deal hash
  and explorer links. Both outcomes are selectable: delivery confirmed
  and deadline missed with guarantee.
- `lib/dealbond/rules.ts` — client-safe store rules and types.
- `lib/server/dealbond/negotiation.ts` — deterministic negotiation; the
  buyer assistant never offers or accepts above the owner's cap, and
  stops to ask the owner when the store's price is above it. Canonical
  deal text for the hash.
- `lib/server/dealbond/stellar.ts` — simulation, multi-party auth
  signing (store auth entry + envelope), submission through the
  OpenZeppelin relayer when `PRIVATE_RELAYER_API_KEY` is configured,
  and automatic fallback to direct RPC submission when the relayer is
  absent or cannot submit. Balances read through simulation.
- `lib/server/dealbond/service.ts` — in-memory demo sessions with
  disposable buyer/store keypairs generated per negotiation, funded by
  Friendbot on testnet; deal hash recorded on-chain; signed delivery
  receipt (Ed25519 by the store, only its hash and amounts on-chain);
  refusal to trust a browser-supplied price (the agreement is always
  re-derived from the owner's cap and store rules).
- `lib/server/dealbond/errors.ts` — plain human error messages on the
  main screen (no hashes or technical terms); technical details stay in
  the server log.
- `routes/api/demo/{negotiate,approve,deliver,confirm,claim}/+server.ts`
  — the demo actions.
- `src/env.ts` — relayer variables are optional so the app runs without
  a relayer key.
- `static/dealbond-logo.svg` — official logo copied for the demo header.

## How it was verified (all run on 2026-12-21)

- Contract tests: `cargo test --workspace` in `start-kit/` — 12 passed
  (guarantee 20%, opening locks both sides, invalid inputs, receipt
  alone does not release, confirm without receipt fails, receipt +
  received releases both locks with exact balances, receipt guards,
  confirmation after deadline fails, refund before deadline fails,
  missed deadline refunds amount + guarantee, submitted-but-unconfirmed
  receipt still refunds after deadline, independent deals).
- Unit tests: `pnpm test:unit -- --run` — 3 files, 11 tests passed
  (including negotiation/cap rules, canonical deal hash, kit helpers).
- Type check: `pnpm check` — 0 errors, 0 warnings.
- Browser test: `pnpm test:integration` — Playwright landing-page test
  passed against the production build and preview server.
- Full click-through on the local dev server, driven with a real
  browser (no console errors): cap 9 XLM blocks the deal with the
  spending-cap message and nothing paid; cap 10 XLM agrees, owner
  approves, escrow opens with both locks, store receipt recorded, buyer
  confirms, store receives amount and guarantee back (wallet balance
  10,010.00 XLM from 10,000.00), receipt shows deal hash, receipt hash
  and three transaction links; missed-deadline scene with the 20-second
  demo deadline opens, waits for the deadline, auto-claims the refund,
  buyer ends at 10,002.00 XLM (amount + 2 XLM guarantee) and the receipt
  shows the deal hash and transaction links.
- Relayer path: opening, receipt, confirmation and refund transactions
  submitted through the OpenZeppelin testnet relayer returned
  `sponsored` mode; the relayer's fee-bump hashes are the ones linked.
- Fallback without relayer: with `PRIVATE_RELAYER_API_KEY` emptied
  locally (and restored afterwards), the same delivered flow ran end to
  end with `direct` mode for open, receipt and confirmation; buyer paid
  the network fee (9,989.95 XLM) and the demo completed with no relayer
  call. `start-kit/.env` is gitignored and no key is in the repository.
- Re-checked after cleanup: `pnpm test:integration` (which builds the
  app) and the other suites green; dev server responding on
  `http://127.0.0.1:5173/`.

## Known limits / what is not done yet

- The demo's assistants act through disposable testnet keypairs
  generated per negotiation on the server; the Start Kit's passkey
  sign-in is not wired into the DealBond flow yet. Owner approval is the
  explicit on-screen approval step.
- The missed-deadline scene uses a short 20-second demo deadline so the
  outcome can be shown live; the confirmed-delivery scene uses 30
  minutes.
- Leftover test deals from probing on the shared testnet contract stay
  open until their deadlines; they do not affect new deals (the UI shows
  the holding for the current deal only).
- CCTP is not included (optional, only if time remains).
- Clean-clone verification is still scheduled for December 26–28.
- `pnpm lint` still flags Prettier differences in upstream kit files
  (`.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `caatinga.artifacts.json`).

Next step: DB-001 build order, step 3 items are already covered in this
step (missed-deadline scene, spending cap, deal hash on the receipt);
remaining before submission is polish, README refresh and the
clean-clone test on December 26–28, then submit December 29 before
17:00 (America/Sao_Paulo).
