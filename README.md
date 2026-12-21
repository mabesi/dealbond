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
  <code>Status: Start Kit installed and tests green — no DealBond contract code yet; testnet only.</code>
</p>

<p align="center">
  <img src="./docs/brand/negotiation-panel.svg" alt="Two AI assistants negotiating a sealed deal, with escrow and a 20% guarantee" width="900">
</p>

---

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

🚧 **Start Kit installed and tests green — no DealBond contract code yet.**

- Repository created on December 21, 2026, with this documentation
  structure from day one.
- Build proposal [DB-001](docs/requests/DB-001-build-dealbond.md)
  records the scope and the decisions closed on December 21, 2026.
- NearX Start Kit installed under `start-kit/` on December 21, 2026;
  its contract, unit and Playwright tests pass
  ([change 0006](docs/changes/0006-start-kit-installed-and-tests-green.md)).
- Next step: build the minimum contract with the two locks and the deal
  screen, aiming for an end-to-end demo on December 22, 2026.

## Running it

The DealBond demo is not wired yet. The Start Kit base in `start-kit/`
already runs its own checks:

```bash
cd start-kit
pnpm install
cargo test --workspace   # contract tests
pnpm test:unit           # unit tests (needs .env copied from .env.example)
pnpm test:integration    # Playwright
```

The full demo commands (install, test, local demo) will land here once
the deal screen is wired, verified from a clean clone. Planned base:
NearX Start Kit, browser passkey (no seed phrase) and a sponsored-fee
relayer, with the demo also working without the relayer as a fallback.

## Repository structure

```text
.
├── README.md               This file (English)
├── README.pt-BR.md         Portuguese (Brazil) version
├── AGENTS.md               Roles and rules for agents
├── .assistant/             Pointer to the coordination scheme
├── LICENSE                 MIT
├── start-kit/              NearX Start Kit base (SvelteKit app + Soroban contract)
└── docs/
    ├── README.md           How project control works here
    ├── requests/           Numbered proposals (DB-001, DB-002, ...)
    ├── changes/            Numbered completed steps (0001, 0002, ...)
    ├── decisions/          Closed decisions, dated
    └── brand/              Official logo, panel and brand notes
```

Every proposal, completed step and closed decision is recorded in
`docs/` — see [docs/README.md](docs/README.md) for the conventions.

## License

MIT — see [LICENSE](LICENSE).
