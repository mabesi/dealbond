# 0025 — Portuguese page with language selector (DB-011)

Date: December 23, 2026

Implemented DB-011 as approved: the public DealBond page can now be read
in English (default) or Brazilian Portuguese (pt-BR), with a language
selector in the header. API, contract and deal rules are unchanged; the
public demo deployment, DNS, VPS and relayer key were not touched.

## What changed

- **Language state and persistence** (`start-kit/src/lib/i18n/lang.svelte.ts`):
  client-side reactive language state (`en` / `pt-BR`) with English as
  the default on a first visit. The choice is stored in `localStorage`
  under `dealbond.lang`, restored on mount, and `document.documentElement.lang`
  follows the active language (`en` / `pt-BR`).
- **Language selector** (`start-kit/src/lib/components/LanguageSelector.svelte`):
  visible header selector with inline SVG flags for English and
  Português (no emoji, no external images). Buttons expose localized
  accessible names (`English` / `Português`), `aria-pressed` marks the
  current language, the group label is localized (`Language` / `Idioma`),
  and a polite live region announces the current language (`Current
  language: English` / `Idioma atual: Português`). Both buttons are
  natively keyboard operable.
- **Page translation** (`start-kit/src/routes/+page.svelte`,
  `AssistantKeys.svelte`, `RealDealPanel.svelte`): every visible string
  is localized — header, tabs, intro flow and scenes A–D, simulation
  controls and rules, readable agreement, deal summary/statuses,
  buttons, busy states, receipts, transaction link labels, footer,
  assistant keys (form, warnings, statuses, errors) and the live
  negotiation panel (conversation, statuses, approval, contest, refund,
  receipts, errors). Proper names stay as-is (DealBond, Stellar, Soroban,
  XLM, handle terms); the demo item and demo contest reason are
  localized for display on the visitor side without changing stored
  values.
- **Human-facing errors** (`start-kit/src/lib/i18n/translate.ts`):
  visitor-facing simulation messages, approval lines, relative labels
  and errors are presented in Portuguese in PT mode while the API keeps
  its existing endpoints, payloads, status codes and error codes. Real
  negotiation errors are mapped by API/contract error code, and
  conversation events are rendered from their structured kind/fields
  instead of showing the server's English message.
- **Date formatting**: page and live-panel timestamps use `pt-BR`
  locale in Portuguese mode (and `en-US` in English).
- **Docs**: `README.md` and `README.pt-BR.md` note the language selector
  and that English is the default; the Portuguese README UI labels were
  updated to match the translated page.

## Verification (2026-12-23)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **6 files, 19 tests passed**.
- `pnpm test:integration` — **11 Playwright tests passed**: the 5
  existing tests (landing page and four simulation-gating scenes) plus 6
  new language tests in `tests/language.test.ts`:
  - first visit English, switch to Portuguese, reload keeps Portuguese,
    switch back to English, in desktop (1280×900) and mobile (390×844)
    viewports, checking `html lang`, title, localized tabs/headings,
    `localStorage`, `aria-pressed`, inline SVG flags and no horizontal
    overflow;
  - one full simulated delivery scene readable in Portuguese in desktop
    and mobile (validation error in Portuguese, readable agreement,
    escrow lock, receipt, confirmation, final receipt and link labels,
    plus real-assistant tabs/empty states), with no English strings
    visible in the Portuguese flow;
  - keyboard-only operation of the selector (Tab, Enter, Shift+Tab,
    Space) and current-language announcement via `aria-pressed`, group
    label and live region;
  - mocked real-assistant negotiation page readable in Portuguese
    (status, localized conversation events, readable agreement lines and
    owner buttons).
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets`
  errors recorded in change 0022; no new errors.
- Browser checks at desktop and mobile widths in both languages found
  no layout breakage or horizontal overflow.
- No secrets in commits, output or docs.

## Out of scope / not touched

- No change to the smart contract, API behaviour, error codes, deal
  terms or on-chain records.
- No new languages beyond English and Portuguese.
- Public demo deployment, DNS, VPS and relayer key were not touched;
  republishing the page is a separate owner-approved step.
