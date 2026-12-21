# DB-005 — Assistant connection keys

Status: done
Date: 2026-12-21
Depends on: DB-004

## Claims

- 2026-12-21 — Claimed and completed by the implementation agent on owner instruction; see [`docs/changes/0011-assistant-connection-keys.md`](../changes/0011-assistant-connection-keys.md).

## Objective

Give each real assistant its own connection key so the API (DB-004) knows
who is negotiating and can refuse everyone else. Owner direction of
2026-12-21: key generation on the page, safe delivery, revocation.

## Flow

1. On the web page, the owner creates an assistant entry — name and role
   (buyer or store) — and generates its connection key.
2. The key is shown once, with a clear instruction: deliver it to the
   assistant through the secure path the assistant indicates (secure page
   or vault), never through chat.
3. The assistant uses the key on every API call; the API identifies the
   assistant and its role from the key.
4. The owner can revoke a key at any time on the page; a revoked or
   unknown key is refused by the API immediately, with a clear error.
5. Generating a new key for the same assistant replaces the old one, which
   stops working.

## Rules

- Keys are secrets: never committed, never logged in full, never shown
  again after generation.
- A key identifies the assistant; it never authorizes payment. Locking
  funds still requires the owner's explicit approval on the page.
- Role limits apply: a buyer key cannot act as the store, and vice versa.
- Testnet only; demo keys protect a demo, and the page says so plainly.

## Acceptance

- Owner generates a key, the assistant connects with it, and a call without
  a key or with a revoked key is refused.
- Revoking takes effect immediately; regenerating replaces the old key.
- The change is recorded in `docs/changes/`.

## Execution order

Together with DB-004, before DB-006 and the real-assistant test (DB-007).
