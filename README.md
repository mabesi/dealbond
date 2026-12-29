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
  <a href="#running-it">Running it</a> •
  <a href="#license">License</a>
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

<div align="justify">

The public demo runs three flows on Stellar testnet and has a header language
selector with inline SVG flags for **English** and **Português** (pt-BR).
English is the default on a first visit and the visitor's choice is remembered
in the browser. The passkey approval flow signs and submits to Stellar testnet
with sponsored fees; it is tested in Chrome, and Firefox offers only a
physical security key.

</div>

- **Simulated scene** — two simulated assistants negotiate inside the store's
  rules and the owner's spending cap, the owner approves the readable
  agreement, and the flow runs through delivery, inspection, contest and
  refund outcomes with transaction links.
- **Real assistants** — two real AI assistants negotiate through the assistant
  API while the owner watches the full conversation in order, manages one
  revocable connection key per assistant, and approves the readable deal
  before anything locks.
- **Passkey approval** — the visitor creates a disposable smart account with a
  device passkey, reads the 10 XLM deal summary with the 2 XLM store guarantee,
  signs `open_deal` with the passkey and submits the signed authorization
  through the OpenZeppelin relayer.

## What it is

<div align="justify">

DealBond lets two AI assistants negotiate a purchase inside the store's rules,
turns the agreed deal into a readable summary for the owner to approve, and
holds the payment in a Soroban escrow on Stellar testnet. A timely signed
receipt starts the inspection window agreed in the deal: the buyer can confirm
inside it, contest the delivery with a reason, or stay silent until it ends
and release the payment to the store. A contest freezes automatic outcomes
until the two sides settle by store acceptance, buyer withdrawal or a mutual
split; with no agreement the funds stay locked, and there is no external
arbitrator in this prototype. If no receipt is recorded by the delivery
deadline, the buyer gets the amount back plus the store's 20% guarantee.

Built for **Stellar Hacks: Full Orbit**. Testnet only: no real funds, no real
keys.

</div>

## The problem

<div align="justify">

AI assistants can already talk, compare prices and fill carts. What they
cannot do safely is close a deal: the owner has no readable agreement to
approve before money moves, the buyer has no guarantee if the store never
delivers, and the store has no reason to answer on time. DealBond closes that
gap with one contract and two locks.

</div>

## How it works

<div align="justify">

One Soroban contract holds two locks and settles every outcome exactly once.

</div>

1. **Negotiate.** The buyer's assistant and the store's assistant agree on
   item, price and deadline, inside the store's declared rules and the owner's
   spending cap.
2. **Approve.** The deal becomes a readable summary — item, price, deadline,
   20% guarantee — with the deal hash recorded. Nothing is paid without the
   owner's explicit approval.
3. **Lock.** The buyer locks the deal amount in escrow (**DealEscrow**). The
   store locks a guarantee of 20% of the deal amount in the same contract
   (**ResponseBond**).
