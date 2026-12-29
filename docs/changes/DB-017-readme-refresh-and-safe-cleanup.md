# DB-017 — README refresh and safe clean-code pass

Date: December 28, 2026

Implemented DB-017 as specified: documentation truth updates plus
mechanical, behavior-preserving cleanup in the DealBond code. No
behavior, timing value, copy string (outside the requested README
sentences), API shape, status code, contract code or demo flow changed.
Nothing was deployed or published; VPS, DNS, Caddy, Hostinger and the
public demo were not touched.

## What changed

- **README truth** (`README.md` and `README.pt-BR.md`): mirrored the four
  requested replacements about DB-014 being published on December 24,
  2026 with the OpenZeppelin relayer key, all three flows live on the
  public demo, the submission deadline wording (no claim of submission),
  and the launch-time wording for "without a relayer key". Added the
  two-sentence demo-only note about owner API authentication and
  in-memory negotiation state in the current-status area.
- **Template residue** (`start-kit/`): deleted
  `src/index.test.ts` and removed the unused `greeting` return from
  `src/routes/+page.ts`, keeping only a minimal empty `load`.
- **Named constants** (values unchanged):
  - `+page.svelte`: `SIM_TICK_MS = 500` and `CLAIM_MARGIN_SECONDS = 2`
    (with a comment about browser/ledger clock skew).
  - `RealDealPanel.svelte`: `REAL_POLL_MS = 1200`.
  - `PasskeyDealFlow.svelte`: `FRIENDBOT_ATTEMPTS = 20`,
    `FRIENDBOT_INTERVAL_MS = 1500`, `CONFIRMATION_ATTEMPTS = 30`,
    `CONFIRMATION_INTERVAL_MS = 1500`; the 45-second error message is
    derived from the confirmation constants and keeps the same text.
  - `stellar.ts`: `CONTRACT_ERROR` with `DEADLINE_NOT_PASSED: 6` and
    `INSPECTION_WINDOW_OPEN: 11` from the contract's error names; used in
    the wait-and-retry loops in `real.ts` and `service.ts` with one-line
    comments explaining each retry.
  - `api.ts`: `OPEN_NEGOTIATIONS_RETRY_AFTER_SECONDS = 120` used for both
    the header and the JSON field.
- **Busy literal unions**: typed `busy` in `+page.svelte`
  (`DemoBusy`), `RealDealPanel.svelte` (`OwnerAction`) and
  `AssistantKeys.svelte` (`'create' | (string & {}) | null`, with a
  one-line comment about the two domains), following the
  `PasskeyDealFlow.svelte` model.
- **Keys on unkeyed each blocks**: keyed the four lists in
  `+page.svelte` (messages by `from:text`, approval lines by the line,
  transaction labels by `item.key`) and the link list in
  `RealDealPanel.svelte` by `item.key`. All had stable identities; none
  was skipped.
- **Contract id cache** (`config.ts`): `getContractId()` caches the
  parsed artifact value after the first successful read; failed reads
  are not cached and the env override behavior is unchanged.
- **Module headers and comments**: added module headers to `api.ts`,
  `real.ts` and `service.ts`; added `@component` headers to
  `+page.svelte`, `RealDealPanel.svelte`, `PasskeyDealFlow.svelte` and
  `AssistantKeys.svelte`; added short JSDoc including `@throws` where
  typed errors are thrown; removed dated task references from comments
  in our files. Also removed a few unused variables/imports in touched
  components and imported `SvelteSet` for the existing tried-set
  bookkeeping, preserving behavior.
- **Check baseline**: added the missing `.js` extension to the
  `#lib/server/brand-assets.js` imports in the eight brand asset routes
  so `pnpm check` resolves them under the current TypeScript version.

## Verification (2026-12-28)

- `pnpm check` — **0 errors, 0 warnings**.
- `pnpm test:unit -- --run` — **8 files, 36 tests passed** (the deleted
  template sum test accounts for the reduction from 37).
- `pnpm test:integration` — **22 Playwright tests passed**, tests
  unchanged. One keyboard test was flaky on the first full run, passed
  in isolation, and the full suite passed on re-run.
- `pnpm lint` — Prettier and ESLint pass on the touched files. The
  whole-repo command still reports pre-existing findings in untouched
  files: Prettier formatting in `.mcp.json`, `AGENTS.md`,
  `caatinga.artifacts.json`, `CLAUDE.md`,
  `scripts/real-assistant-test.mjs`, `src/app.html`, `src/env.ts`,
  `src/lib/dealbond/rules.ts`, `src/lib/server/brand-assets.ts`,
  `src/lib/server/dealbond/errors.ts`,
  `src/lib/server/dealbond/negotiation.test.ts`,
  `src/lib/server/dealbond/negotiation.ts` and three owner API routes;
  ESLint `no-useless-assignment` in `scripts/real-assistant-test.mjs`
  and `tests/demo-gating.test.ts`. Those were left untouched to respect
  the block's limits on test edits, tool configs, Caatinga artifacts and
  unrelated refactors.
- `cargo test --workspace` — not run because `cargo` is not installed in
  this environment; no contract files changed.

## Out of scope / not touched

- No deploy, VPS, DNS, Caddy, Hostinger or public demo changes.
- No contract, approval flow, route error status codes, relayer
  fallback, i18n dictionary or component structure change.
