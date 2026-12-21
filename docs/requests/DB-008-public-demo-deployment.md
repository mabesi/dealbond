# DB-008 — Public demo deployment on the VPS

Status: executed — public demo live on 2026-12-21
Date: 2026-12-21
Depends on: DB-004, DB-005, DB-006, DB-007
Submission deadline: 2026-12-29 17:00 (Brasília)
Public address: https://dealbond.mabesi.com.br

## Claims

- 2026-12-21 — Code preparation for DB-008 completed by the implementation agent: abuse limits, scheduled cleanup, adapter-node build, runtime environment adjustments, tests, deploy-bundle script and publication guide. See [`docs/changes/0015-public-demo-preparation.md`](../changes/0015-public-demo-preparation.md). Publication on the VPS (Hostinger, DNS, Caddy, server service, environment and outside check) is done by the owners; no deployment was performed by the agent.

- 2026-12-21 — DB-008 executed: the public demo is live at
  https://dealbond.mabesi.com.br on the VPS, running in a container with
  known resource limits and without a relayer key (the disposable demo
  wallets submit directly to Stellar testnet). A real-assistant test on
  the public demo — Jimmy as the store's assistant, Mia as the buyer's
  assistant — completed both scenes end to end on 2026-12-21: delivery
  confirmed, releasing both locks, and deadline missed, refunding the
  amount plus the store's 20% guarantee. See
  [`docs/changes/0021-public-demo-deployed-and-readme.md`](../changes/0021-public-demo-deployed-and-readme.md).

## Objective

Owner decision of 2026-12-21: the DealBond demo is published on the VPS
at `dealbond.mabesi.com.br`, so judges and testers with real assistants
can open the page, generate a connection key and run the full flow
without the owner's local machine. This proposal is the record of that
decision. Production changes only with the owner's registered approval:
execution waits for the coding agent and for the owner's final approval
of the deploy itself. Nothing in this proposal authorizes going live
before that approval.

## Flow

1. **DNS**: create the `dealbond` subdomain of `mabesi.com.br` with both
   an A record (IPv4) and an AAAA record (IPv6) pointing at the VPS, the
   same way every new subdomain is born in this setup. Both records are
   required: some assistant environments only reach hosts with IPv6.
2. **Application on the VPS**: run the current application (the tabbed
   page with the visual explanation and the live demo, the assistant API
   from DB-004, connection keys from DB-005 and the live deal page from
   DB-006) behind HTTPS at the subdomain, as its own service, separate
   from every other project on the server. Restart policy and logs follow
   the server standard; a failed process must not take other projects
   down with it.
3. **Public API with mandatory key**: the assistant API is reachable from
   the public address, and every call requires a valid connection key.
   A call without a key, with a revoked key or with a key for the wrong
   role is refused with a clear error. Key generation stays on the page,
   shown once, delivered by the owner through the secure path each
   assistant indicates, never through chat.
4. **Environment on the server**: configuration lives in the server
   environment only. No secret is committed, none travels through chat
   and none is stored in a vault for server use. The relayer testnet key
   is placed by the owner directly in the server environment; the demo
   keeps working without the relayer as the fallback. The repository
   carries only placeholders (`.env.example`).
5. **Testnet only**: the public demo talks to the Stellar testnet and to
   the already deployed testnet contract. No mainnet, no real funds, no
   real keys, disposable demo wallets, no personal data on-chain — only
   hash and amount. The page says plainly that it is a testnet demo.
6. **Basic abuse limits for a public demo**: rate limits per IP and per
   connection key on negotiation opening, proposals and key generation;
   a cap on concurrent open negotiations; request size limits; clear
   `429` answers with retry guidance instead of silent drops; expired
   negotiations and unused keys cleaned up on a schedule. The spending
   cap and the store rules keep being enforced as data, never as
   instruction, exactly as locally.
7. **Outside check before inviting testers**: verify from outside the
   server, on both IPv4 and IPv6, that the page loads over HTTPS, the
   explanation and demo tabs work, a key can be generated, a call
   without a key is refused, and one full scene (delivery confirmed)
   completes end to end with its testnet links. Only after this check
   passes are testers invited, following the DB-007 script.

## Rules

- Production only with the owner's registered approval. This proposal
  records the decision to publish; the deploy itself waits for the
  owner's final approval and for the coding agent to execute it.
- Closed decisions do not reopen: store guarantee of 20% in the same
  contract; delivery proof as signed receipt plus "received"; owner
  approves before locking, amount and destination shown first; spending
  cap per negotiation; testnet links from the first contract record in
  every flow; project fully in English with `README.pt-BR.md` as the
  single exception.
- The assistant never holds the owner's key, on the public demo exactly
  as locally. Connection keys are revocable and regenerable from the
  page; a leaked demo key is revoked, never debated.
- Secrets never enter the repository, the chat or a vault meant for
  browser logins. Server keys are placed by the owner directly in the
  server environment.
- Errors in human language on the page; precise error codes in the API.
  A public failure must say what happened, field by field, without
  joining possible causes.
- The simulation scene stays available for visitors without an
  assistant; the real-assistant mode is the same flow, not a second
  product.

## Acceptance

- `dealbond.mabesi.com.br` resolves on A and AAAA and serves the tabbed
  page over HTTPS from outside the server, on IPv4 and IPv6.
- A tester with a real assistant generates a key on the page, connects
  through the public API and completes both scenes end to end —
  delivery confirmed and deadline missed with guarantee — following the
  DB-007 script, with testnet links from escrow opening onward.
- Refusals work in public: no key, revoked key, proposal above the cap,
  proposal below the store minimum, rate limit exceeded.
- No secret in the repository or in the page source; relayer key present
  only in the server environment; demo still completes with the relayer
  disabled.
- Automated tests stay green (contract, unit and Playwright), the deploy
  step is recorded in `docs/changes/`, and the result is reported as
  what is standing, what is missing and the next step — never declaring
  ready what was not tested running, from outside.

## Execution order

After DB-004 to DB-007 are standing locally and the owner approves the
deploy: DNS first (propagation time), then the service on the VPS, then
environment and relayer key placed by the owner, then abuse limits,
then the outside check, and only then tester invitations. Target: the
public demo proven with margin before 2026-12-29 17:00 (Brasília),
leaving the submission morning for polish, README and a clean clone
check. If time tightens, cut simulation polish and extra screens first;
never the public page, the key gate, owner approval or the outside
check.
