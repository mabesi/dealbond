# DB-016 — Dialogue pacing: 3 seconds between assistant lines

Status: done (2026-12-24)

## Claims

- 2026-12-24 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-016-dialogue-pacing.md`](../changes/DB-016-dialogue-pacing.md). No production publication; VPS, DNS, Caddy, Hostinger and the public demo were not touched.

## Origin

Owner clarification on December 24, 2026: the 3-second pacing
also applies to the assistants' dialogue and to the start of
the transaction after the dialogue ends, not only to the
simulated stages.

## Scope

1. **Dialogue:** 3 seconds between each assistant line, lines
   appearing one at a time so the visitor reads along.
2. **Transaction start:** after the dialogue ends, a 3-second
   pause before the transaction steps begin.
3. Keep the DB-015 stage pacing as is.

## Tests

1. Full suite green, recording the total.
2. Regression: dialogue lines spaced, pause before transaction.
3. Local browser check of the simulated flow.

## Out of scope

- Do not publish to production or touch VPS, DNS, Caddy or
  Hostinger.

## Delivery

- Code and tests in `mabesi/dealbond`.
- Change record in `docs/changes/DB-016-dialogue-pacing.md`.
