# DB-002 — Deadline scene fix and testnet links from escrow opening

Status: executed on 2026-12-21 in change 0008 (commit b388ca8)
Date: 2026-12-21
Depends on: DB-001 (build), change 0007 (contract and simulated demo)

## Objective

Fix the finding from the owner's hands-on test on 2026-12-21: in the
deadline-missed scene the flow ran to the end automatically, without the
owner approving or locking anything, ending in "Deadline missed — refunded
with guarantee". That breaks the core product rule: payment only with the
owner's explicit approval, amount and destination shown first.

Also add the testnet explorer link from the first contract record in every
flow, instead of only on the final receipt.

## Flow

1. The deadline scene follows the same steps as the delivery scene up to the
   lock: assistant conversation, readable deal summary, "Approve and lock"
   and "Decline" buttons, escrow locked with both locks (buyer amount plus
   the store's 20% guarantee in the same contract).
2. Only after the lock does the store fail to deliver, the deadline pass,
   and the refund return the amount plus the 20% guarantee to the buyer,
   with the final receipt and transaction links.
3. As soon as the escrow opens, the screen shows the testnet explorer link
   for that transaction. Each following step — signed receipt recorded,
   "received" confirmation, refund — shows its own link as soon as it is
   recorded, without waiting for the final receipt. This applies to both
   scenes and to the real-assistant flow (DB-006).

## Rules

- Nothing moves before the owner approves; declining ends the flow with no
  lock and no charge.
- Spending cap per negotiation still applies before approval.
- Human language on the main screen; hashes and explorer links are shown as
  proof, never as the main message.
- Testnet only; no personal data on-chain, only hash and amount.

## Acceptance

- Clicking through both scenes on the local server: in the deadline scene
  nothing happens before owner approval; after approval and lock, the
  refund returns amount plus guarantee.
- Testnet links visible from escrow opening in both scenes, one per
  recorded step.
- Contract tests stay green; the change is recorded in `docs/changes/`.

## Execution order

Executed first in this batch, together with DB-003, in change 0008
(commit b388ca8). It corrected the demo the owner already tested and is a
precondition for DB-006 (live flow page). Recorded here so the batch
numbering and references stay intact; no further execution is pending.
