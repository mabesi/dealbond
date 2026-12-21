# DB-006 — Live deal page for real assistants

Status: done
Date: 2026-12-21
Depends on: DB-003, DB-004, DB-005

## Claims

- 2026-12-21 — Claimed and completed by the implementation agent on owner instruction; see [`docs/changes/0012-live-deal-page-for-real-assistants.md`](../changes/0012-live-deal-page-for-real-assistants.md).

## Objective

The web page reflects the real negotiation as it happens, so the owner
watches the assistants talk, approves the readable deal, and follows the
escrow to release or refund — the same flow already proven in simulation,
now driven by real assistants through the API.

## Flow

1. In the demo tab (DB-003), the owner picks the scene: simulated
   demonstration, or real assistants. The simulation stays as the scene
   for visitors who arrive without an assistant.
2. With real assistants, the page shows the conversation live as proposals
   arrive through the API, each side labeled, with the store rules and the
   spending cap visible.
3. When the deal closes, the readable summary appears for approval: item,
   price, deadline, 20% guarantee, amount and destination. Approve locks
   both sides in the contract; decline ends with nothing locked.
4. From escrow opening onward, each recorded step shows its testnet link
   immediately (DB-002): lock, signed receipt, "received" confirmation,
   refund.
5. The final receipt matches the simulated one: what was bought, from
   whom, how much, guarantee returned or paid, deal hash, receipt hash and
   transaction links.

## Rules

- The page never invents state: everything shown comes from the API state
  (DB-004) and the contract.
- Owner approval is explicit and separate from the assistants' agreement;
  assistants closing a deal never locks funds by themselves.
- Human language first; hashes and links as proof below the main message.
- English only; phone first.

## Acceptance

- A negotiation between two real assistants appears live on the page, the
  owner approves, and both outcomes complete with links at every step.
- The simulated scene still works unchanged for visitors without keys.
- The change is recorded in `docs/changes/`.

## Execution order

After DB-004 and DB-005, before the real-assistant test script (DB-007).
Cut order if time tightens: simulation polish and extra screens first;
never the live reflection, the API, the keys or owner approval.
