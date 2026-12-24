# DB-014 — Three optional flows: simulated, assistants, passkey

Date: December 24, 2026

Implemented DB-014 as approved: the demo now offers three optional flows
chosen by the visitor — **Simulated scene**, **Real assistants** and
**Passkey approval**. The passkey flow wires the device passkey approval
proven on `/passkey-test` to the DealBond `open_deal` call and submits the
signed approval to Stellar testnet through the OpenZeppelin relayer when it
is configured; when it is not configured the page says so and stops at the
signature. The relayer proxy `/api/send` accepts only the demo's own signed
payloads with rate limits and exact plain errors. Nothing was published to
production; VPS, DNS, Caddy, Hostinger, the public demo and the relayer key
were not touched.

## What changed

- **Three flows in the demo tab**
  (`start-kit/src/routes/+page.svelte`,
  `start-kit/src/lib/components/PasskeyDealFlow.svelte`): the demo mode
  group now has **Simulated scene** / **Real assistants** / **Passkey
  approval** (PT: **Cena simulada** / **Assistentes reais** / **Aprovação
  com passkey**). All new visible text and errors are translated in both
  languages, including the new passkey flow.
- **Passkey approval flow** (`PasskeyDealFlow.svelte`,
  `start-kit/src/lib/dealbond/passkeyFlow.ts`,
  `start-kit/src/lib/dealbond/passkey.ts`):
  - Uses the same disposable Smart Account Kit client, deployer storage,
    browser note and exact-error helpers proven on `/passkey-test`: create
    a disposable passkey smart account, log out, log back in with passkey.
  - Shows a readable approval summary shared with `/passkey-test` through
    `canonicalPasskeyDeal`: Tactile mechanical keyboard, 10 XLM, 2 XLM
    (20%) store guarantee, store destination, delivery deadline 1 hour
    after approval, inspection window 2 minutes after a timely receipt,
    DealBond contract id.
  - Simulates the seven-argument `open_deal` transaction, signs the buyer
    smart-account authorization entry with the device passkey
    (`contextRuleIds` resolved as in DB-013) and signs the disposable store
    account entry with its testnet keypair; returns the signed
    `{ func, auth }` payload and never uses a server-held user key.
  - When `/api/send` reports the relayer configured: POSTs the signed
    payload to the protected proxy, then waits for Stellar testnet
    confirmation before saying the deal opened, showing the transaction
    link (and deal id when returned). If submission or confirmation fails,
    the status says exactly what failed and never pretends a deal opened.
  - When the relayer is not configured (or its status cannot be checked):
    a visible amber/error banner states this on screen, the button says
    **Sign approval with passkey (not submitted)**, the page signs and
    stops at the signature, and the status says nothing was submitted and
    no deal opened.
- **Protected relayer proxy** (`start-kit/src/routes/api/send/+server.ts`,
  `start-kit/src/lib/server/dealbond/relayer.ts`,
  `start-kit/src/lib/server/dealbond/abuse.ts`):
  - `GET /api/send` returns only `{ ok, configured }` (never the key/base).
  - `POST` requires same-origin, rate limits per IP (10 per minute), limits
    body size (64 KB), requires exactly `{ func, auth }`, and validates:
    valid Stellar XDR; a single `open_deal` host function on the configured
    DealBond contract with the 7 current arguments; the exact passkey deal
    terms (10 XLM, 120 s inspection window, native token, valid buyer
    contract/store G address, deadline in the accepted future window and
    the canonical summary SHA-256 match); exactly two signed address
    authorization entries covering the buyer and store from the call,
    whose root invocation matches the same `open_deal` call. Foreign
    payloads, other contracts/functions, wrong terms, source-account auth,
    unsigned entries, wrong accounts and malformed XDR are rejected before
    any relayer call.
  - Relayer key remains only in the server environment; errors are mapped
    to exact plain-language JSON `{ ok: false, code, message }` (unconfigured
    503, busy 503, unauthorized, unavailable, rejected and per-check 400/413/
    403/429 messages), with no raw upstream JSON shown.
  - When the relayer is not configured the route returns `RELAYER_NOT_CONFIGURED`
    503 and never calls upstream.
- **Portuguese messages** (`start-kit/src/lib/i18n/passkey.ts`): full
  pt-BR translations for passkey/relayer errors and statuses, including
  cancellation, browser/WebAuthn, Smart Account Kit, Friendbot, simulation,
  relayer upstream and payload validation messages.
- **Docs**: README.md and README.pt-BR.md describe the three flows, the
  protected relayer route and the honest unconfigured state; the public
  demo publication remains a separate owner step.

## Verification (2026-12-24)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **9 files, 37 tests passed** (previous 27 +
  6 new in `src/lib/server/dealbond/relayer.test.ts` + 4 new in
  `src/lib/dealbond/passkeyFlow.test.ts`): valid passkey payload passes the
  proxy validator with canonical summary hash; foreign shapes/targets/
  contracts, wrong terms/hash/expired deadlines, unsigned/source/wrong-
  account/mismatched-call auth entries rejected with exact codes; relayer
  configured detection and upstream error mapping; client build simulates,
  signs buyer/store entries in order, passes `contextRuleIds`, never
  submits, produces a payload accepted by the server validator, and emits
  exact missing-auth/simulation errors; Portuguese passkey/relayer messages.
- `pnpm test:integration` — **19 Playwright tests passed** (15 previous +
  4 new in `tests/three-flows.test.ts`): three flows selectable on desktop
  and mobile; passkey flow unconfigured state is explicit (banner, button
  "not submitted", stops at signature, browser note, summary terms, PT
  translation, no horizontal overflow); configured state shows the submit
  path; protected `/api/send` rejects foreign payloads over HTTP with exact
  plain errors and GET reports a boolean configured flag.
- `node scripts/check-passkey-simulation.mjs` — live Stellar testnet
  simulation with disposable accounts still succeeds with 2 authorization
  entries; nothing submitted.
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets` errors
  recorded in change 0022; no new errors.
- Prettier check on touched files passed; ESLint on new/touched files
  reported no findings (only the pre-existing `+page.svelte` findings
  remain); no secrets in commits, output or docs.
- Local browser check of the three flows via the Playwright suite
  (desktop 1280×900 and mobile 390×844): simulated, assistants and passkey
  screens render and switch in English and Portuguese. The real device
  passkey ceremony and live relayer submission were not run automatically
  against the owner's server key; the owner places/uses the relayer key on
  the server as the next step.

## Out of scope / not touched

- No production publication, VPS, DNS, Caddy, Hostinger or public-demo
  changes; no relayer key placed or printed in the repository/browser.
- No contract or assistant API behaviour change; no new languages.
