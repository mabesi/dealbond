# DB-018 — README in public voice: justified prose, no backstage, licenses

Date: December 28, 2026

Implemented DB-018 on top of the DB-017 result: the two READMEs now read as
public product documentation, prose sections are justified, and the
Apache-2.0 base / MIT project license boundary is declared correctly.
No code, demo or deploy change; VPS, DNS, Caddy, Hostinger and the public
demo were not touched.

## README sections removed or rewritten (both languages)

- **Removed backstage navigation and history**: header links to internal
  proposals/decisions; all `DB-xxx` references; links to `docs/changes/`
  and `docs/requests/`; the chronological "Current status" diary built
  from dated internal steps and change records; process language and
  owner/publication notes; DB annotations in the repository tree.
- **Live demo**: rewritten as a public introduction to the three flows
  (simulated scene, real assistants, passkey approval), the language
  selector and the passkey browser support fact.
- **What it is / The problem / How it works / Deal state machine**:
  kept the definition, problem, two-lock deal flow, inspection window,
  contest/split/refund rules, derived states and safety rules in present
  tense public voice, with prose sections wrapped in justified blocks and
  lists/headings kept outside.
- **Current status**: rewritten as a short present-tense status: public
  testnet demo live, three flows working, contract address with Stellar
  Expert testnet link, contract tests green, testnet-only warning,
  demo-only limits and the unchanged submission deadline line.
- **Running it**: kept the verified command blocks, added the template
  boundary sentence (DealBond's contract, server and interface built on
  the NearX Stellar start kit), and documented environment variable
  names only (no values).
- **Repository structure**: kept the tree, described folders by contents
  and removed internal block citations.
- **Documentation**: single end link to the `docs/` folder.
- **License / Licença**: new closing section separating DealBond's MIT
  work from the Apache-2.0 base and linking `LICENSE`, `NOTICE` and
  `start-kit/LICENSE`.

## License files

- `start-kit/LICENSE`: replaced the 13-line Apache header with the full
  Apache License 2.0 text, keeping the `Copyright 2024 ElliotFriend`
  attribution at the top.
- `NOTICE` (new): states the DealBond MIT license, the NearX Start Kit /
  stellar-template-sveltekit-passkeys origin under Apache-2.0, and the
  MIT/Apache-2.0 split inside `start-kit/`.
- `LICENSE`: MIT terms kept byte-for-byte; one scope line added after
  them pointing to the third-party Apache-2.0 code in `start-kit/` and
  `NOTICE`.

## Verification (2026-12-28)

- `grep -n "DB-" README.md README.pt-BR.md` — no matches.
- No `docs/changes/` or `docs/requests/` link remains; one link to
  `docs/README.md` remains in the Documentation line.
- Rendered preview checked through GitHub's Markdown renderer for both
  READMEs: 9 `<div align="justify">` blocks each with Markdown paragraphs
  inside, links/bold/inline code rendered, headers and images intact,
  both local images resolve.
- No hard line-break padding or non-breaking spaces were added; line
  counts: `README.md` 304 lines, `README.pt-BR.md` 309 lines,
  `LICENSE` 23 lines, `NOTICE` 11 lines, `start-kit/LICENSE` 203 lines.
- Commands section preserved from the verified instructions; no command
  was changed in this documentation-only block.

## Out of scope / not touched

- No code, contract, demo, route, package rename or inherited-file
  modification sweep.
- No deploy, VPS, DNS, Caddy, Hostinger or public demo access.
