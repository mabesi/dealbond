# DB-003 — Page in tabs: visual explanation and demo

Status: executed on 2026-12-21 in change 0008 (commit b388ca8)
Date: 2026-12-21
Depends on: DB-002

## Objective

Split the prototype page into tabs so a first-time visitor understands the
project before touching the demo, and a returning visitor goes straight to
the negotiation. Owner direction from 2026-12-21: didactic and easy flow,
visual explanation, simple diagrams, more images and less text.

## Flow

1. **Explanation tab** (opens first for new visitors): the whole flow as a
   simple diagram — assistants negotiate, owner approves, escrow locks the
   amount and the store's 20% guarantee, confirmed delivery releases,
   missed deadline refunds with the guarantee. Short captions, common
   language, no jargon in the main explanation.
2. Tools used as small cards or icons with one line each: Stellar testnet,
   Soroban contract, NearX Start Kit, passkey, OpenZeppelin relayer.
3. How to test, as numbered visual steps for both scenes: delivery
   confirmed and deadline missed, including what to click and what result
   to expect (release with guarantee returned; refund plus guarantee).
4. **Demo tab**: the negotiation flow itself, unchanged in behavior, with
   the scene selector, spending cap, readable approval and receipt.
5. The official logo and negotiation panel stay in the header area; the
   explanation reuses the brand palette (red and gold).

## Rules

- English only on the page; `README.pt-BR.md` remains the single exception
  in the repository.
- Explanation never blocks the flow: one click reaches the demo tab.
- Diagrams are simple and readable on a phone first; text supports the
  image, never replaces it.
- No screenshots requested from the owner; review happens by clicking the
  local server.

## Acceptance

- A new visitor can explain back, from the explanation tab alone, what
  DealBond does, which tools it uses and how to run both test scenes.
- Both scenes still complete end to end from the demo tab after DB-002.
- The change is recorded in `docs/changes/`.

## Execution order

Executed second, together with DB-002, in change 0008 (commit b388ca8):
"How it works" visual tab and "Live demo" tab. DB-006 later adds the
real-assistant live view to the demo tab without redesigning the
explanation. Recorded here so the batch numbering and references stay
intact; no further execution is pending.
