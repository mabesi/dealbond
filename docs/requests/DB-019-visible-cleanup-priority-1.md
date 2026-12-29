# DB-019 — Visible clean-code pass, priority 1

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-019-visible-cleanup-priority-1.md`](../changes/DB-019-visible-cleanup-priority-1.md). No behavior change, no test edit beyond renamed import paths, no deploy; VPS, DNS, Caddy, Hostinger and the public demo were not touched.

Hard deadline context: no code change is
allowed after the hackathon submission closes (December 29, 2026, 17:00
America/Sao_Paulo), so this block is deliberately limited to the most
visible, lowest-impact items from the clean-code audit. Everything here
is DealBond's own code; the NearX start-kit template is out of scope and
must not be refactored.

Hard limits:

- No behavior change: no timing, copy string, API shape, status code,
  contract code, or demo flow changes. Renames and comments only, plus
  the package name.
- No deploy, no server access, no publishing. Repository work only; the
  owner reviews, publishes the demo, and submits.
- If any item requires more than a mechanical rename/comment, skip it
  and report it instead of improvising.
- Run the full check suite at the end; a red suite means revert the
  offending item, not fix forward into new behavior.

## 1. Package name

`start-kit/package.json` still declares
`"name": "stellar-template-sveltekit-passkeys"`, the upstream template's
name. Rename it to `"dealbond"`. Check `pnpm-workspace.yaml`,
`pnpm-lock.yaml` and any script that references the package by name, and
regenerate the lockfile only if the tooling requires it for the rename;
no dependency version may change in the process. If the lockfile diff
shows anything beyond the name, stop and report.

## 2. Server module names that say what they do

Rename DealBond's own server modules, updating every import:

- `src/lib/server/dealbond/real.ts` → `real-negotiations.ts`
- `src/lib/server/dealbond/service.ts` → `demo-negotiations.ts`

Keep the exported names unchanged; this is a file rename, not an API
change. Update module header comments that name the old files, and any
documentation in the repository that points at the old paths
(`docs/` included; historical change records under `docs/changes/` keep
their original text — they are history, not current documentation).

## 3. Passkey naming boundary

The production flow imports `PasskeyTestError`,
`describePasskeyTestError` and `PasskeyTestAction` (from the kit's test
page lineage) in `src/lib/components/PasskeyDealFlow.svelte`, and
`src/lib/dealbond/passkey.ts` re-exports `PASSKEY_TEST_*` constants as
`PASSKEY_DEAL_*`. Clean our side of the boundary only:

- In `src/lib/dealbond/passkey.ts`, expose the production names
  (`PasskeyError`, `describePasskeyError`, `PasskeyAction`, and the
  existing `PASSKEY_DEAL_*` constants) as the single public surface,
  aliasing the inherited names internally in that one file.
- `PasskeyDealFlow.svelte` and any other DealBond file import only the
  production names; no `Test` identifier remains in our components.
- Do not edit the inherited modules under `src/lib/stellar/` or the
  test page; the alias lives in our file.
- While there: `PASSKEY_DEAL_AMOUNT_STROOPS` currently duplicates the
  XLM amount as a separate literal. Derive it from
  `PASSKEY_DEAL_AMOUNT_XLM` so the two cannot diverge; the resulting
  value must be identical.

## 4. Component headers

Add a 2–4 line `<!-- @component ... -->` header to each DealBond
component, stating what it owns, in English, present tense:

- `src/routes/+page.svelte` — landing, mode tabs, simulated flow.
- `src/lib/components/real/RealDealPanel.svelte` — real-assistant flow.
- `src/lib/components/PasskeyDealFlow.svelte` — passkey approval flow.
- `src/lib/components/real/AssistantKeys.svelte` — assistant key
  management.

Headers describe responsibility and boundary only; no internal block
references, no build diary. If a component already gained a header in
DB-017, keep it and only align the wording with this standard.

## Acceptance

- `grep -rn "stellar-template-sveltekit-passkeys" start-kit/package.json`
  returns nothing; lockfile diff limited to the name, if any.
- `grep -rn "PasskeyTest" src/lib/components src/lib/dealbond` returns
  nothing (the alias inside `passkey.ts` may reference the inherited
  names once, with a one-line comment saying why).
- No import points at `server/dealbond/real` or
  `server/dealbond/service` anymore.
- `pnpm check`, `pnpm lint`, unit tests and the Playwright suite pass
  unchanged; no test file edited except import paths if a test imports
  a renamed module.
- Diff review: renames, comments and the package name only; zero
  user-facing string changed.
- Report back item by item: done, skipped with reason, commit hash.
  Do not deploy; the owner publishes and submits.
