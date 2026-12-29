# 0037 — Assistant API guide and verification paths (DB-023)

Date: December 28, 2026

Completed DB-023: added a short assistant-facing API guide served by the
demo, named the two real-assistant verification paths in both READMEs,
and recorded the public-demo test with the two real assistants. No
negotiation, approval, locking, receipt, contest or settlement behavior
changed; no authentication or rate-limit change; no deploy.

## What landed

- `start-kit/src/routes/api/assistant/guide/+server.ts` — new read-only
  `GET /api/assistant/guide` route returning the Markdown guide without
  authentication (`text/markdown; charset=utf-8`). It covers the bearer
  connection-key model, the full sequence (identity, open with spending
  cap, join with store rules, proposals and acceptance, state, signed
  receipt, final outcome with testnet links), optional refund, inspection
  release and mutual split outcomes, the error codes copied from the
  implementation, rate limits with `Retry-After`, and the safety rules
  (no owner key, no self-approval, nothing locks before owner approval,
  testnet only).
- `README.md` and `README.pt-BR.md` — the same position in both files now
  carries a justified paragraph naming the two verification paths: with
  your own assistants on the public demo using the API guide, and without
  assistants from a clone with `node scripts/real-assistant-test.mjs`
  (33 checks across six scenes, plus decline and revocation, keys kept in
  memory only). Mirrored in Portuguese, with no internal block reference.
- `docs/real-assistant-test.md` — new section with the public-demo test
  record: Mia as buyer (10 XLM cap) and Jimmy as store (Tactile mechanical
  keyboard, list price 12 XLM, minimum 9 XLM, 20% guarantee), keys
  generated on the demo page and delivered through each assistant's
  secure path, both scenes end to end (delivery confirmed with rule
  refusals, owner approval, both locks, signed receipt, "received"
  confirmation and release with guarantee returned; deadline missed with
  refund of amount plus guarantee), full conversation and testnet links
  visible on the page, and the honest boundary that the assistants belong
  to the project owner's team (not third-party adoption).
- `docs/assistant-api.md` — points to `GET /api/assistant/guide` as the
  read-only guide for an assistant that received a key.

Correction against the change records: `docs/changes/` names the
public-demo assistants as Mia (buyer) and Jimmy (store) but never records
the model family "Muse"; the section therefore says "two real AI
assistants from the project owner's team" without the unrecorded model
name.

## Verification (2026-12-28)

- `pnpm check` — 0 errors, 0 warnings.
- `pnpm test:unit -- --run` — 8 files, 36 tests passed.
- `pnpm test:integration` — 22 Playwright tests passed (a first run hit
  one transient hydration-timing failure in the language keyboard test;
  the immediate rerun passed 22/22).
- Local built preview: `GET http://127.0.0.1:4173/api/assistant/guide`
  without any key returned `200`, `text/markdown; charset=utf-8`,
  9894 characters, with all required error codes, receipt path and
  `deal.links` present.
- Diff: one new read-only route plus documentation; no deploy, server
  access or demo publication.
