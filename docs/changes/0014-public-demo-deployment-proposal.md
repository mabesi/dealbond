# 0014 — Public demo deployment proposal DB-008

Date: 2026-12-21

Recorded proposal DB-008, following the owner's decision of 2026-12-21
to publish the DealBond demo on the VPS at `dealbond.mabesi.com.br` so
judges and testers with real assistants can run the full flow without
the owner's local machine.

- `docs/requests/DB-008-public-demo-deployment.md` — DNS A + AAAA for
  the subdomain, application on the VPS with the tabbed page, public API
  with mandatory connection key, key generation on the page, server
  environment without secrets in commits, relayer testnet key placed by
  the owner directly in the server environment, testnet only, basic
  abuse limits for the public demo and an outside check on IPv4 and
  IPv6 before inviting testers.

This record is the proposal, not the deploy. Production only with the
owner's registered approval: execution waits for the coding agent and
for the owner's final approval of the deploy itself. Closed decisions
kept throughout: store guarantee of 20% in the same contract; delivery
proof as signed receipt plus "received"; owner approves before locking;
spending cap per negotiation; project fully in English with
`README.pt-BR.md` as the single exception; testnet only.
