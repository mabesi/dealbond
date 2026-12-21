# 0015 — Public demo preparation (DB-008, code only)

Date: December 21, 2026

Completed step: the code preparation for DB-008 — abuse limits,
scheduled cleanup, adapter-node production build, runtime environment
adjustments, tests, a deploy-bundle script and a publication guide.
Publishing on the VPS (Hostinger, DNS, Caddy, server service and
outside check) is done by the owners; the coding agent does not access
those surfaces. No deployment was performed in this step.

## What landed

- `start-kit/src/lib/server/dealbond/abuse.ts` — in-memory
  fixed-window rate limits per IP and per connection key, with
  `Retry-After` guidance:
  - key generation: 10 per 10 min per IP;
  - opening negotiations: 10 per min per key and 30 per min per IP;
  - proposals: 60 per min per key and 120 per min per IP;
  - other assistant writes: 30 per min per key;
  - assistant reads: 300 per min per IP;
  - owner negotiation list: 600 per min per IP; owner actions: 60 per
    min per IP;
  - cap of 20 concurrent open negotiations;
  - max request body 16 KB; expired rate buckets pruned.
- `start-kit/src/hooks.server.ts` — request body size limit (`413
  PAYLOAD_TOO_LARGE`) for `/api/*` writes, maintenance startup and
  basic security headers (`X-Content-Type-Options`, `Referrer-Policy`,
  `X-Frame-Options`).
- `start-kit/src/lib/server/dealbond/maintenance.ts` — scheduled
  cleanup every 10 minutes (and at startup, unref'd): rate buckets,
  revoked assistant keys after 1 hour, never-used active keys after 24
  hours, stale negotiations (negotiating/terminal for more than 2
  hours; awaiting approval or locked/receipt_recorded more than 15
  minutes after the deadline) and simulation sessions after 2 hours.
- `start-kit/src/lib/server/dealbond/assistants.ts`,
  `real.ts`, `service.ts` — prune functions and `revokedAt` tracking;
  opening a negotiation now enforces the concurrent-open cap.
- `start-kit/src/lib/server/dealbond/api.ts` and all `/api/assistant/*`
  and `/api/owner/*` routes — rate-limit enforcement and clear errors:
  `429 RATE_LIMITED` with `Retry-After`/`retryAfterSeconds`, `429
  TOO_MANY_OPEN_NEGOTIATIONS`, `413 PAYLOAD_TOO_LARGE`.
- `start-kit/package.json`, `vite.config.ts` — `@sveltejs/adapter-node`
  6.0.7 producing `build/`.
- `start-kit/src/env.ts` — `PRIVATE_RELAYER_BASE_URL` and
  `PRIVATE_RELAYER_API_KEY` are now read at runtime from the server
  environment (not inlined at build); both are optional, so the demo
  runs without a relayer. Public env values stay inlined at build as
  before.
- `start-kit/scripts/prepare-deploy.sh` — builds with adapter-node and
  assembles a self-contained bundle (build output, Caatinga artifacts,
  package/lock files and production dependencies) outside the repo.
- `docs/public-demo-deployment.md` — publication guide for the owners:
  bundle build, runtime env variables (relayer key placed only in the
  server env, empty = direct fallback), container example, Caddy block
  example, DNS A+AAAA requirement, abuse-limit summary, outside IPv4
  and IPv6 checklist and rollback.
- `docs/assistant-api.md` — public limits, new error codes and the
  requirement to send `Content-Type: application/json` on API writes
  (SvelteKit CSRF protection); `scripts/real-assistant-test.mjs` updated
  accordingly.
- Tests: `src/lib/server/dealbond/abuse.test.ts` and
  `src/lib/server/dealbond/assistants.test.ts` added.

## How it was verified (2026-12-21)

- `cargo test --workspace` — 12 contract tests passed.
- `pnpm test:unit -- --run` — 5 files, 18 tests passed (abuse limits,
  key regeneration/revocation/cleanup, negotiation rules, canonical
  hash).
- `pnpm check` — 0 errors, 0 warnings.
- `pnpm test:integration` — 3 Playwright tests passed (landing page and
  both simulated scenes).
- Local dev server checks: oversized JSON body returned `413
  PAYLOAD_TOO_LARGE`; the 11th negotiation opening within a minute with
  the same key returned `429 RATE_LIMITED` with `Retry-After: 60` and
  `retryAfterSeconds: 60`.
- Real-assistant test script ran with the limits active — 25 checks
  passed (Scene A, Scene B, refusals, decline, key revocation and
  regeneration, no browser errors).
- Production build with adapter-node: `node build` served the page
  (`200`), accepted a JSON key-generation request, refused assistant
  calls without a key (`401 MISSING_KEY`) with
  `PRIVATE_RELAYER_API_KEY=` (no relayer), and the client bundle
  contains no `PRIVATE_RELAYER` or `dbk_` strings.
- `scripts/prepare-deploy.sh /tmp/dealbond-deploy-check` assembled the
  standalone bundle; `node build` from the bundle served the page
  (`200`) and refused a no-key assistant call (`401 MISSING_KEY`).
- No secrets in commits or output; `.env` stays ignored. No Hostinger,
  VPS, DNS or Caddy changes were made.

## What remains (owners)

1. Create DNS A + AAAA for `dealbond.mabesi.com.br` pointing at the VPS.
2. Copy the bundle from `prepare-deploy.sh` to the VPS directory, create
   the server env file (optionally placing the relayer testnet key
   directly in the server environment) and start the service.
3. Add the Caddy block for the subdomain and reload Caddy.
4. Run the outside IPv4 and IPv6 check from
   `docs/public-demo-deployment.md` (page, tabs, key generation, no-key
   refusal, one full scene with testnet links, rate limit `429`).
5. Only then invite testers following `docs/real-assistant-test.md`.
