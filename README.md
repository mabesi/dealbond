<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/brand/logo-dark.svg">
    <img src="./docs/brand/logo-light.svg" alt="DealBond Logo" width="520">
  </picture>
</p>

<h1 align="center">DealBond</h1>

<p align="center">
  <strong>Your agent makes the deal. Stellar makes sure both sides keep it.</strong><br>
  Two AI assistants negotiate a purchase, the owner approves a readable
  agreement, and a Soroban escrow on Stellar holds the payment — released
  on proven delivery, or refunded with the store's 20% guarantee.
</p>

<p align="center">
  <a href="https://dealbond.mabesi.com.br">Live demo</a> •
  <a href="#what-it-is">What it is</a> •
  <a href="#how-it-works">How it works</a> •
  <a href="./docs/requests/DB-001-build-dealbond.md">Build proposal DB-001</a> •
  <a href="./docs/decisions/">Decisions</a> •
  <a href="./LICENSE">License</a>
</p>

<p align="center">
  🇧🇷 <a href="./README.pt-BR.md">Leia a versão em Português (Brasil)</a>
</p>

<p align="center">
  <code>Status: public testnet demo live at dealbond.mabesi.com.br + real assistants working — contract tests green; testnet only.</code>
</p>

<p align="center">
  <img src="./docs/brand/negotiation-panel.svg" alt="Two AI assistants negotiating a sealed deal, with escrow and a 20% guarantee" width="900">
</p>

---

## Live demo

