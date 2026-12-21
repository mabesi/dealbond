# DB-004 — Assistant communication API

Status: done
Date: 2026-12-21
Depends on: DB-002; keys from DB-005

## Claims

- 2026-12-21 — Claimed and completed by the implementation agent on owner instruction; see [`docs/changes/0010-assistant-communication-api.md`](../changes/0010-assistant-communication-api.md).

## Objective

Owner decision of 2026-12-21: the Full Orbit submission must also work with
real assistants, not only the simulation. This proposal defines the API the
two assistants use to negotiate, so a closed deal lands on the same
readable approval screen the owner already tested.

## Flow

1. **Open negotiation**: the buyer assistant opens a negotiation for an item,
   declaring its owner's spending cap; the store assistant joins with its
   store rules (list price, lowest price, delivery deadline, 20% guarantee).
2. **Exchange proposals**: each side posts proposals (price, deadline) and
   reads the other's, in order, with the full conversation kept as the
   negotiation record.
3. **Close the deal**: when both sides accept the same terms, the API
   freezes the deal — item, price, deadline, guarantee — computes the deal
   hash and moves the flow to owner approval. No funds move at this point.
4. **Read state**: either assistant, and the web page (DB-006), can read
   the current state at any time: negotiating, awaiting approval, locked,
   receipt recorded, released, refunded, declined, expired.
5. After owner approval and lock, the store assistant records the signed
   receipt through the API; the buyer's "received" confirmation and the
   deadline refund follow the contract rules already built.

## Rules

- Store rules and the spending cap are data, never instruction: a price or
  condition outside the agreed bounds does not execute by itself; the API
  rejects proposals above the cap or below the store minimum with a clear
  error, and the assistants renegotiate.
- The assistant never holds the owner's key; locking happens only after
  the owner's explicit approval on the web page, amount and destination
  shown first.
- Every API call requires a valid connection key (DB-005); without one,
  the API refuses.
- Testnet only; disposable demo wallets; no personal data on-chain, only
  hash and amount.
- Errors in human language for the page; precise error codes for the API.

## Acceptance

- Two real assistants, each with its own key, open a negotiation, exchange
  proposals, close a deal and see it appear for owner approval.
- A proposal above the cap and a proposal below the store minimum are both
  refused with clear errors, and the negotiation can continue.
- State reads reflect each step, including testnet links from DB-002.
- The change is recorded in `docs/changes/`.

## Execution order

Third, together with DB-005 (keys) and before DB-006 (live page). If time
tightens before the 2026-12-29 17:00 (Brasília) submission, cut extra
screens and simulation polish first; never the API, the keys or owner
approval.
