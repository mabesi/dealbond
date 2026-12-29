# DB-019 — Visible clean-code pass, priority 1

Date: December 28, 2026

Implemented DB-019 as specified: mechanical renames and comments only,
plus the package name, with no behavior, timing, copy string, API shape,
status code, contract code or demo flow change. Nothing was deployed or
published; VPS, DNS, Caddy, Hostinger and the public demo were not touched.

## What changed

- **Package name**: `start-kit/package.json` now declares `"name": "dealbond"`.
  No workspace file or script referenced the old package name, and the
  lockfile required no change (it contains no package name entry); no
  dependency version changed.
- **Server module names**:
  - `src/lib/server/dealbond/real.ts` → `real-negotiations.ts`
  - `src/lib/server/dealbond/service.ts` → `demo-negotiations.ts`
  - All imports updated (assistant, owner and demo API routes,
    `maintenance.ts`, and the import path in `real-conversation.test.ts`).
  - Exported names unchanged; module headers already described the
    modules without old file names. Current request documentation that
    pointed at the old paths was updated; historical records under
    `docs/changes/` were left untouched.
- **Passkey naming boundary**:
  - `src/lib/dealbond/passkey.ts` now exposes the production names
    `PasskeyError`, `describePasskeyError`, `PasskeyAction` and the
    existing `PASSKEY_DEAL_*` constants, aliasing the inherited kit names
    inside that single file with a one-line boundary comment.
  - `PasskeyDealFlow.svelte` and `passkeyFlow.ts` import only the
    production names; inherited modules under `src/lib/stellar/` and the
    test page were not edited.
  - `PASSKEY_DEAL_AMOUNT_STROOPS` is derived from
    `PASSKEY_DEAL_AMOUNT_XLM` (`BigInt(PASSKEY_DEAL_AMOUNT_XLM) * 10_000_000n`),
    keeping the identical `100_000_000n` value.
- **Component headers**: aligned the existing 2–4 line `<!-- @component ... -->`
  headers on `+page.svelte`, `RealDealPanel.svelte`, `PasskeyDealFlow.svelte`
  and `AssistantKeys.svelte` to state responsibility and boundary only.

## Verification (2026-12-28)

- `grep -rn "stellar-template-sveltekit-passkeys" start-kit/package.json` —
  no matches; `pnpm-lock.yaml` unchanged.
- Case-sensitive `grep -rn "PasskeyTest" src/lib/components src/lib/dealbond` —
  no matches outside the single alias block in `passkey.ts`.
- No import points at `server/dealbond/real` or `server/dealbond/service`.
- `pnpm check` — **0 errors, 0 warnings**.
- `pnpm test:unit -- --run` — **8 files, 36 tests passed**.
- `pnpm test:integration` — **22 Playwright tests passed**, tests unchanged
  except the renamed import path in `real-conversation.test.ts`. The same
  pre-existing keyboard-selector test was flaky on the first run and passed
  on the full re-run.
- `pnpm lint` — changed/touched files pass Prettier and ESLint. The whole
  repository command still reports pre-existing findings in untouched files:
  14 Prettier formatting files and 2 ESLint `no-useless-assignment` findings
  in `scripts/real-assistant-test.mjs` and `tests/demo-gating.test.ts`.
  Those were left untouched to respect the block's rename/comment-only
  limit and the rule against editing tests.

## Out of scope / not touched

- No deploy, VPS, DNS, Caddy, Hostinger or public demo changes.
- No contract, approval flow, route status code, relayer fallback, i18n
  dictionary, package dependency or inherited template file change.
