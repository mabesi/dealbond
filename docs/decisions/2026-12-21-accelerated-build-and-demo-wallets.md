# Decision: accelerated build and demo wallet model

Date: December 21, 2026
Status: closed

## 1. Schedule accelerated

The owner authorized bringing the December 22 step (minimum contract
with the two locks and the deal screen) forward to December 21, 2026,
and asked for the December 23 items too (missed-deadline scene,
spending cap, deal hash on the receipt). The December 26–28 window
remains for polish, README refresh and the clean-clone test; submission
remains December 29 before 17:00 (America/Sao_Paulo).

## 2. Contract behavior fixed for the submission

- One contract (`DealBond`) holds both locks: buyer amount (DealEscrow)
  and store guarantee of 20% computed on-chain (ResponseBond).
- Release needs both the store's authorized receipt hash recorded
  on-chain and the buyer's authorized "received" confirmation, both
  inside the deadline.
- After the deadline, anyone may trigger the refund; funds always go to
  the buyer (amount + guarantee). A receipt recorded but never confirmed
  does not block the refund.
- Alternatives considered: separate bond contract (more surface, ruled
  out by the closed decision of 2026-12-21); buyer confirmation alone
  (no store-side proof, ruled out the same day).

## 3. Demo wallets and owner approval

For the end-to-end demo, each negotiation generates two disposable
testnet keypairs on the server (buyer assistant and store assistant),
held only in memory for the demo session and funded by Friendbot. The
owner approves the readable agreement on screen, with amount and
destination in plain language, before anything is locked; above the
spending cap the assistant stops and asks.

The Start Kit's passkey smart-account sign-in is not part of the
DealBond demo flow yet. Alternative considered: wiring passkey accounts
for the assistants and the owner on the first day (more moving parts,
risk to the same-day checkpoint). Passkey sign-in can still be added
after the checkpoint if time remains.

## 4. Relayer optional with direct fallback

Transactions go through the OpenZeppelin relayer when the testnet key is
present in the local `.env`; if the relayer is not configured or cannot
submit, the server submits the same signed transaction directly to
Stellar RPC using the disposable wallet. Both paths were run and
verified the same day; the demo does not depend on the relayer key.
