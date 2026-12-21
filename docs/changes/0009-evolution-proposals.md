# 0009 — Evolution proposals DB-002 to DB-007

Date: 2026-12-21

Recorded the evolution proposals DB-002 to DB-007. DB-002 and DB-003
were already executed in change 0008 (commit b388ca8) before this
record, so they are published marked as executed; DB-004 to DB-007
remain proposed for execution. The batch covers the prototype evolution
up to the Full Orbit submission on 2026-12-29 at 17:00 (Brasília), following the owner's
decisions of 2026-12-21: real assistants in the submission, with a
communication API, connection keys and a live deal page, keeping the
simulation as the demonstration scene.

- `docs/requests/DB-002-deadline-scene-and-testnet-links.md` — deadline
  scene requires approval and lock before refund; testnet links from
  escrow opening in every flow. Executed in change 0008.
- `docs/requests/DB-003-tabs-explanation-and-demo.md` — page in tabs,
  visual didactic explanation with simple diagrams, more images and less
  text, demo in its own tab. Executed in change 0008.
- `docs/requests/DB-004-assistant-communication-api.md` — API to open a
  negotiation, exchange proposals, close the deal and read state; store
  rules and spending cap as data, never instruction.
- `docs/requests/DB-005-assistant-connection-keys.md` — key generation on
  the page, secure delivery, revocation, API refusal without a valid key.
- `docs/requests/DB-006-live-deal-page.md` — page reflecting the real
  deal and flow live, simulation kept as demonstration scene.
- `docs/requests/DB-007-real-assistant-test-script.md` — who plays store
  and buyer, didactic step by step for both scenes, acceptance criteria
  and cut order.

Closed decisions kept throughout: store guarantee of 20% in the same
contract; delivery proof as signed receipt plus "received"; project fully
in English with `README.pt-BR.md` as the single exception; testnet only;
owner approves before locking; spending cap per negotiation.
