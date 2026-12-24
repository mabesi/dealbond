# 0027 — Passkey test page fixes from owner test (DB-013)

Date: December 24, 2026

Implemented DB-013 as approved after the owner's December 24 passkey test.
The local `/passkey-test` page is readable with its own light colors, the
`open_deal` signing simulation reaches the passkey prompt and leaves the
signed entry unsubmitted, every failure is shown as one exact plain-English
sentence (cancellation reads as cancellation), and the page states the
browser support boundary. Nothing was published to production; VPS, DNS,
Caddy, Hostinger and the public demo were not touched.

## What changed

- **Readable page** (`start-kit/src/routes/passkey-test/+page.svelte`): the
  page now defines its own colors instead of inheriting the dark Skeleton
  theme: light `#FAF7F2` page background with `background-image: none` (the
  theme's gradient is removed), `#1F1A17` page text, white cards with
  explicit borders/text, white inputs with dark text and red primary buttons
  with white text. The error banner has its own red/white styling and
  `role="alert"`. Computed contrast was checked at 4.5:1 or better for the
  page, cards, headings, inputs and buttons.
- **Browser note**: a visible "Browser note" panel on the page says Chrome is
  the supported browser for a device passkey and QR code sign-in, and that
  Firefox asks for a physical security key on this page instead of a device
  passkey or QR.
- **Signing simulation fixed**
  (`start-kit/src/lib/stellar/passkeyTest.ts` +
  `start-kit/src/routes/passkey-test/+page.svelte`):
  - The transaction now calls `open_deal` with all seven arguments required
    by the current testnet contract, including `inspection_window_seconds`
    (2 minutes). The readable approval summary and canonical deal hash now
    include the inspection window and delivery deadline terms too.
  - The passkey signing call now passes the required `contextRuleIds` option
    (`kit.signAuthEntry(entry, { contextRuleIds })`, resolved from the stored
    credential's rule ID or the fresh wallet's default rule `0`). This was
    the second pre-prompt failure in the Smart Account Kit version in use.
  - The flow is split into testable helpers: `buildOpenDealTransaction`,
    `extractBuyerAuthEntry`, `resolveContextRuleIds` and
    `simulateAndSignApproval`. The signed authorization entry stays in the
    page only and is never submitted; no deal opens and no funds move.
- **Exact errors**: `describePasskeyTestError` now turns every failure into
  one plain sentence without raw simulation JSON and without class-name
  prefixes. Cancellation has action-specific text ("Passkey prompt
  cancelled. No account was created and nothing was deployed." / "… You are
  still logged out." / "… The approval was not signed and nothing was
  submitted."). WebAuthn/browser failures (unsupported browser, existing
  passkey, blocked origin, timeout, constraint), Smart Account Kit failures
  (no wallet, ambiguous passkey, not a signer, unverified provenance,
  unsupported code, missing credential/signer, context rule/validation
  errors), Friendbot HTTP/polling failures, deployment failures and RPC
  failures each have their own exact message. Failed Soroban simulations map
  contract error codes 1–25 to plain explanations and never show
  `JSON.stringify(simulation)`.

## Verification (2026-12-24)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **7 files, 27 tests passed** (19 previous + 8
  new in `src/lib/stellar/passkeyTest.test.ts`): seven-argument
  `open_deal` transaction shape including inspection window, simulated
  disposable-account signing flow reaching the signing callback without
  submitting and passing `{ contextRuleIds: [0] }`, stored-rule resolution,
  missing buyer auth entry, failed-simulation plain messages/no raw JSON,
  per-action cancellation messages, unsupported-browser/kit/validation
  messages, and plain error preservation.
- `pnpm test:integration` — **15 Playwright tests passed** (14 previous + 1
  new in `tests/passkey-test.test.ts`): local `/passkey-test` rendering with
  defined background/text colors and contrast checks, browser note content
  (Chrome device passkey/QR; Firefox physical security key), ready status,
  and the inspection-window summary term.
- `node scripts/check-passkey-simulation.mjs` — live Stellar testnet Soroban
  simulation of the page's `open_deal` transaction with disposable
  Friendbot-funded testnet accounts: **succeeded**, returning 2 authorization
  entries; nothing was submitted and no keys were printed.
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets` errors
  recorded in change 0022; no new errors.
- Prettier check on touched files passed; ESLint on touched files reported
  no findings.
- Local browser check of `/passkey-test` via the Playwright rendering test
  confirmed the page is readable and the browser note/status are visible.

## Out of scope / not touched

- No production publication, VPS, DNS, Caddy, Hostinger or public-demo
  changes.
- No change to the smart contract, assistant API, deal rules or the visitor
  page. The passkey ceremony itself remains the owner's click on his device.
