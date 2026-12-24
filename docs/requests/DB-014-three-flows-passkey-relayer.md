# DB-014 — Three optional flows: simulated, assistants, passkey

Status: done (2026-12-24)

## Claims

- 2026-12-24 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-014-three-flows-passkey-relayer.md`](../changes/DB-014-three-flows-passkey-relayer.md). No production publication; VPS, DNS, Caddy, Hostinger and the public demo were not touched, and no relayer key was placed in the repository.

## Origin

Owner decision on December 24, 2026, after the passkey test
passed end to end: account created, login back with passkey
only, approval signed and not submitted.

## Scope

1. **Three optional flows** in the demo, visitor chooses:
   simulated flow, normal assistants flow, and passkey flow.
2. **Passkey flow wired:** owner approves the deal summary with
   the device passkey, exactly as proven on `/passkey-test`,
   and the signed transaction is submitted to testnet through
   the OpenZeppelin relayer.
3. **Relayer route protected:** `/api/send` accepts only the
   demo's own signed payloads, with rate limits and exact
   errors. The relayer key stays in the server environment,
   never in the repository or the browser.
4. **Honest states:** when the relayer is not configured, the
   passkey flow says so on screen and stops at the signature,
   never pretending the deal opened.
5. **Exact errors** in every flow, plain words, no raw JSON.

## Tests

1. Full suite green, recording the total.
2. Regression: three flows selectable, passkey approval binds
   the summary shown, protected send route rejects foreign
   payloads, unconfigured relayer state is explicit.
3. Local browser check of the three flows.

## Out of scope

- Do not publish to production or touch VPS, DNS, Caddy or
  Hostinger. Putting the relayer key on the server is the
  owner's step, after this block.

## Delivery

- Code and tests in `mabesi/dealbond`.
- Change record in
  `docs/changes/DB-014-three-flows-passkey-relayer.md`.
