# DB-018 — README in public voice: justified prose, no backstage

Status: ready to execute **after DB-017 lands**. DB-017 edits the same two
files; running this block before it, or in parallel, creates conflicts.
Rebase on the DB-017 result and keep every factual correction it made.

Scope: `README.md` and `README.pt-BR.md` only. No code, no demo change,
no deploy. The owner reviews and publishes.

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

## Acceptance

- `grep -n "DB-" README.md README.pt-BR.md` returns nothing.
- No link to `docs/changes/` or `docs/requests/` remains in either file.
- Rendered preview checked: justified paragraphs actually justify,
  Markdown inside the divs renders (links, bold, lists), header/badges
  unchanged, images still load.
- Commands section copied verbatim from the verified instructions; if a
  command does not work from a clean clone, report it instead of editing
  around it.
- Report back: sections removed/rewritten, final line counts, commit
  hash. Do not deploy; the owner reviews and publishes.
