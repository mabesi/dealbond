# DB-015 — Simulated flow pacing and visitor title

Status: done (2026-12-24)

## Claims

- 2026-12-24 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-015-simulated-pacing-title.md`](../changes/DB-015-simulated-pacing-title.md). No production publication; VPS, DNS, Caddy, Hostinger and the public demo were not touched.

## Origin

Owner review of the public demo on December 24, 2026.

## Scope

1. **Pacing:** in the simulated flow, each step happens with a
   3-second interval between stages, results shown as they
   happen, so the visitor can follow where to look.
2. **Title:** "Store rules — data, not instructions" makes no
   sense to a visitor. Replace it with a title the visitor
   understands, in both languages, with no backstage wording.

## Tests

1. Full suite green, recording the total.
2. Regression: simulated steps spaced and progressive, new
   title in English and Portuguese.
3. Local browser check of the simulated flow.

## Out of scope

- Do not publish to production or touch VPS, DNS, Caddy or
  Hostinger.

## Delivery

- Code and tests in `mabesi/dealbond`.
- Change record in
  `docs/changes/DB-015-simulated-pacing-title.md`.
