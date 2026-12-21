# 0013 — Real-assistant test script (DB-007)

Date: December 21, 2026

Completed proposal DB-007: a didactic, executable test script that
proves both scenes work with two real assistants and the owner acting
on the page.

## What landed

- `start-kit/scripts/real-assistant-test.mjs` — runnable end-to-end test
  (`node scripts/real-assistant-test.mjs` with the dev server running).
  It drives the owner page with Playwright Chromium and the two
  assistants through the API with their own connection keys. Keys are
  generated via the page, kept only in the script's memory, never
  printed and never written to disk.
- `docs/real-assistant-test.md` — didactic script: roles, preparation,
  manual walkthrough for Scene A and Scene B, refusal/key checks and
  acceptance criteria.
- `start-kit/vite.config.ts` — Vitest now only includes
  `src/**/*.test.ts`, so Playwright tests under `tests/` are not picked
  up by the unit runner.

## How it was verified (2026-12-21)

Ran `node scripts/real-assistant-test.mjs` against the local dev server
on Stellar testnet — **25 checks passed**:

- Preparation: owner opened Live demo → Real assistants; generated one
  buyer key and one store key on the page; call without key and with
  unknown key refused (401); both assistants confirmed identity/role.
- Scene A (delivery confirmed): role limits refused (store cannot open,
  buyer cannot join, `WRONG_ROLE`); buyer opened with 10 XLM cap; store
  joined with rules; proposal 8 XLM refused (`BELOW_STORE_MINIMUM`),
  11 XLM refused (`ABOVE_SPENDING_CAP`), deadline 2000s refused
  (`DEADLINE_OUT_OF_RULES`); store proposed 10 XLM / 180s; store could
  not accept own proposal; buyer accepted → `awaiting_approval`, 2 XLM
  guarantee, deal hash, no link; page showed conversation + readable
  agreement, zero testnet links before approval; owner approved →
  `locked`, escrow 12.00 XLM, open link immediately on page; store
  recorded receipt via API → `receipt_recorded`, receipt link appeared;
  owner confirmed → `released`, buyer 9990.00 / store 10010.00, all
  three links and receipt on page.
- Scene B (deadline missed): assistants agreed 10 XLM with a 30-second
  demo deadline, no link before approval; owner approved → locked with
  open link; store did not deliver; deadline passed; page auto-claimed
  refund → `refunded`, buyer 10002.00 / store 9998.00, open + refund
  links, no receipt/release link.
- Owner decline: status `declined`, no testnet links, no locks.
- Keys: revoke on page → old key refused immediately (401), buyer key
  still worked; regenerate on page → old key refused, new key worked.
- No browser page errors or console errors during the whole run.

Other suites on the same day after the changes:
- `cargo test --workspace` — 12 contract tests passed.
- `pnpm test:unit -- --run` — 3 files, 11 tests passed.
- `pnpm check` — 0 errors, 0 warnings.
- `pnpm test:integration` — 3 Playwright tests passed (landing page and
  both simulated scenes).
