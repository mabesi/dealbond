# DB-013 — Passkey test page fixes from owner test

Status: done (2026-12-24)

## Claims

- 2026-12-24 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/0027-passkey-test-fixes.md`](../changes/0027-passkey-test-fixes.md). No production publication; VPS, DNS, Caddy and Hostinger were not touched.

## Origin

Owner test on December 24, 2026. Account creation and login
back with passkey only passed in Chrome. Firefox offers only a
physical security key, no QR or device passkey. Signing failed
before the prompt.

## Scope

1. **Readable page:** the passkey test page must define its own
   text and background colors. Today it inherits a dark theme
   with dark text.
2. **Signing simulation:** fix the `open_deal` simulation that
   fails before the passkey prompt, so signing reaches the
   prompt and the signed entry stays unsubmitted.
3. **Exact errors:** every failure on the page says exactly what
   happened in plain words. No raw simulation JSON, no merged
   possible causes. Cancellation reads as cancellation.
4. **Browser note:** the page tells the owner Chrome is the
   supported path for the device passkey and QR; Firefox asks
   for a physical security key.

## Tests

1. Full suite green, recording the total.
2. Regression: page colors defined, simulation passes with the
   disposable account, cancellation and failure messages exact.
3. Local browser check of `/passkey-test` rendering.

## Out of scope

- Do not publish to production or touch VPS, DNS, Caddy or
  Hostinger. The public demo stays untouched.

## Delivery

- Code and tests in `mabesi/dealbond`.
- Change record in `docs/changes/DB-013-passkey-test-fixes.md`.
