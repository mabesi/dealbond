# Decisions closed on 2026-12-21 — DealBond scope

Recorded the same day they were made, one at a time. Changing any of
these means writing a new dated record that supersedes this one.

## 1. Keep DealEscrow + ResponseBond

Both parts stay in scope for the Full Orbit submission (December 29,
2026), without applying the earlier cut rule. December 22, 2026 remains
the end-to-end demo checkpoint.

## 2. ResponseBond: 20% guarantee, same contract

The store deposits a guarantee of 20% of the deal amount at opening, in
the same contract as DealEscrow. One contract, two locks. Delivered and
confirmed: both unlock. Deadline missed: buyer receives the amount back
plus the guarantee.

Alternatives considered: a separate bond contract (more surface, slower
to build and explain); no guarantee (loses the response incentive that
names the product).

## 3. Proof of delivery: signed receipt + buyer's "received"

Delivery is proven by a signed receipt from the store, with its hash
recorded, plus the buyer's "received" confirmation. Both together
release the escrow.

Alternatives considered: buyer confirmation alone (no store-side proof);
automatic proof (cut candidate if the schedule slips).

## 4. Name and repository

The project is named **DealBond**; the public repository is
`mabesi/dealbond`, created by the owner on 2026-12-21. Construction
happens in a dedicated workspace, separate from other projects, with
numbered proposals, completed steps and dated decisions recorded in
`docs/` from day one.
