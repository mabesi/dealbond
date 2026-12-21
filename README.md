# DealBond

> **Your agent makes the deal. Stellar makes sure both sides keep it.**

<!-- Logo: two proposals under review, see docs/brand/. The official logo
     will replace this block once chosen. -->

| Proposal A — Link | Proposal B — Shield |
| --- | --- |
| ![DealBond logo proposal A: interlocking links](docs/brand/logo-proposal-a-link.svg) | ![DealBond logo proposal B: shield with link](docs/brand/logo-proposal-b-shield.svg) |

*Logo proposals under review — the official mark has not been chosen yet.
See [docs/brand](docs/brand/README.md).*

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

🚧 **Structure and proposal stage — no contract code yet.**

- Repository created on December 21, 2026, with this documentation
  structure from day one.
- Build proposal [DB-001](docs/requests/DB-001-build-dealbond.md)
  records the scope and the decisions closed on December 21, 2026.
- Next step: build the minimum contract with the two locks and the deal
  screen, aiming for an end-to-end demo on December 22, 2026.

## Running it

There is nothing to run yet. Once the demo lands, this section will carry
the exact commands (install, test, local demo) verified from a clean
clone. Planned base: NearX Start Kit, browser passkey (no seed phrase)
and a sponsored-fee relayer, with the demo also working without the
relayer as a fallback.

## Repository structure

```text
.
├── README.md               This file
├── AGENTS.md               Roles and rules for agents
├── .assistant/             Pointer to the coordination scheme
├── LICENSE                 MIT
└── docs/
    ├── README.md           How project control works here
    ├── requests/           Numbered proposals (DB-001, DB-002, ...)
    ├── changes/            Numbered completed steps (0001, 0002, ...)
    ├── decisions/          Closed decisions, dated
    └── brand/              Logo proposals and brand notes
```

Every proposal, completed step and closed decision is recorded in
`docs/` — see [docs/README.md](docs/README.md) for the conventions.

## License

MIT — see [LICENSE](LICENSE).
