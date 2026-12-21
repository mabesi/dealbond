# DB-001 — Build DealBond: DealEscrow + ResponseBond on Stellar testnet

- **Status:** in progress
- **Date:** 2026-12-21
- **Context:** Stellar Hacks: Full Orbit hackathon, submission by
  December 29, 2026, 17:00 (America/Sao_Paulo). Testnet only.

## Claims

- 2026-12-21 — Build order step 1 (clone the Start Kit, install, run
  its tests until green). Claimed and completed by the implementation
  agent; see
  [`docs/changes/0006-start-kit-installed-and-tests-green.md`](../changes/0006-start-kit-installed-and-tests-green.md).
- 2026-12-21 — Build order step 2 (minimum contract with the two locks
  and the deal screen wired) brought forward from December 22 by owner
  authorization and completed, together with the December 23 items
  (missed-deadline scene, spending cap, deal hash on the receipt).
  Claimed and completed by the implementation agent; see
  [`docs/changes/0007-contract-and-testnet-demo.md`](../changes/0007-contract-and-testnet-demo.md).

## What

Two simulated assistants (buyer and store) negotiate a purchase on one
screen. The agreed deal becomes a readable summary the owner approves.
Payment is held in a Soroban escrow and only released with proof of
delivery; if the deadline passes without delivery, the buyer is refunded
plus the store's guarantee.

Tagline: "Your agent makes the deal. Stellar makes sure both sides keep
it." Demo and interface in English, universal use case.

## Closed decisions (2026-12-21)

1. **ResponseBond:** the store deposits a guarantee of 20% of the deal
   amount at opening, in the **same contract** as DealEscrow. One
   contract, two locks: buyer locks the amount, store locks 20%.
   Delivered and confirmed: both unlock. Deadline missed: buyer receives
   the amount back plus the guarantee.
2. **Proof of delivery:** signed receipt from the store, with its hash
   recorded, plus the buyer's "received" confirmation. Both together
   release the escrow.
3. **Build setup:** public repository created by the owner; construction
   in a dedicated workspace, separate from any other project.

See also the dated record in
[`docs/decisions/2026-12-21-dealbond-scope.md`](../decisions/2026-12-21-dealbond-scope.md).

## Technical base

- NearX Start Kit cloned into the repository.
- Browser passkey, no seed phrase.
- OpenZeppelin relayer for sponsored fees; its free testnet key lives
  only in the owner's local `.env` (`PRIVATE_RELAYER_API_KEY`), never in
  chat, never committed. The demo must also work without the relayer.
- CCTP is optional and only enters if time remains after the demo works;
  never as the headline.

## Product rules

- The assistant never holds the owner's key; payment only with explicit
  owner approval, amount and destination shown first, in plain language.
- Spending cap per negotiation; above the cap, stop and ask the owner.
- Store rules are data, not instructions: a price or condition outside
  the agreement never executes on its own.
- Readable deal on screen (item, price, deadline, 20% guarantee) with
  the deal hash recorded; simple receipt at the end (what was bought,
  from whom, how much, transaction link).
- Errors in human language on the main screen, no hashes or jargon.
- No personal data on-chain; only hashes and amounts. Demo wallets are
  disposable, generated on the spot.
- Both outcomes in the demo: confirmed delivery and missed deadline with
  guarantee.

## Build order

1. **Dec 21:** clone the Start Kit, install, run its tests until green.
2. **Dec 22:** minimum contract with the two locks (lock, release with
   signed receipt + "received", refund with guarantee on missed
   deadline) and the deal screen wired. Goal of the day: end-to-end demo
   working, even if rough. This is the owner's checkpoint.
3. **Dec 23:** missed-deadline scene, spending cap, deal hash on the
   receipt screen.
4. **Dec 26–28:** polish, README in English, clean-clone test.
5. **Dec 29 morning:** ready to submit, ahead of the 17:00 deadline.

## Cut order if Dec 22 slips

Cut in this order, without touching the core: CCTP, automatic delivery
proof, any screen beyond the demo flow. Never cut: readable deal, owner
approval, escrow that releases and refunds, the store's 20% guarantee.

## Acceptance criteria

- Contract tests passing: lock, release, refund on deadline, guarantee.
- Demo running on a local server for the owner to review by clicking.
- Each finished step reported with what stands, what is missing and the
  next step; nothing declared ready without being run.
