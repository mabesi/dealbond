# DB-011 — Portuguese page with language selector

Status: done (2026-12-23)

## Claims

- 2026-12-23 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/0025-page-portuguese.md`](../changes/0025-page-portuguese.md). Public demo deployment, DNS, VPS and relayer key were not touched.

## Decision

Approved by the owner on December 23, 2026. Translate the public
DealBond page to Portuguese (pt-BR) with a language selector. English
stays the default language for the international jury.

## Rules

1. **English is the default.** A first visit, with no stored choice,
   opens in English. The jury experience does not change.
2. **Selector with SVG flags.** A visible language selector in the page
   header: English and Português, each with its flag drawn as inline
   SVG in the project (no emoji flags, no external image). The current
   language is clearly marked, and the selector works by keyboard with
   accessible names in each language.
3. **Choice is remembered** in the browser, so a returning visitor
   keeps the language they picked. No account or server state needed.
4. **Full page translation.** Every visible string on the public page
   is translated: intro, tabs, scenes, buttons, statuses, errors shown
   to the visitor, assistant-keys area and negotiation page labels.
   Nothing stays in English inside the Portuguese version except proper
   names (DealBond, Stellar, Soroban, XLM, ~handle terms).
5. **API and contract unchanged.** Error codes, endpoints, deal terms
   and on-chain records stay exactly as they are; only the human-facing
   text is translated. Precise human errors in Portuguese, coded at
   the API level as today.
6. **No layout breakage.** Portuguese text is usually longer: check
   buttons, tabs, cards and the mobile layout in both languages, with
   no overflow, cut text or shifted controls.
7. **README note.** `README.md` and `README.pt-BR.md` mention the
   language selector and that English is the default.

## Tests

1. Existing test suite green, recording the total.
2. Browser check in both languages, desktop and mobile: first visit in
   English, switch to Portuguese, reload keeps Portuguese, switch back
   to English, one full scene readable in Portuguese.
3. Selector reachable and operable by keyboard, current language
   announced.

## Out of scope

- Do not touch the public demo deployment, DNS, VPS or relayer key.
  Publishing is a separate owner-approved step.
- No new languages beyond English and Portuguese in this block.
- No change to contract, API behaviour or deal rules.

## Delivery

- Code, translations and tests in `mabesi/dealbond`.
- Change record in `docs/changes/` following the existing numbering.
