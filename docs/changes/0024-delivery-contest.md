# 0024 — Delivery contest during the inspection window (DB-010)

Date: December 23, 2026

Implemented DB-010 as approved: the buyer can contest a timely delivery
inside the inspection window, freezing every automatic outcome until the
parties settle by store acceptance, buyer withdrawal or a mutual split.
There is no external arbitrator in this prototype; with no agreement the
funds stay locked. The contract was redeployed to Stellar testnet only;
the public demo deployment, DNS, VPS and relayer key were not touched.

## Contract (new testnet deployment)

- **New testnet contract ID:**
  `CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC`
  - WASM hash:
    `1ad22ee38d872ed8805e418f4a998d7b38762a0813a3f178337e30dd0a326259`
  - Deployed 2026-12-23 with Caatinga `--force`; recorded in
    `start-kit/caatinga.artifacts.json` with the previous contracts
    `CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX` and
    `CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D` kept in
    the artifacts history.
- New deal fields: `contested_at`, `contest_reason_hash`,
  `proposed_split_bps`, `split_proposed_by`; new terminal status
  `Settled` (alongside `Open`, `Released`, `Refunded`).
- New contract functions:
  - `contest_delivery(deal_id, reason_hash)` — buyer auth only; only
    while a timely receipt's inspection window is open; records only the
    reason hash and `contested_at`; emits `delivery_contested` with the
    hash and contest time. Zero/deal-hash reasons rejected
    (`InvalidContestReason`).
  - `accept_contest(deal_id)` — store auth; store accepts the contest:
    deal amount refunded to the buyer, guarantee returned to the store;
    terminal `Settled`; emits `contest_accepted`.
  - `withdraw_contest(deal_id)` — buyer auth; withdraws the contest:
    settles as `Released` to the store with `buyer_received = true`;
    emits `contest_withdrawn`.
  - `propose_split(deal_id, proposer, buyer_share_bps)` — either party
    (auth) proposes a split of the deal amount (0–10000 bps); a new
    proposal replaces the previous one; emits `split_proposed`.
  - `accept_split(deal_id, accepter, buyer_share_bps)` — the other party
    (auth) accepts the exact current proposal. Own proposal refused
    (`CannotAcceptOwnSplit`), missing proposal (`SplitProposalMissing`),
    replaced proposal (`StaleSplitProposal`). Buyer gets
    `amount * bps / 10000` rounded down; the remainder and the guarantee
    go to the store; terminal `Settled`; emits `split_settled`.
- While contested, `confirm_received`, `claim_refund` and
  `claim_release_after_inspection` refuse with `ContestOpen`.
- Precise new errors: `ContestAlreadyOpen`, `ContestNotOpen`,
  `ContestWindowClosed`, `NoTimelyReceipt`, `InvalidSplit`,
  `StaleSplitProposal`, `CannotAcceptOwnSplit`, `ContestOpen`,
  `InvalidContestReason`, `NotDealParty`, `SplitProposalMissing`.
- All payout paths require `DealStatus::Open`, so any payout after a
  terminal settlement (released, refunded or settled) is refused with
  `DealNotOpen`. DB-009 behaviour is unchanged when no contest is opened.

## Tests

Contract test suite: **27 tests passing** (17 from DB-009, unchanged,
plus 10 new contest tests):

1. contest inside the window freezes inspection release, refund and
   confirmation (`ContestOpen`);
2. store accepts contest → amount refunded to buyer, guarantee returned
   to store;
3. buyer withdraws → released as confirmed;
4. mutual split accepted → exact division, guarantee returned, rounding
   remainder to the store (33.33% and 70% cases);
5. new split proposal replaces previous one; stale acceptance and own
   acceptance refused; missing proposal refused;
6. contest after window end refused (`ContestWindowClosed`);
7. contest without timely receipt (no receipt or late receipt) refused;
   invalid reason refused;
8. double contest refused; contest guards and invalid split/outside
   party refused; store auth alone cannot contest (auth negative test);
9. no payout after any terminal settlement (accepted contest, withdrawn
   contest, accepted split);
10. all DB-009 cases still pass unchanged.

## API, demo and real assistants

- Simulation (`start-kit/src/routes/+page.svelte`,
  `src/lib/server/dealbond/service.ts`, `src/lib/dealbond/rules.ts`):
  fourth scene **Delivered on time · buyer contests** — timely receipt,
  readable reason, contest recorded, buyer proposes 70/30 split, store
  accepts, final split-settlement receipt shows buyer share, store share,
  returned guarantee, readable reason and reason hash, deal hash and
  transaction links. New demo endpoints `/api/demo/contest`,
  `/api/demo/split-propose`, `/api/demo/split-accept`. Intro tab shows
  four endings and Scene D guide.