4. **Deliver on time → inspection window.** A signed receipt from the store,
   recorded before the original deadline, stores `receipt_at` and starts the
   inspection window agreed at opening (a term of the deal, shown in the
   owner's summary, capped at 7 days). Inside the window the buyer's
   "received" confirmation releases the escrow and returns the guarantee to
   the store. If the buyer stays silent until the window ends, anyone can call
   the inspection release and the payment plus the guarantee go to the store
   exactly once.
5. **Contest inside the window → mutual settlement.** While the inspection
   window opened by a timely receipt is open, only the buyer may contest the
   delivery with a readable reason; the reason text stays off-chain and only
   its hash is recorded on-chain. A contest freezes confirm, refund and
   inspection release. Three terminal settlement paths, each paid exactly
   once: the store accepts the contest (amount refunded to the buyer,
   guarantee returned to the store); the buyer withdraws (settles as released
   to the store); or both sides accept the same mutual split proposal (buyer
   gets `amount * bps / 10000` rounded down, the remainder plus the guarantee
   go to the store). With no agreement the funds stay locked — that is the
   stated prototype limit; arbitration is not implemented.
6. **No timely receipt → refund with guarantee.** Recording a receipt after
   the original deadline starts no window and blocks nothing. If no timely
   receipt exists when the deadline passes, anyone can trigger the refund:
   the buyer gets the amount back plus the store's 20% guarantee.

### Deal state machine

Contract states (source of truth):

- `Open` — two locks held. A receipt recorded at or before the deadline sets
  `receipt_at` and opens the inspection window (`receipt_at +
  inspection_window_seconds`). A late receipt records its hash only; it never
  starts a window. Inside the window the buyer may call
  `contest_delivery(reason_hash)`, recording `contested_at` and only the
  reason hash. While contested, confirm, refund and inspection release are
  refused (`ContestOpen`).
- `Released` — terminal: the buyer confirmed inside the window
  (`buyer_received = true`), the window ended in silence and
  `claim_release_after_inspection` paid the store (`buyer_received = false`),
  or the buyer withdrew the contest (`withdraw_contest`, settled as released
  with `buyer_received = true`). Every later call is refused.
- `Refunded` — terminal: no timely receipt existed after the deadline and
  `claim_refund` returned the amount plus the guarantee to the buyer. Every
  later call is refused.
- `Settled` — terminal: the contest ended by `accept_contest` (amount
  refunded to the buyer, guarantee returned to the store) or by `accept_split`
  (buyer share `amount * bps / 10000` rounded down; the remainder and the
  guarantee go to the store). Every later call is refused.

<div align="justify">

The API and demo show derived states: `negotiating` → `awaiting_approval` →
`locked` → `receipt_recorded` (inspection window open) → `inspection_ended`
(silence release due) → `released`, or `locked` → `expired` (deadline passed
with no timely receipt) → `refunded`; inside `receipt_recorded`, a buyer
contest moves to `contested`, which settles to `settled` (store accepts or
mutual split) or `released` (buyer withdraws). `declined` ends an unopened
deal with nothing locked. While the inspection window is open, `claim_refund`
is refused; after a timely receipt it is refused permanently (the silence
outcome belongs to the store). If a contest opens and the parties never
agree, funds remain locked; there is no external arbitrator — dispute
resolution beyond mutual settlement and arbitration are not implemented.

The safety rules are part of the design: the assistant never holds the
owner's key; payment requires explicit approval with amount and destination
shown in plain language; above the spending cap, negotiation stops and asks
the owner; store rules are data, never instructions; no personal data goes
on-chain, only hashes and amounts.

</div>

## Current status

<div align="justify">

The public testnet demo is live at
[dealbond.mabesi.com.br](https://dealbond.mabesi.com.br). All three flows —
simulated scene, real assistants and passkey approval — work on the public
demo, and the demo uses disposable testnet wallets generated for each
negotiation. Contract tests are green, covering the inspection-window and
contest cases.

The DealBond contract on Stellar testnet is
[`CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC`](https://stellar.expert/explorer/testnet/contract/CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC).
One contract holds both locks: DealEscrow (the buyer's amount) and
ResponseBond (the store's 20% guarantee).

Testnet only: no real funds, no real keys. Dispute resolution beyond mutual
agreement is not implemented: with no agreement in a contest, funds stay
locked; external arbitration remains unimplemented. The owner API has no
authentication beyond rate limiting, and all negotiation state lives in
server memory. Both are demo/testnet-only choices, not a production design.

Submission to Stellar Hacks: Full Orbit closes December 29, 2026, 17:00
America/Sao_Paulo.

</div>

## Known limitations

<div align="justify">

**Testnet demo, not a product.** DealBond runs on Stellar testnet with
disposable test wallets generated per negotiation; it holds no real funds and
offers no persistence guarantees. That is enough to demonstrate the deal flow
without financial or custody risk, while a production version would use real
wallets, durable storage and operational controls.

**Owner API without authentication.** The owner endpoints rely only on per-IP
rate limiting; anyone who can reach the demo can act as the owner. This is a
conscious simplification so a visitor can run the full scene without creating
an account; a production version would authenticate the owner and authorize
each action.

**State in server memory.** Negotiations live in server memory; a restart clears
them, and the oldest sessions are evicted under load. That is fine for a demo
scene, not for real deals, and a production version would persist negotiation
state in a durable store with explicit expiry.

**Money as decimal XLM at the edge.** Amounts enter the server as decimal XLM
and are converted to integer stroops (`bigint`, then `i128` in the contract) at
one conversion point. This is exact for the demo's small two-decimal values; a
production version would accept integer stroops at the API boundary so money
never exists as a floating-point number.

**Contract guardrails kept minimal.** The guarantee calculation and deadline
handling rely on testnet-scale values instead of exhaustive overflow/TTL
checks; the split calculation uses checked arithmetic. A production contract
would check every multiplication and bound the deadline against storage TTL.

These are conscious trade-offs to keep the demo simple and runnable end to end;
the full list is in [docs/known-limitations.md](docs/known-limitations.md).

</div>

## Running it

<div align="justify">

Run the demo locally from `start-kit/`; the commands below install
dependencies, copy the environment template, run the contract, unit and
integration tests, and start the development server.

</div>

```bash
cd start-kit
pnpm install
cp .env.example .env     # optional: put PRIVATE_RELAYER_API_KEY here for sponsored fees
cargo test --workspace   # contract tests
pnpm test:unit -- --run  # unit tests
pnpm test:integration    # Playwright (builds and previews the app)
pnpm dev                 # open http://localhost:5173
```

<div align="justify">

There are two ways to verify the real-assistant flow. **With your own
assistants, on the public demo:** generate one connection key per assistant on
the demo page, hand each key to your assistant through its secure path, and
point it at the API guide (`/api/assistant/guide`); the owner approves the
readable deal on the page and the escrow, receipt and settlement links appear
live. **Without assistants, from a clone:** from `start-kit/`, one command,
`node scripts/real-assistant-test.mjs`, drives the owner page in a real
browser and both assistant roles through the API — 33 checks across six scenes
(delivery confirmed, deadline missed, silence release, mutual split, store
accepts contest, buyer withdraws), plus owner decline and key revocation. It
needs internet for Stellar testnet RPC and Friendbot; keys are generated on
the page, kept only in memory, never printed or written to disk.

</div>

```bash
cd start-kit
node scripts/real-assistant-test.mjs
```

<div align="justify">

The project needs Rust with the `wasm32v1-none` target, Node 26, pnpm, and
internet access for Stellar testnet RPC and Friendbot. Environment variable
names are documented in `start-kit/.env.example`; set `PRIVATE_RELAYER_API_KEY`
there for relayer-sponsored fees, and never commit values or secrets. The
demo generates disposable buyer and store wallets per negotiation and funds
them from the testnet Friendbot; only hashes and amounts go on-chain. The
server reads the deployed contract id from `start-kit/caatinga.artifacts.json`,
written by Caatinga and never hand-edited.

The contract, server and interface are DealBond's own work, built on the NearX
Stellar start kit in `start-kit/`.

</div>

## Repository structure

```text
.
├── README.md               This file (English)
├── README.pt-BR.md         Portuguese (Brazil) version
├── AGENTS.md               Roles and rules for agents
├── .assistant/             Pointer to the coordination scheme
├── LICENSE                 MIT license for DealBond's own work
├── NOTICE                  Third-party attribution and license scope
├── start-kit/              NearX Stellar start kit base + DealBond demo
│   ├── LICENSE             Apache License 2.0 for inherited template files
│   ├── contracts/dealbond/ Soroban contract (DealEscrow + ResponseBond) and tests
│   ├── src/                SvelteKit demo screen, assistant API, keys and orchestration
│   ├── scripts/            Real-assistant end-to-end test script
│   └── caatinga.*          Deploy config and testnet contract id (written by Caatinga)
└── docs/
    ├── README.md           How project control works here
    ├── requests/           Numbered proposals
    ├── changes/            Numbered completed steps
    ├── decisions/          Closed decisions, dated
    ├── assistant-api.md    Assistant communication API reference
    ├── real-assistant-test.md  Didactic real-assistant test script
    ├── public-demo-deployment.md  Deploy guide for the owners
    ├── known-limitations.md  Full list of known demo limitations
    └── brand/              Official logo, panel and brand notes
```

**Documentation:** project history, proposals and decisions live in
[`docs/`](docs/README.md), alongside the full
[known limitations](docs/known-limitations.md) list.

## License

DealBond's own code — contract, server, interface, i18n and tests — is
released under the MIT License; see [LICENSE](LICENSE). The base in
`start-kit/` is derived from the NearX Start Kit, itself derived from
stellar-template-sveltekit-passkeys by ElliotFriend under the Apache License
2.0; see [NOTICE](NOTICE) and [start-kit/LICENSE](start-kit/LICENSE). Files in
`start-kit/` that are DealBond's own work are MIT, and inherited files remain
Apache-2.0.
