# Real-assistant test script (DB-007)

A didactic script to prove the submission works with two real assistants
talking through the API, with the owner approving on the page. Testnet
only: no real funds, no real keys, disposable demo wallets generated per
negotiation.

## Who plays which role

- **Store assistant**: acts for the demo store with rules fixed for the
  test — Tactile mechanical keyboard, list price 12 XLM, lowest price
  9 XLM, 20% guarantee locked at opening, delivery deadline agreed in
  the deal.
- **Buyer assistant**: acts for the buyer, authorized up to a 10 XLM
  spending cap for this purchase.
- **Owner**: approves or declines the readable deal on the web page and
  confirms "received" in the delivery scene. The owner never hands a key
  to either assistant.

## Preparation

1. Start the local demo server:

   ```bash
   cd start-kit
   pnpm dev
   ```

   Open `http://localhost:5173/`, go to **Live demo**, then choose
   **Real assistants**.

2. Owner generates one connection key per assistant in **Assistant
   connection keys** (name + role buyer/store → **Generate connection
   key**). Each key is shown once: deliver it through the secure path the
   assistant indicates, never through chat.

3. Each assistant confirms it can reach the API with its key:

   ```bash
   curl -s "$BASE/api/assistant/me" -H "Authorization: Bearer $DEALBOND_BUYER_KEY"
   ```

   A call without a key must be refused (`401 MISSING_KEY`/`INVALID_KEY`).

4. Keep the **Real assistants** page visible during the test: it polls
   the API and shows the conversation, rules, spending cap, approval
   card, testnet links and receipt live.

## Automated run (recommended)

With the server running, one command drives the owner page with a real
browser and the two assistants through the API:

```bash
cd start-kit
node scripts/real-assistant-test.mjs
```

Optional: `BASE_URL=http://127.0.0.1:5173` (default) and `HEADED=1` to
watch the browser. The script generates the keys on the page (shown once,
kept only in memory), never prints them and never writes them to disk.
It needs internet access for Stellar testnet RPC and Friendbot.

It runs 33 checks: preparation and key gate; Scene A delivery confirmed;
Scene B deadline missed; Scene C delivered on time with buyer silence and
inspection release; Scene D buyer contests and both sides agree a mutual
split; Scene E store accepts the contest; Scene F buyer withdraws the
contest; owner decline; revocation and regeneration; and no browser
errors. See [change 0013](../changes/0013-real-assistant-test-script.md)
for the last run result.

## Public demo test with two real assistants

On December 21, 2026, the flow was tested end to end on the public demo
(`https://dealbond.mabesi.com.br`) with two real AI assistants from the
project owner's team: **Mia** as the buyer assistant, with a 10 XLM
spending cap, and **Jimmy** as the store assistant, selling the Tactile
mechanical keyboard with list price 12 XLM, minimum 9 XLM and the 20%
guarantee.

- Connection keys were generated on the demo page (one per assistant,
  shown once) and delivered to each assistant through its own secure
  path, never through chat.
- **Delivery confirmed:** the assistants negotiated with rule refusals,
  the owner approved the readable agreement on the page, both locks were
  placed, the store assistant recorded the signed receipt, the owner
  confirmed "received" inside the inspection window, and the payment was
  released with the guarantee returned to the store.
- **Deadline missed:** no receipt was recorded; the refund returned the
  amount plus the store's 20% guarantee to the buyer.
- The full assistant conversation and every testnet transaction link
  were visible on the page; the owner watched and approved from the
  separate Assistant keys and Negotiation tabs.

Honest boundary: both assistants belong to the project owner's team.
This test proves the API, the connection keys and the deal scene work
with real assistants outside the page; it is not third-party adoption.

## Manual walkthrough

### Scene A — delivery confirmed

1. Buyer assistant opens the negotiation declaring the 10 XLM cap; the
   store assistant joins with its rules. Both appear live on the page.
2. They exchange proposals. Expected: an offer of 8 XLM is refused
   (`BELOW_STORE_MINIMUM`), an offer of 11 XLM is refused
   (`ABOVE_SPENDING_CAP`), and the deal closes at 10 XLM with a 2 XLM
   (20%) guarantee. The accepting side is the one that did not make the
   proposal.
3. The readable agreement appears on the page with item, price,
   deadline, inspection window, guarantee, destination and deal hash.
   Nothing is locked yet.
4. Owner clicks **Approve and lock 10.00 XLM**. The escrow locks both
   sides and its testnet link appears immediately.
5. Store assistant calls `POST /api/assistant/negotiations/:id/receipt`
   with its key; the signed receipt hash is recorded, the inspection
   window opens and its link appears.
6. Owner clicks **Confirm "received" and release payment** inside the
   inspection window. Payment releases to the store, the guarantee returns
   to the store, and the receipt shows deal hash, receipt hash and all
   three transaction links.

