# DB-018 — README in public voice: justified prose, no backstage, licenses

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-018-readme-public-voice.md`](../changes/DB-018-readme-public-voice.md). No code, demo or production publication change; VPS, DNS, Caddy, Hostinger and the public demo were not touched.

Rebased on the DB-017 result and kept every factual correction it made.

Scope: `README.md`, `README.pt-BR.md`, `LICENSE`, `NOTICE` (new) and
`start-kit/LICENSE`. No code, no demo change, no deploy. The owner
reviews and publishes.

## Why

The READMEs still read like a build diary: numbered internal blocks
(DB-001…DB-016), change-record links, dates of each internal step, owner
next steps, and process notes. A judge or visitor needs the opposite:
what DealBond is, how the deal works, what is live, how to clone, build
and run it, and the on-chain references that prove the claims. Internal
history stays in `docs/`; the README stops narrating it.

## 1. Remove backstage information

Remove or rewrite, in both READMEs:

- Every `DB-xxx` reference and every link to `docs/changes/*` or
  `docs/requests/*` in the body. One single link to the `docs/` folder
  may remain in a short "Documentation" line at the end.
- The chronological "current status" diary (what each internal step did
  and when). Replace it with a short present-tense status: public
  testnet demo live, three flows working, contract address with explorer
  link, testnet only, demo-only limits (owner API without authentication
  beyond rate limiting, negotiation state in server memory).
- Process language: "next step", "owner-approved publication", "polish",
  "clean-clone test on December…", who placed which key when. State the
  resulting fact instead ("the passkey flow signs and submits to Stellar
  testnet with sponsored fees; tested in Chrome, Firefox offers only a
  physical security key").
- Repository tree annotations that cite internal blocks; keep the tree,
  describe folders by what they contain.
- Header links to internal proposals (e.g. "Build proposal DB-001").

Keep, and make easy to find:

- One-paragraph definition and the problem it solves.
- How a deal works: negotiation, owner approval over the readable terms,
  two locks (buyer payment + 20% store guarantee), signed receipt,
  inspection window, silence/refund/contest outcomes.
- The three demo flows and the public demo link.
- Contract address + Stellar Expert testnet link; testnet-only warning.
- Clone/build/run/test commands exactly as verified; required env vars
  by name only, never values.
- Template boundary, one sentence: the contract, server and interface
  are this project's work, built on the NearX Stellar start kit.
- Submission line from DB-017, unchanged in meaning. Do not claim the
  submission is done unless it is.

Every claim left in the README must be confirmable from the demo, the
repository, or the explorer. If a sentence cannot be pointed at one of
those, cut it or soften it to what can be shown. No user counts, no
traction language, no roadmap presented as done.

## 2. Justified prose

- Wrap each prose section (definition, problem, how it works, status) in
  `<div align="justify"> … </div>` so the rendered text is justified on
  GitHub. Headings, lists, tables, code blocks, badges and the header
  stay outside the justified blocks.
- Inside justified blocks, write real paragraphs: no hard line breaks
  mid-paragraph in the source beyond normal wrapping, blank line between
  paragraphs, Markdown links and emphasis still working (leave a blank
  line after the opening `<div>` and before `</div>` so GitHub renders
  the Markdown inside).
- Mirror the same structure in `README.pt-BR.md`; the two files keep the
  same sections in the same order.
- Do not justify by padding spaces or non-breaking spaces. Alignment is
  the renderer's job.

## 3. Voice

- Present tense, product voice, written for a reader who has never seen
  the project. No first-person build diary, no internal vocabulary
  (block, change record, owner next step) outside `docs/`.
- English README is the source; Portuguese mirrors it. Where the two
  disagree today, the verified fact wins in both.

## 4. License correction (Apache-2.0 base × MIT project)

Origin chain, verified in the repository: the base in `start-kit/` comes
from the NearX Start Kit, itself derived from
`stellar-template-sveltekit-passkeys` by ElliotFriend under Apache-2.0
(declared in `start-kit/README.md`, original README preserved in
`start-kit/docs/TEMPLATE-README.md`). DealBond's own code — contract,
server, interface, i18n, tests — is MIT. The two licenses are compatible
for joint distribution; the defect is declaration, not compatibility:
the root MIT `LICENSE` currently reads as if the whole repository were
MIT, including Apache-2.0 code that cannot be relicensed, and
`start-kit/LICENSE` holds only the 13-line Apache application header,
not the full license text Apache-2.0 requires to accompany distribution.

Fix, without touching code:

1. `start-kit/LICENSE`: replace with the **full text** of the Apache
   License 2.0, keeping the "Copyright 2024 ElliotFriend" attribution
   visible at the top or in the root `NOTICE` below.
2. New root `NOTICE` file stating, in plain lines: DealBond, Copyright
   (c) 2026 Plinio Mabesi, MIT License (see `LICENSE`); the base in
   `start-kit/` is derived from the NearX Start Kit, itself derived from
   stellar-template-sveltekit-passkeys, Copyright 2024 ElliotFriend,
   Apache License 2.0 (see `start-kit/LICENSE`); files in `start-kit/`
   that are DealBond's own work are MIT, inherited files remain
   Apache-2.0.
3. Root `LICENSE`: keep the MIT text byte-for-byte, and add one scope
   line after it pointing out that `start-kit/` contains third-party
   Apache-2.0 code detailed in `NOTICE`. Do not edit the MIT terms.
4. Both READMEs: short closing "License" section (Portuguese:
   "Licença") with the same separation in two or three sentences and
   links to `LICENSE`, `NOTICE` and `start-kit/LICENSE`. This section is
   essential public information, not backstage — it stays.
5. Do not rename the package in `start-kit/package.json` in this block
   and do not sweep inherited files adding modification marks; both are
   recorded for a later code block. If an inherited file is touched for
   another reason in this block, add a one-line "Modified for DealBond,
   2026" note at its top.

## Acceptance

- `grep -n "DB-" README.md README.pt-BR.md` returns nothing.
- No link to `docs/changes/` or `docs/requests/` remains in either file.
- Rendered preview checked: justified paragraphs actually justify,
  Markdown inside the divs renders (links, bold, lists), header/badges
  unchanged, images still load.
- Commands section copied verbatim from the verified instructions; if a
  command does not work from a clean clone, report it instead of editing
  around it.
- `start-kit/LICENSE` contains the full Apache-2.0 text (terms and
  conditions, warranty, liability), root `NOTICE` exists with both
  attributions, MIT text in root `LICENSE` unchanged apart from the
  added scope line, and both READMEs link the three files.
- Report back: sections removed/rewritten, final line counts, commit
  hash. Do not deploy; the owner reviews and publishes.
