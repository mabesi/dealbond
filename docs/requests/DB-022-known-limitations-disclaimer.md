# DB-022 — Known limitations: conscious demo trade-offs, documented

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-022-known-limitations-disclaimer.md`](../changes/DB-022-known-limitations-disclaimer.md). Documentation only; no code, demo or deploy change; `main` pushed to origin.

Hard deadline context: no code
change is allowed after the hackathon submission closes (December 29,
2026, 17:00 America/Sao_Paulo).

Decision behind this block (owner, December 28, 2026): instead of
changing code on the eve of the deadline, document the known
limitations that will not be fixed in this version, stating plainly
that keeping them is a conscious decision to keep the demo simple.
A limitation a reader can find in the README is a design trade-off;
the same limitation discovered in the code reads as an oversight.

Hard limits:

- Documentation only: `README.md`, `README.pt-BR.md` and one new
  `docs/known-limitations.md`. No code, no demo change, no deploy.
- Every statement must be true of the code as it stands. Do not soften
  a limitation into marketing language, and do not promise a fix date.
  Roadmap wording is allowed only as direction ("a production version
  would…"), never as done or scheduled.
- **When finished, commit and push to `main`.** The owner does not push
  manually; a block left only locally is not delivered.

## 1. README section

Add a short "Known limitations" section (Portuguese: "Limitações
conhecidas") to both READMEs, in the same position in both files,
after the status/demo description and before the license section.
Justified prose, same voice as DB-018, no internal block references.
It must cover, in a few sentences each:

- **Testnet demo, not a product.** Disposable testnet wallets, no real
  funds, no persistence guarantees.
- **Owner API without authentication.** The demo's owner endpoints rely
  on per-IP rate limiting only; anyone who can reach the demo can act
  as the owner. Conscious simplification so a visitor can run the full
  scene without creating an account; a production version would
  authenticate the owner and authorize each action.
- **State in server memory.** Negotiations live in memory; a restart
  clears them, and the oldest sessions are evicted under load. Fine
  for a demo scene, not for real deals.
- **Money as decimal XLM at the edge.** Amounts enter the server as
  decimal XLM and are converted to integer stroops (`bigint`, then
  `i128` in the contract) at one conversion point. Exact for the
  demo's small two-decimal values; a production version would accept
  integer stroops at the API boundary so money never exists as a
  floating-point number.
- **Contract guardrails kept minimal.** The guarantee calculation and
  deadline handling rely on testnet-scale values instead of exhaustive
  overflow/TTL checks; the split calculation already uses checked
  arithmetic. A production contract would check every multiplication
  and bound the deadline against storage TTL.

Close the section with one sentence stating these are conscious
trade-offs to keep the demo simple and runnable end to end, and link
to `docs/known-limitations.md` for the full list. That link is the
single documentation link DB-018 allows; if a Documentation line
already exists, merge instead of adding a second one.

## 2. Full list in docs/known-limitations.md

New file, English, present tense, one subsection per limitation with
three short parts: what it is, why it is acceptable for this demo,
what a production version would do instead. Cover at least:

1. Owner API authentication (rate limit only, no per-action
   authorization, no concurrency lock or idempotency on owner actions —
   parallel calls can open duplicate deals).
2. In-memory negotiation state, restart loss, silent eviction of old
   sessions under load.
3. Money entering as floating-point XLM, single conversion point to
   stroops `bigint`/`i128`, rounding instead of rejection for values
   beyond stroop precision.
4. Contract: guarantee multiplication without checked arithmetic,
   deadline without TTL bound, `buyer == store` and zero deal hash not
   rejected, events missing on some transitions.
5. Relayer fallback may resubmit a transaction whose result is
   unknown.
6. Demo/passkey message translation keyed by exact English sentence
   (the real-assistant flow already translates by code).
7. Component size: the main page and real-assistant panel concentrate
   presentation, rules and network calls; extraction was deliberately
   limited to shared helpers for this version.

Do not list anything that DB-017…DB-021 already fixed. If an item
above was fixed by the time this block runs, drop it and note the
drop in the report.

## Acceptance

- Both READMEs carry the section in the same position, justified,
  mirrored in Portuguese, with no internal block reference and no
  claim that cannot be pointed at the code.
- `docs/known-limitations.md` exists, covers the seven areas, and
  every "production would" line is direction, not a promise.
- No code file changed; diff is documentation only.
- Report back: sections added, line counts, commit hash, and
  confirmation that `main` was pushed. Do not deploy; the owner
  publishes the demo and submits.
