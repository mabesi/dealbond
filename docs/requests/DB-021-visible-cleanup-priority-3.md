# DB-021 — Visible clean-code pass, priority 3

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-021-visible-cleanup-priority-3.md`](../changes/DB-021-visible-cleanup-priority-3.md). Four item commits on `main`, pushed to origin; mechanical changes only, no behavior/text/pixel change, no deploy.

Hard deadline context: no code
change is allowed after the hackathon submission closes (December 29,
2026, 17:00 America/Sao_Paulo). This block removes the remaining
visible smells in DealBond's own code with localized, mechanical
changes. The NearX start-kit template is out of scope and must not be
refactored.

Hard limits:

- No behavior change: no timing, copy string, API shape, status code,
  contract code, demo flow or rendered pixel changes. Text produced
  from interpolated constants must render byte-identical in both
  languages; colors must resolve to the identical value.
- No deploy, no server access, no publishing. Repository work only.
- Items are independent and ordered. Execute one item at a time, run
  the check suite after each, and commit each item separately. If an
  item cannot be done mechanically, skip it, report why, and move to
  the next — never fix forward into new behavior.
- **When finished, commit and push to `main`.** The owner does not push
  manually; a block left only locally is not delivered.

## 1. Brand color token and primary-button class

`#B3141F` is repeated ~64 times across DealBond components and the
primary-button utility string is retyped 7+ times. Define the color
once as a Tailwind 4 `@theme` token (e.g. `--color-brand`) in the
project's stylesheet and replace the literal occurrences in DealBond
components with the token utility. Extract the repeated primary-button
string into one shared class (component class or `@utility`, whichever
the project already uses) and use it at every current site. Rendered
styles must be identical; if any site intentionally varies the color
or button, leave that site untouched and note it in the report. Do
not restyle inherited template components.

## 2. Rule percentages from one source

"20%" (store guarantee) and "70%" (release threshold) are retyped in
dozens of user-facing strings instead of interpolating the existing
`STORE_RULES` values. Make the strings derive from the constants so
the numbers have one source of truth, in both languages, with the
rendered text byte-identical. Where a string is a static i18n entry
that cannot interpolate without changing the i18n mechanism, leave it
and list it in the report — do not change the i18n mechanism in this
block.

## 3. Single test-fixture module

Test fixtures are duplicated across three test files, with the
`CONTRACT` value diverging between them. Extract one shared fixture
module under the test tree and import it in all three. Where values
diverge, the divergence may be load-bearing: keep each file's current
value as a named export (documented in one line) rather than silently
unifying, unless the tests prove the value irrelevant. No test
assertion may change; only fixture definitions move.

## 4. Named boundary types instead of repeated casts

`role: string` is cast at ~6 sites despite a role union type existing
unused, and `contractDealId!` appears ~9 times. Type the boundary
once: use the existing role union at the API boundary (validate or
narrow in one place, with the same acceptance/rejection behavior as
today), and replace the non-null assertions with one named narrowing
helper or a type that carries the guarantee. If narrowing would
change any acceptance behavior or error response, skip that site and
report it. The goal is zero repeated casts in DealBond server code,
achieved without behavior change — not new validation.

## Acceptance

- `grep -rn "#B3141F" src/lib/components src/routes` returns only the
  token definition (case-insensitive); primary-button string defined
  once.
- Guarantee/release percentages in DealBond strings derive from
  `STORE_RULES`; rendered copy byte-identical in English and
  Portuguese; any static i18n leftovers listed in the report.
- Fixtures defined once; three test files import them; no assertion
  changed.
- No repeated `as` cast for role and no `contractDealId!` remains in
  DealBond server code, or each remainder is listed with the reason.
- `pnpm check` 0 errors, unit tests and Playwright suite green after
  each item.
- Report back item by item: done or skipped with reason, commit hash
  per item, and confirmation that `main` was pushed. Do not deploy;
  the owner publishes the demo and submits.
