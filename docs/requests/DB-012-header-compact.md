# DB-012 — Compact header: language and GitHub on the logo line

Status: done (2026-12-23)

## Claims

- 2026-12-23 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/0026-compact-header.md`](../changes/0026-compact-header.md). Public demo deployment, DNS, VPS and relayer key were not touched.

## Decision

Approved by the owner on December 23, 2026. Each new button pushed
the content down, leaving less visible without scrolling. Compact the
header.

## Rules

1. **One line with the logo.** The language selector and the GitHub
   button move to the same line as the logo, in the central area of
   the header. No extra header rows.
2. **Flags only.** Language buttons show only the SVG flag, without
   the language name as visible text. Accessible names stay
   (`English` / `Português`), current language stays marked
   (`aria-pressed`) and announced.
3. **Hackathon title is a link.** "Stellar Hacks: Full Orbit" links to
   the official contest page:
   https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
   The link looks like a link (visible affordance, not plain text),
   opens safely, and works in both languages.
4. **Content rises.** After the change, more of the page is visible
   without scrolling on desktop and mobile; nothing overlaps, wraps
   awkwardly or shrinks below a comfortable tap target.
5. English remains the default; choice persistence, translation and
   API/contract behaviour are unchanged.

## Tests

1. Existing suite green, recording the total.
2. Browser check desktop and mobile, both languages: one header line,
   flags only, GitHub button present, hackathon link clickable and
   visibly a link, keyboard operation preserved.

## Out of scope

- Do not touch the public demo deployment, DNS, VPS or relayer key.
  Publishing is a separate owner-approved step.

## Delivery

- Code and tests in `mabesi/dealbond`.
- Change record in `docs/changes/` following the existing numbering.
