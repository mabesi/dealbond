# 0006 — Start Kit installed and its tests green

Date: December 21, 2026

Completed step: DB-001 build order, step 1 — cloned the NearX Start Kit
into the repository, installed the toolchain and dependencies, and ran
the kit's tests until they passed.

- `start-kit/` — Nearx-Labs/start-kit at commit `7d6b2b1`, vendored
  without its nested `.git` so a clean clone of `dealbond` is
  self-contained. Upstream files are unchanged except
  `caatinga.config.ts`, which received the `dependsOn: []` and
  `deployArgs: {}` fields required by the installed `@caatinga/core`
  type check and was formatted with Prettier, so `pnpm check` passes.
- Toolchain installed on the workstation: Rust 1.100.1 via rustup with
  the `wasm32v1-none` target, Stellar CLI 30.1.0, pnpm 12.28.0 and the
  Playwright Chromium headless shell. Node 26.14.0 was already present.
- Local environment: `start-kit/.env` copied from `.env.example` for the
  tests (gitignored). No relayer key is present; the placeholder value
  is harmless and no network call needs it for these tests.

## How it was verified (all run on 2026-12-21)

- `cargo test --workspace` in `start-kit/` — 1 passed
  (`test::version_works`).
- `pnpm test:unit` — 2 test files, 4 tests passed.
- `pnpm test:integration` — 1 Playwright test passed against the built
  app served by `vite preview`.
- `pnpm check` — 0 errors, 0 warnings.
- `npx ctg doctor` — status ready; it only notes that `~/.cargo/bin` is
  not on the PATH of non-login shells.

## Known leftovers

- `pnpm lint` still reports Prettier formatting differences in upstream
  files (`.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `caatinga.artifacts.json`);
  they were left as upstream. `caatinga.config.ts` is formatted.
- No contract deployment was attempted in this step.

Next step: DB-001 build order, step 2 (December 22, 2026) — minimum
contract with the two locks and the deal screen wired.
