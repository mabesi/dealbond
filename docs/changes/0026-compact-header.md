# 0026 — Compact header with flags only and hackathon link (DB-012)

Date: December 23, 2026

Implemented DB-012 as approved: the header is compact again, with the
language selector and GitHub button on the same line as the logo, flags
without visible language names, and the hackathon title linked to the
official contest page. English remains the default; persistence,
translation and API/contract behaviour are unchanged. The public demo
deployment, DNS, VPS and relayer key were not touched.

## What changed

- **Single-line header** (`start-kit/src/routes/+page.svelte`): logo,
  hackathon title/tagline, language selector and GitHub button now share
  one flex row with no extra header rows. The logo scales across
  breakpoints (`h-8` mobile, `h-10` small, `h-14` large), vertical page
  padding was slightly reduced (`py-4 md:py-6`), and main content starts
  higher (`mt-6 md:mt-8`). The more verbose tagline shows from `md` up;
  the GitHub text label shows from `lg` up while the button keeps its
  accessible name on smaller screens.
- **Flags only** (`start-kit/src/lib/components/LanguageSelector.svelte`):
  the two language buttons show only the inline SVG flag (no visible
  language name). They keep `aria-label` and `title` (`English` /
  `Português`), `lang`, `aria-pressed`, the localized group label
  (`Language` / `Idioma`) and the polite live announcement, and use
  40×40px targets. Both flags are still keyboard operable.
- **Hackathon title link**: "Stellar Hacks: Full Orbit" is now an
  underlined, red, visibly link-styled anchor to
  `https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail` with
  `target="_blank"` and `rel="noopener noreferrer"`. It works in both
  languages; on narrow mobile screens the title stacks in two lines
  inside the same row and the "· Testnet demo" / "· Demo na testnet"
  suffix stays hidden below `sm` to avoid wrapping or overlap. GitHub
  uses `rel="noopener noreferrer"` as well and keeps its localized
  accessible name and title.
- **No layout breakage**: checked desktop and mobile in English and
  Portuguese for horizontal overflow, overlap, wrapping and tap-target
  size. Measured header height is 56px on desktop and 50px on mobile;
  main content starts at 112px and 90px from the top respectively.

## Tests (2026-12-23)

- `cargo test --workspace` — **27 passed, 0 failed** (contract unchanged).
- `pnpm test:unit -- --run` — **6 files, 19 tests passed**.
- `pnpm test:integration` — **14 Playwright tests passed**: 11 existing
  tests (landing page, four demo-gating scenes, six language tests) plus
  3 new tests in `tests/header-compact.test.ts`:
  - desktop (1280×900) and mobile (390×844), in English and Portuguese:
    one header row (height limit, controls vertically aligned with the
    logo, no overlap, no horizontal overflow), flags only with accessible
    names/`aria-pressed`/inline SVG and ≥36px targets (40×40), GitHub
    button present with safe external attributes and tap target, and the
    hackathon link present/clickable/underlined/safe (`target="_blank"`,
    `noopener noreferrer`) with exact contest URL and no clip/wrap;
  - keyboard check: Portuguese flag focused, Enter switches to pt-BR,
    Shift+Tab to English and Space switches back with the live
    announcement updated.
- `pnpm check` — only the 8 pre-existing `#lib/server/brand-assets`
  errors recorded in change 0022; no new errors.
- ESLint on touched files — only pre-existing findings in `+page.svelte`
  (unused `addresses`, missing `each` keys); no new findings.
- No secrets in commits, output or docs.

## Out of scope / not touched

- No change to contract, API behaviour, error codes, deal rules or
  translations.
- English remains the default; choice persistence is unchanged.
- Public demo deployment, DNS, VPS and relayer key were not touched;
  republishing the page is a separate owner-approved step.
