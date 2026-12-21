# DB-007 — Real-assistant test script

Status: done
Date: 2026-12-21
Depends on: DB-004, DB-005, DB-006
Submission deadline: 2026-12-29 17:00 (Brasília)

## Claims

- 2026-12-21 — Claimed and completed by the implementation agent on owner instruction; see [`docs/changes/0013-real-assistant-test-script.md`](../changes/0013-real-assistant-test-script.md).

## Objective

A didactic, easy script to prove the submission works with real assistants
before the deadline, with clear roles, steps and acceptance criteria.

## Who plays which role

- **Store assistant**: an assistant acting for the demo store, with store
  rules fixed for the test — Tactile mechanical keyboard, list price
  12 XLM, lowest price 9 XLM, 20% guarantee locked at opening, delivery
  deadline agreed in the deal.
- **Buyer assistant**: an assistant acting for the buyer, authorized up to
  a 10 XLM spending cap for this purchase.
- **Owner**: approves or declines the readable deal on the web page and
  confirms "received" in the delivery scene. The owner never hands a key
  to either assistant.

## Preparation

1. Owner generates one connection key per assistant on the page (DB-005)
   and delivers each key through the secure path that assistant indicates,
   never through chat.
2. Each assistant confirms it can reach the API with its key; a call
   without a key is refused, proving the gate works.
3. Owner opens the demo tab in real-assistant mode (DB-006) and keeps the
   page visible during the test.

## Scene A — delivery confirmed

1. Buyer assistant opens the negotiation declaring the 10 XLM cap; store
   assistant joins with its rules.
2. They exchange proposals on the page, live. Expected shape: an offer
   below 9 XLM is refused by the rules, and the deal closes at or below
   10 XLM with a 20% guarantee.
3. The readable summary appears; owner checks item, price, deadline and
   guarantee, then approves. Escrow locks both sides; the testnet link
   appears immediately.
4. Store assistant records the signed receipt; its link appears.
5. Owner confirms "received"; payment releases, guarantee returns to the
   store, final receipt shows hashes and all transaction links.

## Scene B — deadline missed

1. Same opening, negotiation and owner approval; escrow locks with both
   locks and its testnet link. Nothing happens before approval.
2. The store does not deliver; the deadline passes.
3. Refund returns the amount plus the 20% guarantee to the buyer, with the
   refund link and final receipt on the page.

## Acceptance criteria

- Both scenes complete end to end with real assistants before submission.
- Refusals work: proposal above cap, proposal below store minimum, call
  without a valid key, revoked key.
- Declining at approval locks nothing.
- Every recorded step shows its testnet link from escrow opening onward.
- Contract tests green; each executed step recorded in `docs/changes/`;
  results reported as what is standing, what is missing and the next step,
  never declaring ready what was not tested running.

## Order and cut line

Run Scene A first, then Scene B, then the refusal checks. If time
tightens: cut simulation polish, extra screens and any optional feature
first. Never cut the API, the keys, owner approval, the two locks or this
test. Target: both scenes proven with margin before 2026-12-29 17:00
(Brasília), leaving the submission morning for polish, README and a clean
clone check.
