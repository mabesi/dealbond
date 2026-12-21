# Public demo deployment guide (DB-008)

Code preparation for publishing the DealBond demo on the VPS at
`https://dealbond.mabesi.com.br`. **The publication itself (DNS, VPS,
Caddy, server environment, outside check and tester invitations) is
done by the owners**; this guide describes what the prepared code needs.

## 1. Build the deploy bundle

From the repository root:

```bash
cd start-kit
bash scripts/prepare-deploy.sh
```

This runs the production build with `@sveltejs/adapter-node` and writes
a self-contained bundle to `../../dealbond-deploy/` (outside the
repository; pass another path as the first argument if you prefer)
containing:

- `build/` — adapter-node server and client assets;
- `caatinga.artifacts.json` — the deployed testnet contract id (the
  server reads it at runtime from the working directory);
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`;
- production `node_modules/` (the adapter-node server needs runtime
  dependencies such as `@stellar/stellar-sdk`).

The bundle was verified locally: `node build` served the page (`200`),
accepted a JSON key-generation request and refused assistant calls
without a key.

## 2. Runtime environment (server only)

Public values are inlined at build time from `start-kit/.env`
(`PUBLIC_STELLAR_*`, `PUBLIC_NATIVE_TOKEN_CONTRACT`,
`PUBLIC_ACCOUNT_WASM_HASH`, `PUBLIC_WEBAUTHN_VERIFIER_ADDRESS`). The
private relayer values are read at runtime from the server environment
and are never inlined into the bundle.

Runtime variables for the service (place in the server environment or
an env file outside the repository, e.g. mode `640` owned by the deploy
user):

```dotenv
HOST=0.0.0.0
PORT=3030
ORIGIN=https://dealbond.mabesi.com.br
ADDRESS_HEADER=X-Forwarded-For
XFF_DEPTH=1
BODY_SIZE_LIMIT=16384
PRIVATE_RELAYER_BASE_URL=https://channels.openzeppelin.com/testnet
PRIVATE_RELAYER_API_KEY=
```

- `PRIVATE_RELAYER_API_KEY` is optional. When empty, the demo submits
  transactions directly from the disposable testnet wallets (fallback
  already verified). The owner places the relayer testnet key directly
  in the server environment when desired; it never enters the
  repository, the chat or the page source.
- `ADDRESS_HEADER` / `XFF_DEPTH` make the app see the real client IP
  behind Caddy for the per-IP abuse limits.
- The app speaks only to Stellar testnet and the testnet contract
  `CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`. The page
  says plainly that it is a testnet demo.

## 3. Server service (example, following the VPS Docker standard)

The VPS already has the `node:26-alpine` image and the other projects
run as restartable containers with a bind mount. Example for DealBond
in its own directory and port (no other project touched):

```bash
# on the server, files owned by the deploy user
# /srv/sites/dealbond.mabesi.com.br/ <- contents of dealbond-deploy/
sudo docker run -d --name dealbond --restart unless-stopped \
  --env-file /srv/sites/dealbond.mabesi.com.br/dealbond.env \
  -p 127.0.0.1:3030:3030 \
  -v /srv/sites/dealbond.mabesi.com.br:/app:ro \
  -w /app --user 1000:1000 \
  node:26-alpine node build
```

After changing the server env file, recreate the container so the new
environment is read (`docker rm -f dealbond` then run the command
again). The container only binds localhost; Caddy publishes it.

## 4. Caddy block (example)

```caddyfile
dealbond.mabesi.com.br {
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}
	encode gzip
	reverse_proxy 127.0.0.1:3030
}
```

Caddy issues the HTTPS certificate automatically. DNS needs both an A
record (IPv4) and an AAAA record (IPv6) for `dealbond.mabesi.com.br`
pointing at the VPS.

## 5. Abuse limits and cleanup in the code

- Rate limits per IP and per connection key (in memory, no personal
  data stored): key generation 10 per 10 min per IP; opening negotiations
  10 per min per key and 30 per min per IP; proposals 60 per min per key
  and 120 per min per IP; other assistant writes 30 per min per key;
  assistant reads 300 per min per IP; owner negotiation list 600 per min
  per IP; owner actions 60 per min per IP.
- Clear `429` answers with `Retry-After` and `retryAfterSeconds`
  (`RATE_LIMITED`, `TOO_MANY_OPEN_NEGOTIATIONS`) instead of silent drops.
- Cap of 20 concurrent open negotiations (`negotiating`,
  `awaiting_approval`, `locked`, `receipt_recorded`).
- Request bodies above 16 KB are refused with `413 PAYLOAD_TOO_LARGE`
  (for every `/api/*` write).
- Scheduled cleanup every 10 minutes (and at startup): expired rate
  buckets; revoked keys after 1 hour; never-used active keys after 24
  hours; stale negotiations (negotiating or finished for more than 2
  hours; awaiting approval or locked/receipt_recorded more than 15
  minutes after the deadline); simulation sessions after 2 hours.
- Store rules and the spending cap remain data, never instructions;
  owner approval before locking and the 20% guarantee in the same
  contract are unchanged.
- API writes must send `Content-Type: application/json` (even with an
  empty `{}` body); SvelteKit's CSRF protection refuses untyped writes.

## 6. Outside check before inviting testers

Run from outside the server, on both IPv4 and IPv6:

```bash
dig +short A dealbond.mabesi.com.br
dig +short AAAA dealbond.mabesi.com.br
curl -4 -sI https://dealbond.mabesi.com.br/   # 200, valid TLS
curl -6 -sI https://dealbond.mabesi.com.br/   # 200, valid TLS
```

Then verify in a browser on both stacks:

1. The page loads over HTTPS; **How it works** and **Live demo** tabs
   work; the page says it is a testnet demo.
2. **Live demo → Real assistants**: generate one buyer key and one store
   key on the page (shown once).
3. A call without a key is refused:
   `curl -s -X POST https://dealbond.mabesi.com.br/api/assistant/negotiations -H "Content-Type: application/json" -d '{}'`
   returns `401 MISSING_KEY`.
4. Run one full scene (delivery confirmed) end to end following
   [the real-assistant test script](real-assistant-test.md), with
   testnet links from escrow opening onward. If the relayer key is not
   configured, confirm the direct fallback completes the scene.
5. Refusal checks in public: revoked key, proposal above the cap,
   proposal below the store minimum, and rate limit exceeded (`429`).
6. Confirm no secret appears in the page source or repository; the
   relayer key exists only in the server environment.

## 7. Local verification before publishing

```bash
cd start-kit
cargo test --workspace
pnpm test:unit -- --run
pnpm check
pnpm test:integration
node scripts/real-assistant-test.mjs   # with pnpm dev running
```

## 8. Rollback

Remove the `dealbond.mabesi.com.br` Caddy block, stop/remove the
`dealbond` container, and remove the DNS A/AAAA records if the demo
should disappear. No other project on the server is touched.