### Scene B — deadline missed with guarantee

1. Same opening, proposals and owner approval: buyer opens, store joins,
   they agree 10 XLM with a short demo deadline (30 seconds), the
   readable agreement appears.
2. Nothing happens before the owner clicks **Approve and lock 10.00 XLM**.
   After approval the escrow is locked with both locks and its testnet
   link appears.
3. The store assistant does not deliver (no receipt call). The deadline
   passes; the page shows the refund being claimed automatically (or the
   owner can click **Claim refund with guarantee**).
4. Refund returns 10.00 XLM + 2.00 XLM guarantee to the buyer; the refund
   link and final receipt appear.

### Scene C — delivered on time, buyer silent, inspection release

1. Store rules include an inspection window (the automated test uses 20
   seconds for a short demo; default is 120 seconds, cap 7 days). Same
   opening, proposals and owner approval: buyer opens, store joins,
   they agree 10 XLM with a short deadline and the 20-second window.
2. Owner clicks **Approve and lock 10.00 XLM**; escrow locks with both
   locks and the open link appears.
3. Store assistant records the signed receipt on time via
   `POST /api/assistant/negotiations/:id/receipt`; the inspection window
   opens and the page shows its countdown.
4. The buyer stays silent. When the window ends, the page calls the
   inspection release (`POST /api/owner/negotiations/:id/inspection-release`
   or `POST /api/assistant/negotiations/:id/inspection-release`); the
   payment plus the guarantee are released to the store exactly once,
   with their own link and receipt ("Inspection window ended — store
   paid").

### Scene D — delivered on time, buyer contests, mutual split

1. Same opening, approval and timely store receipt with an inspection
   window (default 120 seconds). The page shows the contest box with a
   readable reason.
2. Owner enters a readable reason (e.g. "The keyboard arrived with a
   cracked case.") and clicks **Contest delivery**. The reason text stays
   off-chain; its hash is recorded on-chain and automatic outcomes freeze.
3. Store assistant calls `POST /api/assistant/negotiations/:id/split-propose`
   with `{ buyerShareBps: 7000 }`; the page shows the proposed 70/30 split
   and who must act next. A stale acceptance (different bps) is refused
   with `STALE_SPLIT_PROPOSAL`.
4. Buyer assistant calls `POST /api/assistant/negotiations/:id/split-accept`
   with `{ buyerShareBps: 7000 }`. The split settles exactly once: buyer
   receives 70% (rounded down), the remainder plus the 20% guarantee go to
   the store. Balances for a 10 XLM deal: buyer 9997.00, store 10003.00.
5. Receipt shows the split amounts, reason and reason hash, deal hash and
   all transaction links.

### Scene E — buyer contests, store accepts the contest

1. Owner contests a timely delivery as above.
2. Owner clicks **Store accepts the contest (refund buyer)** on the page.
   The buyer gets the deal amount back and the guarantee returns to the
   store (for 10 XLM: buyer 10000.00, store 10000.00).
3. Final receipt shows "Contest accepted — buyer refunded" with the
   contest/acceptance links.

### Scene F — buyer contests, buyer withdraws

1. Owner contests a timely delivery as above.
2. Owner clicks **Buyer withdraws the contest (release to store)** on the
   page. The deal settles as released: store gets the amount plus its
   returned guarantee (for 10 XLM: buyer 9990.00, store 10010.00).
3. Final receipt shows "Contest withdrawn — released to store" with the
   contest/withdrawal links.

With no agreement the funds stay locked; there is no external
arbitrator in this prototype (arbitration stays roadmap).

### Refusal and key checks

- Proposal above the buyer's cap → `422 ABOVE_SPENDING_CAP`.
- Proposal below the store's lowest price → `422 BELOW_STORE_MINIMUM`.
- Proposal with deadline above the store's maximum → `422 DEADLINE_OUT_OF_RULES`.
- Call without a key, with an unknown key, or with a revoked key → `401`.
- Wrong role (buyer trying to join as store or store trying to open) → `403 WRONG_ROLE`.
- Owner declines the readable agreement → status `declined`, no testnet
  link, no locks, no money moved.
- Owner revokes a key → refused immediately; generates a new key → old
  key stops working, new key works.
- Contest/accept-contest/withdraw-contest are owner page actions, never
  assistant API endpoints; split propose/accept are assistant API actions.

## Acceptance criteria

- Both scenes complete end to end with real assistants before submission.
- Refusals work: proposal above cap, proposal below store minimum, call
  without a valid key, revoked key.
- Declining at approval locks nothing.
- Every recorded step shows its testnet link from escrow opening onward.
- Contract tests green; each executed step recorded in `docs/changes/`.
