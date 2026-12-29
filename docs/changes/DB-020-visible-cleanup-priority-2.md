# DB-020 — Visible clean-code pass, priority 2

Date: December 28, 2026

Implemented DB-020 as specified, one item per commit: pure extractions only,
no behavior, timing, copy string, API shape, status code, contract code,
demo flow, retry count or delay changes. Nothing was deployed or published.

## Item results

1. **Shared formatting helpers — done.** Added `src/lib/dealbond/format.ts`
   with a module header and extracted `shortAddress`, `formatClock`,
   `formatDeadline`, `displayItem`, `displayReason` (and the `itemLabel`
   dependency they use) from `+page.svelte`, `RealDealPanel.svelte` and
   `translate.ts`. All copies import the shared module; outputs unchanged.
2. **Single transaction-label map — done.** Added the shared
   `TRANSACTION_LABELS` map and `transactionLabelItems()` in `format.ts`,
   keyed by the full transaction-kind union; both `+page.svelte` and
   `RealDealPanel.svelte` import it. All English and Portuguese labels are
   byte-identical and defined once.
3. **Shared server helpers and retry loop — done.** Added
   `src/lib/server/dealbond/contract-helpers.ts` with named constants
   (`CONTRACT_READ_ATTEMPTS = 8`, `CONTRACT_READ_DELAY_MS = 2000`,
   `CONTRACT_READ_RETRY_CODES`) and the duplicated `sha256Hex`, `bytes32`,
   `u64`, `i128`, `scBytes`, `addressScVal` helpers plus
   `retryContractRead`. Both negotiation services import them; all four
   call sites use the helper with unchanged arguments, loops, delay and
   error handling.
4. **Simulated actions as a table — done.** Replaced the seven repeated
   action bodies in `+page.svelte` with `SIM_ACTIONS` descriptors and one
   `actSim` skeleton; the existing named functions remain as thin wrappers.
   Guards, busy states, request bodies, fallback messages, ordering and
   `markSimulatedStageDone()` timing are unchanged.

## Verification (2026-12-28)

After each item, the full check suite was run:

- `pnpm check` — **0 errors, 0 warnings** after every item.
- `pnpm test:unit -- --run` — **8 files, 36 tests passed** after every item.
- `pnpm test:integration` — **22 Playwright tests passed** after every item.
- No test files were edited.
- `pnpm lint` — touched files pass Prettier and ESLint; the whole-repo
  command still reports the pre-existing untouched-file findings noted in
  DB-017/DB-019 (14 Prettier files, 2 ESLint `no-useless-assignment`
  findings and the intermittent `brand-assets.ts` parser stack overflow),
  left untouched to respect the extraction-only limit.

## Out of scope / not touched

- No deploy, VPS, DNS, Caddy, Hostinger or public demo changes.
- No contract, route status code, relayer fallback, i18n dictionary or
  inherited NearX template file changes.