**Try it now: [https://dealbond.mabesi.com.br](https://dealbond.mabesi.com.br)**
(testnet only — no real funds, no real keys).

The page has a language selector in the header with inline SVG flags for
**English** and **Português** (pt-BR). English is the default on a first
visit and the visitor's choice is remembered in the browser.

The highlight is **Real assistants** mode: two real AI assistants
negotiate through the assistant API while the owner watches and approves
on the page. It has two tabs — **Assistant keys**, to generate and manage
one revocable connection key per assistant, and **Negotiation**, with the
full conversation in order (every proposal, every refusal by rule,
acceptance, owner approval, signed receipt and confirmations) and the
readable deal to approve before anything locks.

This was proven with real assistants on December 21, 2026: Jimmy as the
store's assistant and Mia as the buyer's assistant completed both scenes
end to end on the public demo — delivery confirmed, releasing both locks,
and deadline missed, refunding the amount plus the store's 20% guarantee.
A simulated scene is also available for visitors without an assistant.

## What it is

DealBond lets two AI assistants negotiate a purchase inside the store's
rules, turns the agreed deal into a readable summary for the owner to
approve, and holds the payment in a Soroban escrow on Stellar testnet.
A timely receipt starts the inspection window agreed in the deal: the
buyer can confirm inside it, contest the delivery with a reason, or stay
silent until it ends and release the payment to the store. A contest
freezes automatic outcomes until the two sides settle by store acceptance,
buyer withdrawal or a mutual split; with no agreement the funds stay locked
(no external arbitrator in this prototype). If no receipt is recorded by
the delivery deadline, the buyer gets the amount back plus the store's 20%
guarantee.

Built for **Stellar Hacks: Full Orbit** (submission by December 29, 2026).
Testnet only: no real funds, no real keys.

## The problem

AI assistants can already talk, compare prices and fill carts. What they
cannot do safely is close a deal: the owner has no readable agreement to
approve before money moves, the buyer has no guarantee if the store never
delivers, and the store has no reason to answer on time. DealBond closes
that gap with one contract and two locks.

## How it works

One Soroban contract, two locks:

1. **Negotiate.** The buyer's assistant and the store's assistant agree on
   item, price and deadline, inside the store's declared rules and the
   owner's spending cap.
2. **Approve.** The deal becomes a readable summary — item, price,
   deadline, 20% guarantee — with the deal hash recorded. Nothing is paid
   without the owner's explicit approval.
3. **Lock.** The buyer locks the deal amount in escrow (**DealEscrow**).
   The store locks a guarantee of 20% of the deal amount in the same
   contract (**ResponseBond**).
4. **Deliver on time → inspection window.** A signed receipt from the
   store, recorded before the original deadline, stores `receipt_at` and
   starts the inspection window agreed at opening (a term of the deal,
   shown in the owner's summary, capped at 7 days). Inside the window the
   buyer's "received" confirmation releases the escrow and returns the
   guarantee to the store. If the buyer stays silent until the window
   ends, anyone can call the inspection release and the payment plus the
   guarantee go to the store exactly once.
5. **Contest inside the window → mutual settlement.** While the
   inspection window opened by a timely receipt is open, only the buyer
   may contest the delivery with a readable reason; the reason text stays
   off-chain and only its hash is recorded on-chain. A contest freezes
   confirm, refund and inspection release. Three terminal settlement
   paths, each paid exactly once: the store accepts the contest (amount
   refunded to the buyer, guarantee returned to the store); the buyer
   withdraws (settles as released to the store); or both sides accept the
   same mutual split proposal (buyer gets `amount * bps / 10000` rounded
   down, the remainder plus the guarantee go to the store). With no
   agreement the funds stay locked — that is the stated prototype limit;
   arbitration stays on the roadmap and is not implemented.
6. **No timely receipt → refund with guarantee.** Recording a receipt
   after the original deadline starts no window and blocks nothing. If no
   timely receipt exists when the deadline passes, anyone can trigger the
   refund: the buyer gets the amount back plus the store's 20% guarantee.

### Deal state machine

Contract states (source of truth):

- `Open` — two locks held. A receipt recorded at or before the deadline
  sets `receipt_at` and opens the inspection window (`receipt_at +
  inspection_window_seconds`). A late receipt records its hash only; it
  never starts a window. Inside the window the buyer may call
  `contest_delivery(reason_hash)`, recording `contested_at` and only the
  reason hash. While contested, confirm, refund and inspection release are
  refused (`ContestOpen`).
- `Released` — terminal: the buyer confirmed inside the window
  (`buyer_received = true`), the window ended in silence and
  `claim_release_after_inspection` paid the store (`buyer_received =
  false`), or the buyer withdrew the contest (`withdraw_contest`, settled
  as released with `buyer_received = true`). Every later call is refused.
- `Refunded` — terminal: no timely receipt existed after the deadline and
  `claim_refund` returned the amount plus the guarantee to the buyer.
  Every later call is refused.
- `Settled` — terminal: the contest ended by `accept_contest` (amount
  refunded to the buyer, guarantee returned to the store) or by
  `accept_split` (buyer share `amount * bps / 10000` rounded down; the
  remainder and the guarantee go to the store). Every later call is
  refused.

Derived states shown by the API and demo: `negotiating` →
`awaiting_approval` → `locked` → `receipt_recorded` (inspection window
open) → `inspection_ended` (silence release due) → `released`, or
`locked` → `expired` (deadline passed with no timely receipt) →
`refunded`; inside `receipt_recorded`, a buyer contest moves to
`contested`, which settles to `settled` (store accepts or mutual split)
or `released` (buyer withdraws). `declined` ends an unopened deal with
nothing locked. While the inspection window is open, `claim_refund` is
refused; after a timely receipt it is refused permanently (the silence
outcome belongs to the store). If a contest opens and the parties never
agree, funds remain locked; there is no external arbitrator — dispute
resolution and arbitration are declared roadmap, not implemented.

Safety rules by design: the assistant never holds the owner's key;
payment requires explicit approval with amount and destination shown in
plain language; above the spending cap, negotiation stops and asks the
owner; store rules are data, never instructions; no personal data
on-chain, only hashes and amounts.

## Current status

✅ **Public testnet demo live and real-assistant flow working — contract tests green.**

- Repository created on December 21, 2026, with this documentation
  structure from day one.
- Build proposal [DB-001](docs/requests/DB-001-build-dealbond.md)
  records the scope and the decisions closed on December 21, 2026.
- NearX Start Kit installed under `start-kit/` on December 21, 2026
  ([change 0006](docs/changes/0006-start-kit-installed-and-tests-green.md)).
- **DealBond contract** with the inspection window and delivery contest
  (DB-009, DB-010) deployed to Stellar testnet on December 23, 2026: one
  contract, two locks (`open_deal`, `submit_receipt`,
  `confirm_received`, `claim_refund`, `claim_release_after_inspection`,
  `contest_delivery`, `accept_contest`, `withdraw_contest`,
  `propose_split`, `accept_split`), with 27 contract tests passing —
  including the inspection-window cases and the contest cases
  ([change 0024](docs/changes/0024-delivery-contest.md)). Testnet
  contract:
  [`CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC`](https://stellar.expert/explorer/testnet/contract/CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC).
  Previous contracts `CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX`
  (DB-009, [change 0023](docs/changes/0023-inspection-window.md)) and
  `CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`
  (DB-007, [change 0007](docs/changes/0007-contract-and-testnet-demo.md))
  remain in the artifacts history on testnet. The public demo deployment
  was not touched by this change; republishing it is a separate owner
  step.
- **Public demo live** at
  [dealbond.mabesi.com.br](https://dealbond.mabesi.com.br) since
  December 21, 2026 (DB-008 executed,
  [change 0021](docs/changes/0021-public-demo-deployed-and-readme.md)):
  the tabbed page, the assistant API with mandatory connection keys and
  the abuse limits from
  [change 0015](docs/changes/0015-public-demo-preparation.md), running in
  a container with known resource limits and **without a relayer key**
  at launch (the relayer was added on December 24, 2026 — see DB-014
  below) — the disposable demo wallets submit directly to Stellar
  testnet.
- **Demo** on `start-kit/`: two simulated assistants negotiate inside the
  store's rules and the owner's spending cap; the owner approves a
  readable agreement with delivery deadline, inspection window and 20%
  guarantee; four outcomes work end to end (confirmed delivery releasing
  both locks, inspection silence releasing the payment plus guarantee to
  the store, no timely receipt refunding the amount plus the store's 20%
  guarantee, and delivered-on-time buyer contest settled by a mutual
  70/30 split with the reason hash, split amounts and returned guarantee);
  the receipt shows the deal hash and transaction links. In the simulated
  flow the assistant dialogue lines appear one at a time every 3 seconds,
  followed by a 3-second pause before the approval/transaction steps; after
  the owner approves, the flow advances one stage every 3 seconds and shows
  each result as it happens (the step buttons still work for moving ahead
  sooner). The demo runs with relayer-sponsored fees when
  `PRIVATE_RELAYER_API_KEY` is set in `start-kit/.env`, and also works
  without the relayer (direct submission from the disposable demo
  wallets).
- **Real assistants** (DB-004 to DB-007): on the same demo tab the owner
  can switch to **Real assistants**, with two tabs — **Assistant keys**
  to generate one connection key per assistant on the page (shown once,
  revocable, regenerable) and **Negotiation** to watch the full
  conversation in order, refusals by rule included, and approve the
  readable deal before anything locks
  ([change 0020](docs/changes/0020-full-conversation-and-real-tabs.md)).
  On December 21, 2026 a real test on the public demo — Jimmy as the
  store's assistant, Mia as the buyer's assistant — completed both
  scenes end to end: delivery confirmed, releasing both locks, and
  deadline missed, refunding the amount plus the store's 20% guarantee.
  Refusal checks, decline and key revocation were also verified with
  real assistants on Stellar testnet; the local real-assistant script now
  also runs the inspection-window silence scene (Scene C) and the delivery
  contest scenes (Scenes D–F: mutual split, store accepts, buyer
  withdraws; contest, acceptance and withdrawal are owner page actions,
  split proposals/acceptance are assistant API actions) for 33 checks.
  See the
  [assistant API](docs/assistant-api.md), the
  [real-assistant test script](docs/real-assistant-test.md) and changes
  [0010](docs/changes/0010-assistant-communication-api.md),
  [0011](docs/changes/0011-assistant-connection-keys.md),
  [0012](docs/changes/0012-live-deal-page-for-real-assistants.md),
  [0013](docs/changes/0013-real-assistant-test-script.md).
- **Portuguese page with language selector** (DB-011,
  [change 0025](docs/changes/0025-page-portuguese.md)): the public page
  has a header selector with inline SVG flags for English and Português
  (pt-BR), English stays the default on a first visit and the choice is
  remembered in the browser. API, contract and deal rules are unchanged;
  the public demo deployment was not touched.
- **Three demo flows: simulated, real assistants and passkey approval**
  (DB-014, [change record](docs/changes/DB-014-three-flows-passkey-relayer.md)):
  the demo tab lets the visitor choose **Simulated scene**, **Real
  assistants** or **Passkey approval**. The passkey flow creates a
  disposable smart account with a device passkey, shows the readable
  10 XLM / 2 XLM store guarantee / 1-hour deadline / 2-minute inspection
  window summary, signs `open_deal` with the passkey and submits the
  signed authorization through the OpenZeppelin relayer. The
  `/api/send` proxy accepts only that signed DealBond approval payload
  (same origin, strict XDR/contract/terms/signature checks, rate limits
  and exact plain errors); the relayer key stays in the server
  environment. When the relayer is not configured on the server, the
  page says so and stops at the signature without pretending a deal
  opened. DB-013 fixed the passkey test page readability, simulation and
  exact errors first. DB-014 was published to the public demo on
  December 24, 2026: the owner placed the OpenZeppelin relayer key in the
  demo's server environment, and the passkey flow now signs and submits
  to Stellar testnet for real, with sponsored fees. Tested and approved
  in Chrome; Firefox offers only a physical security key.
- The demo uses disposable testnet wallets generated for each
  negotiation. All three flows — simulated scene, real assistants and
  passkey approval — are live on the public demo.
- Dispute resolution beyond mutual agreement is not implemented: with no
  agreement in a contest, funds stay locked; external arbitration remains
  roadmap.
- The owner API has no authentication beyond rate limiting, and all
  negotiation state lives in server memory. Both are demo/testnet-only
  choices, not a production design.
- Submission to Stellar Hacks: Full Orbit closes December 29, 2026,
  17:00 America/Sao_Paulo.

## Running it

```bash
cd start-kit
pnpm install
cp .env.example .env     # optional: put PRIVATE_RELAYER_API_KEY here for sponsored fees
cargo test --workspace   # contract tests
pnpm test:unit -- --run  # unit tests
pnpm test:integration    # Playwright (builds and previews the app)
pnpm dev                 # open http://localhost:5173
```

With the server running, the real-assistant test script drives the owner
page in a browser and two assistants through the API (33 checks covering
all six scenes: confirmed delivery, deadline missed with guarantee,
inspection-window silence release, contest settled by mutual split,
contest accepted by the store and contest withdrawn by the buyer; plus
refusals, decline and key revocation):

```bash
cd start-kit
node scripts/real-assistant-test.mjs
```

Needs Rust with the `wasm32v1-none` target, Node 26, pnpm, and internet
access for Stellar testnet RPC and Friendbot. The demo generates
disposable buyer and store wallets per negotiation and funds them from
the testnet Friendbot; only hashes and amounts go on-chain. The server
reads the deployed contract id from `start-kit/caatinga.artifacts.json`
(written by Caatinga, never hand-edited).

## Repository structure

```text
.
├── README.md               This file (English)
├── README.pt-BR.md         Portuguese (Brazil) version
├── AGENTS.md               Roles and rules for agents
├── .assistant/             Pointer to the coordination scheme
├── LICENSE                 MIT
├── start-kit/              NearX Start Kit base + DealBond demo
│   ├── contracts/dealbond/ Soroban contract (DealEscrow + ResponseBond) and tests
│   ├── src/                SvelteKit demo screen, assistant API, keys and orchestration
│   ├── scripts/            Real-assistant test script (DB-007)
│   └── caatinga.*          Deploy config and testnet contract id (written by Caatinga)
└── docs/
    ├── README.md           How project control works here
    ├── requests/           Numbered proposals (DB-001, DB-002, ...)
    ├── changes/            Numbered completed steps (0001, 0002, ...)
    ├── decisions/          Closed decisions, dated
    ├── assistant-api.md    Assistant communication API reference
    ├── real-assistant-test.md  Didactic real-assistant test script (DB-007)
    ├── public-demo-deployment.md  Publication guide for the owners (DB-008)
    └── brand/              Official logo, panel and brand notes
```

Every proposal, completed step and closed decision is recorded in
`docs/` — see [docs/README.md](docs/README.md) for the conventions.

## License

MIT — see [LICENSE](LICENSE).
