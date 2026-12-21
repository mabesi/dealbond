# 0011 — Assistant connection keys (DB-005)

Date: December 21, 2026

Completed proposal DB-005: each real assistant gets its own connection
key, generated on the page, shown once, revocable and replaceable.

## What landed

- `start-kit/src/lib/server/dealbond/assistants.ts` — in-memory
  assistant registry: create assistant with role buyer/store and a
  random `dbk_` key, lookup by SHA-256 hash of the key, regenerate key
  (replaces old one), revoke (removes hash mapping, active false),
  authenticate `Authorization: Bearer <key>`.
- `start-kit/src/routes/api/owner/assistants/` — `GET`/`POST` list and
  create (returns the raw key once), `[id]/regenerate`, `[id]/revoke`.
- `start-kit/src/lib/components/real/AssistantKeys.svelte` — page panel
  to create an assistant (name + role), generate a key shown once with
  copy button and secure-delivery warning, list assistants with active
  / revoked state, regenerate key and revoke.
- Raw keys are never stored, never logged and never returned again after
  generation; only hashes stay in server memory. A key identifies the
  assistant and role; it never authorizes payment.

## How it was verified (2026-12-21)

- Ran the real-assistant browser/API script: owner generated one buyer
  key and one store key on the page (both shown once); `/api/assistant/me`
  with each key returned the matching name and role.
- Without a key → `401 MISSING_KEY`; with an unknown key → `401
  INVALID_KEY`.
- Revoked the store key on the page → `/api/assistant/me` with that key
  returned `401` immediately; the buyer key kept working.
- Generated a new store key on the page → old store key still `401`, new
  store key returned `200` with role `store`.
- Role limits checked: store key opening a negotiation → `403
  WRONG_ROLE`; buyer key joining as store → `403 WRONG_ROLE`.
- No key appeared in server logs, console output, docs or commits.
