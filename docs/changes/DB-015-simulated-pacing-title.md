# DB-015 — Simulated flow pacing and visitor title

Date: December 24, 2026

Implemented DB-015 as approved: the simulated flow now advances each
automatic stage about every 3 seconds and shows every result as it happens,
and the backstage "Store rules — data, not instructions" title was replaced
with a visitor-friendly title in English and Portuguese. Nothing was
published to production; VPS, DNS, Caddy, Hostinger and the public demo were
not touched.

## What changed

- **3-second pacing** (`start-kit/src/routes/+page.svelte`): after the owner
  clicks **Approve and lock**, the simulated flow drives the remaining
  stages automatically through `nextPacedStep` / `scheduleNextPacedStep`
  with `SIM_STEP_INTERVAL_MS = 3000`:
  - delivered: escrow opened → 3 s → store delivers signed receipt →
    3 s → buyer confirms receipt (final receipt);
  - contest: escrow opened → 3 s → delivery receipt → 3 s → buyer contest →
    3 s → buyer 70/30 split proposal → 3 s → store accepts split (final
    receipt);
  - silence: escrow opened → 3 s → delivery receipt → inspection window
    ends → auto inspection release (keeps the 3 s minimum gap);
  - missed deadline: escrow opened → wait for the deadline → 3 s minimum
    gap → auto refund claim.
  Each API result updates the screen as soon as it returns, so the visitor
  sees the conversation, agreement, escrow state, receipt, contest/split
  state and final receipt in order. The existing step buttons remain
  clickable to advance sooner; clicking one cancels the pending timer and
  reschedules the next stage with the same 3-second gap. Reset, scenario
  change, cap edit, tab change and demo-mode change cancel pending timers.
  The owner approval step remains explicitly manual (nothing happens before
  the visitor approves).
- **Visitor-friendly title**: "Store rules — data, not instructions" is now
  **"Store's price and delivery rules"** (pt-BR: **"Preços e regras de
  entrega da loja"**). The cap-stop explanation no longer uses the backstage
  "data, not instructions" phrase either; it says the store's limits are
  fixed before the negotiation.
- **Test stability**: `start-kit/playwright.config.ts` caps browser workers
  at 3 so Svelte hydration finishes before early clicks in parallel tests.
- **Docs**: both READMEs mention the 3-second staged simulated flow and that
  the step buttons still work sooner.

## Verification (2026-12-24)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **9 files, 37 tests passed**.
- `pnpm test:integration` — **21 Playwright tests passed**: the 19 previous
  tests (including the manual/paced delivery, missed-deadline, silence and
  contest gating tests, and the new `tests/test.ts` title expectation) plus
  2 new tests in `tests/simulated-pacing.test.ts`:
  - simulated delivered flow after approval shows no immediate next call;
    auto deliver arrives after ~3 s with the receipt visible before the
    next step; auto confirm arrives ~3 s later and completes the scene,
    checking call order and elapsed gaps (≥2.8 s and <5 s per stage);
  - the visitor-friendly store-rules title appears in English and
    Portuguese and the old backstage title is absent in both.
- Local browser check via Playwright (preview build) of the simulated flow:
  all steps progress automatically, results appear in order, and the new
  title renders in both languages.
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets` errors
  recorded in change 0022; no new errors.
- Prettier check on touched files passed; ESLint on touched files reported
  only the pre-existing `+page.svelte` findings (unused `addresses` and
  missing `each` keys); no new findings.
- No secrets in commits, output or docs.

## Out of scope / not touched

- No production publication, VPS, DNS, Caddy, Hostinger or public-demo
  changes.
- No contract, assistant API, passkey flow or deal-rule change; no new
  languages.
