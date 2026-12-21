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
The money only moves when delivery is proven — or comes back, with the
store's guarantee, when the deadline passes without delivery.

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
4. **Deliver and release.** Delivery is proven by a signed receipt from
   the store, with its hash recorded, plus the buyer's "received"
   confirmation. Both together release the escrow and return the
   guarantee.
5. **Or refund with guarantee.** If the deadline passes without delivery,
   the buyer gets the amount back plus the store's 20% guarantee.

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
- **DealBond contract** deployed to Stellar testnet on December 21,
  2026: one contract, two locks (`open_deal`, `submit_receipt`,
  `confirm_received`, `claim_refund`), with 12 contract tests passing
  ([change 0007](docs/changes/0007-contract-and-testnet-demo.md)).
  Testnet contract:
  [`CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`](https://stellar.expert/explorer/testnet/contract/CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D).
- **Public demo live** at
  [dealbond.mabesi.com.br](https://dealbond.mabesi.com.br) since
  December 21, 2026 (DB-008 executed,
  [change 0021](docs/changes/0021-public-demo-deployed-and-readme.md)):
  the tabbed page, the assistant API with mandatory connection keys and
  the abuse limits from
  [change 0015](docs/changes/0015-public-demo-preparation.md), running in
  a container with known resource limits and **without a relayer key** —
  the disposable demo wallets submit directly to Stellar testnet.
- **Demo** on `start-kit/`: two simulated assistants negotiate inside the
  store's rules and the owner's spending cap; the owner approves a
  readable agreement; both outcomes work end to end (confirmed delivery
  releasing both locks, and missed deadline refunding the amount plus
  the store's 20% guarantee); the receipt shows the deal hash and
  transaction links. The demo runs with relayer-sponsored fees when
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
  real assistants on Stellar testnet. See the
  [assistant API](docs/assistant-api.md), the
  [real-assistant test script](docs/real-assistant-test.md) and changes
  [0010](docs/changes/0010-assistant-communication-api.md),
  [0011](docs/changes/0011-assistant-connection-keys.md),
  [0012](docs/changes/0012-live-deal-page-for-real-assistants.md),
  [0013](docs/changes/0013-real-assistant-test-script.md).
- The demo uses disposable testnet wallets generated for each
  negotiation; passkey sign-in is not wired into the demo flow yet.
- Next step: polish, README refresh and clean-clone test on December
  26–28, then submit on December 29 before 17:00 (America/Sao_Paulo).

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
page in a browser and two assistants through the API (both scenes,
refusals, decline, key revocation):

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
