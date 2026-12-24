# DB-016 — Dialogue pacing: 3 seconds between assistant lines

Date: December 24, 2026

Implemented DB-016 as approved: in the simulated flow the assistants'
dialogue now appears one line at a time with 3 seconds between lines, and
after the last line there is a 3-second pause before the owner approval /
transaction steps begin. DB-015 stage pacing is unchanged. Nothing was
published to production; VPS, DNS, Caddy, Hostinger and the public demo were
not touched.

## What changed

- **Dialogue pacing** (`start-kit/src/routes/+page.svelte`): after
  `Start negotiation` returns the simulated outcome, `startDialoguePacing`
  reveals one chat line at a time:
  - line 1 appears immediately;
  - each later line appears 3 seconds after the previous one
    (`SIM_DIALOGUE_INTERVAL_MS = 3000`);
  - the chat card renders `messages.slice(0, visibleMessageCount)` so the
    visitor reads along without seeing future lines early;
  - when the dialogue has 0 or 1 lines, the transaction pause still applies.
- **3-second pause before the transaction steps**: the readable agreement
  and its **Approve and lock** / **Decline** controls are hidden until
  3 seconds after the last dialogue line (`approvalReady`); the
  cap-blocked warning appears after the dialogue finishes. Owner approval
  remains explicit — nothing auto-approves or moves funds before the
  visitor clicks approve.
- **DB-015 stage pacing kept as is**: after approval, escrow → deliver →
  confirm / contest / split / inspection release / refund still advance
  every 3 seconds automatically, with the manual step buttons still
  working sooner and cancelling the pending timer.
- **Reset/cleanup**: starting a new negotiation, changing scenario or cap,
  clearing/declining and resetting the demo cancel all dialogue timers and
  reset the visible lines/approval state; the component unmount clears both
  dialogue and stage timers.
- **Tests**: existing approval waits were extended for the new dialogue
  pacing; a new regression test checks line spacing and the pause before
  approval. `README.md` and `README.pt-BR.md` mention the dialogue pacing.

## Verification (2026-12-24)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **9 files, 37 tests passed**.
- `pnpm test:integration` — **22 Playwright tests passed** (21 previous + 1
  new in `tests/simulated-pacing.test.ts`):
  - simulated dialogue with 2 mock lines: line 1 visible immediately, line 2
    hidden until ~3 s later (≥2.7 s), approval heading still hidden right
    after line 2, then appears after another ≥2.7 s pause and <5 s; only
    `negotiate` has been called (no auto approval/transaction);
  - existing DB-015 pacing test still passes (auto deliver and confirm
    spaced ≥2.8 s and <5 s, results visible as they happen);
  - existing title test passes; existing demo-gating and language tests
    were updated only to allow time for the new dialogue/approval pacing
    and still pass.
- Local browser check via Playwright (preview build) of the simulated flow:
  dialogue reveals line by line, pauses before approval, then the DB-015
  staged flow runs and completes.
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets` errors
  recorded in change 0022; no new errors.
- Prettier check on touched files passed; ESLint on touched files reported
  only the pre-existing `+page.svelte` findings (unused `addresses` and
  missing `each` keys); no new findings.
- No secrets in commits, output or docs.

## Out of scope / not touched

- No production publication, VPS, DNS, Caddy, Hostinger or public-demo
  changes.
- No contract, assistant API, passkey flow, deal-rule or language change.