- Real assistants (`src/lib/server/dealbond/real.ts` and
  `RealDealPanel.svelte`): assistant API adds `split-propose` and
  `split-accept` (participants negotiate the split; stale/own split
  refused with coded errors); **owner page actions** add contest with a
  readable reason, accept contest and withdraw contest (never assistant
  API endpoints). Page shows contested state, readable reason and hash,
  current split proposal and who must act next, owner accept/withdraw
  buttons, all live transaction links (contest, split propose, split
  settle, contest accept, contest withdraw) and settlement receipts for
  each path. Errors are human on the page and coded at the API.
  Conversation records contested / split proposed / split accepted /
  contest accepted / contest withdrawn events. New owner endpoints
  `/api/owner/negotiations/:id/{contest,accept-contest,withdraw-contest}`.
- Docs: `docs/assistant-api.md`, `docs/real-assistant-test.md`,
  `README.md` and `README.pt-BR.md` updated with the contested state,
  three settlement paths, no-arbitrator prototype limit stated plainly,
  new contract ID and 27 contract tests. `docs/real-assistant-test.md` and
  `scripts/real-assistant-test.mjs` now cover Scenes A–F (33 checks).

## Verification (2026-12-23)

- `cargo test --workspace` — **27 passed, 0 failed**; also **27 passed in
  a clean copy** of the tree (no `target/`, `node_modules/`, `.git/`).
- `pnpm test:unit -- --run` — 6 files, 19 tests passed.
- `pnpm test:integration` — 5 Playwright tests passed (landing page,
  missed-deadline gating, delivery links, silence inspection release,
  new contest 70/30 scene).
- `pnpm check` — only the 8 pre-existing brand-assets import errors
  recorded in change 0022; no new errors.
- `scripts/real-assistant-test.mjs` against the local dev server with
  the new contract — **33 checks passed**: Scenes A–F, refusals, decline,
  key revocation/regeneration, no browser page or console errors.
- Simulation fourth scene verified on the local server against the new
  contract: contest recorded, 70/30 proposal, accepted split → status
  `settled`, settlement buyer 7.00 / store 3.00 / guarantee 2.00, balances
  buyer 9997.00 / store 10003.00, contract 0.
- No secrets in commits, output or docs.

### Testnet transaction evidence (new contract)

Contest settlement outcomes:

- **Mutual split (Scene D):** contest
  `9d3c69e892a98c0495803bd52263b1e704dca434513f8635f4718ff16f76a221`,
  split proposal
  `7b6f8b54b68f905e3498f77480b989711530fd76838c5b83075b4503a9cc9690`,
  split settled (buyer 7.00 / store 3.00 + 2.00 guarantee; balances buyer
  9997.00, store 10003.00)
  `b0e2d4f9009690120f8031245c18bfe55238d4afd6b83f4e633b9eb86fdc5660`.
- **Store accepts contest (Scene E):** contest
  `70de6509399f6d143ce4c6d75c272d3f477110f8abdfe93be369ff936f9098f4`,
  accepted (buyer 10000.00, store 10000.00)
  `188b981e602bcf3ad14636040e0ea59c9d44541781686b670514db66b9068a1a`.
- **Buyer withdraws contest (Scene F):** contest
  `601a4c5b2d5e74c4e88f0d29b7ea1977b54285c00e22857e24123912c563a72d`,
  withdrawn (buyer 9990.00, store 10010.00)
  `1ad6225c48161dbc6c70bd746a70765dd6da6d5365802a5d7eed0f6d5e69fc6d`.

DB-009 outcomes on the new contract also ran successfully in the same
script run: confirmation release
`4abbe7c5726b769635b2d792019d12251f27d99c078b7b48600f3663664da441`,
inspection silence release
`e2d0aaeb98711ad90218706120db6ed88bfa24ed4da54b158e452c0f367f8397`,
no-receipt refund
`597eb146b7a099836388ddf4daa8b50703e8f22bff9374d8d2328d78d33af5cc`.

## Out of scope / not touched

- No external arbitrator, no evidence upload, no mainnet.
- Public demo deployment, DNS, VPS and relayer key were not touched;
  republishing the demo with the new contract is a separate owner step.
- Passkey wiring remains a separate decision.
