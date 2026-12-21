# 0012 — Live deal page for real assistants (DB-006)

Date: December 21, 2026

Completed proposal DB-006: the demo tab now reflects real assistants
live while keeping the simulated scene unchanged for visitors without
keys.

## What landed

- `start-kit/src/lib/components/real/RealDealPanel.svelte` — polls
  `/api/owner/negotiations` and shows the latest real negotiation live:
  buyer/store assistant names, item, spending cap, store rules,
  full proposal conversation labeled by side, and a plain-language event
  line for each status. When the deal closes it shows the readable
  agreement (item, price, deadline with countdown, 20% guarantee,
  destination address, deal hash) with **Approve and lock** and
  **Decline**; after lock it shows the deal card, live testnet links as
  each step happens, receipt hash/signature, **Confirm "received" and
  release payment**, automatic refund claim (and manual button) when the
  deadline passes, and the final receipt/refund receipt with hashes and
  links. The page never invents state: everything comes from the owner
  API.
- `start-kit/src/routes/+page.svelte` — demo tab now has a mode toggle
  **Simulated scene** / **Real assistants**. Simulation stays the
  default and is unchanged; real mode shows `AssistantKeys` plus
  `RealDealPanel`.
- Owner API routes: `/api/owner/negotiations` (state list), `[id]/approve`
  (requires `{ approved: true, dealHash }` matching the frozen deal),
  `[id]/decline`, `[id]/confirm`, `[id]/refund`.

## How it was verified (2026-12-21)

- Real browser + two real assistant clients via
  `scripts/real-assistant-test.mjs`:
  - Scene A: live conversation appeared, readable agreement showed with
    Approve and Decline; before approval the page had zero testnet links
    and the API state had no `links`/balances. Approve locked both sides
    and the open link appeared immediately; store receipt link appeared
    immediately after the API receipt call; confirm released the payment
    and the receipt showed all three links, hashes and balances (buyer
    9990.00, store 10010.00).
  - Scene B: same steps to the lock, open link on approval; store did not
    deliver; after the 30-second deadline the page auto-claimed the
    refund, showed the refunded status and refund link, final balances
    buyer 10002.00 / store 9998.00.
  - Decline: readable agreement declined on the page; status `declined`,
    no testnet link, no balances/locks.
- Simulated scene regression: `pnpm test:integration` passed 3 tests
  (landing page + both mocked simulation scenes, including approval
  gating and per-step links); `pnpm check` 0 errors/0 warnings.
- No browser page errors or console errors during the full run.
