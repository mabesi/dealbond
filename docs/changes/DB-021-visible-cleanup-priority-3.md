# DB-021 — Visible clean-code pass, priority 3

Date: December 28, 2026

Implemented DB-021 as specified, one item per commit: localized mechanical
changes only, with no behavior, timing, copy string, rendered pixel, API
shape, status code, contract code or demo flow changes. No deploy or
publication; the owner publishes the demo and submits.

## Item results

1. **Brand color token and primary-button class — done.** Defined
   `@theme { --color-brand: #B3141F; }` and a single `@utility
   primary-button` in `src/app.css`; replaced all `#B3141F` literals in
   DealBond components/routes with the token utility (`bg-brand`,
   `text-brand`, `border-brand`, `ring-brand`, `decoration-brand`) and
   applied the shared primary-button class at the repeated sites. The
   header CTA at `+page.svelte` intentionally has no `disabled:opacity-60`
   variant, so it kept its button variant with only the brand token applied.
   Rendered CSS resolves `--color-brand` to `#B3141F`; no template
   component was restyled.
2. **Rule percentages from one source — done.** All DealBond user-facing
   `20%` and `70%`/`70/30` strings now derive from
   `STORE_RULES.guaranteePercent` and
   `STORE_RULES.contestDemoBuyerShareBps / 100` in both languages,
   including the server validation/error message, the passkey page and the
   simulated/real UI. Rendered copy is byte-identical. Static leftovers:
   `src/app.html` meta description (`20%` in static HTML, no interpolation
   mechanism) and the unit-test description `computes the 20% guarantee`
   (not user-facing, tests untouched).
3. **Single test-fixture module — done.** Added `tests/fixtures.ts` with
   `HASH`, `STORE`, `BUYER`, `CURRENT_CONTRACT` and `LEGACY_CONTRACT`;
   imported it in `demo-gating.test.ts`, `language.test.ts` and
   `simulated-pacing.test.ts`. The divergent old contract id remains a
   named export (`LEGACY_CONTRACT`) with a one-line note; no assertion
   changed.
4. **Named boundary types — done.** Added named assistant identity types
   using the existing `AssistantRole` union across all `real-negotiations`
   boundaries, removed every role cast, and replaced all nine
   `contractDealId!` assertions with one `requireContractDealId` helper.
   Acceptance/rejection behavior unchanged; the test fixture in
   `real-conversation.test.ts` only gained a type annotation.

## Verification (2026-12-28)

After each item:

- `pnpm check` — **0 errors, 0 warnings**.
- `pnpm test:unit -- --run` — **8 files, 36 tests passed**.
- `pnpm test:integration` — **22 Playwright tests passed**.
- Only fixture values/import and type annotations moved in tests; no
  assertion changed.
- Touched files pass Prettier and ESLint; whole-repo `pnpm lint` retains the
  pre-existing untouched-file findings from DB-017/DB-019/DB-020.

## Out of scope / not touched

- No deploy, VPS, DNS, Caddy, Hostinger or public demo changes.
- No contract, route status code, relayer fallback, i18n mechanism or
  NearX template component refactor.
