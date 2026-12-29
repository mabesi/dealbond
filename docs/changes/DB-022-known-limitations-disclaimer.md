# DB-022 — Known limitations: conscious demo trade-offs, documented

Date: December 28, 2026

Implemented DB-022 as specified: documentation only, stating the known
limitations of the current demo as conscious trade-offs. No code, demo,
contract, configuration or deploy change was made. Every statement was
checked against the current code and contract; nothing was presented as
done or scheduled.

## Documentation added

- **READMEs** (`README.md`, `README.pt-BR.md`): added the justified
  `Known limitations` / `Limitações conhecidas` section after the current
  status section and before the running and license sections, mirrored in
  English and Portuguese. It covers the testnet demo boundary, owner API
  without authentication, in-memory state, decimal XLM at the edge, and
  minimal contract guardrails, and closes with the conscious trade-off
  sentence linking `docs/known-limitations.md`. The existing Documentation
  line was merged to include the known-limitations link; the repository
  tree lists the new file.
- **`docs/known-limitations.md`** (new): English present-tense full list
  with one subsection per limitation (what it is, why it is acceptable for
  this demo, what a production version would do instead) covering all
  seven areas: owner API authentication; in-memory state and eviction;
  decimal XLM rounding and single conversion point; minimal contract
  guardrails (unchecked guarantee multiplication, deadline TTL, zero hash
  and same-party opening, missing events on some transitions, checked
  split arithmetic); relayer fallback with unknown result; exact-sentence
  demo/passkey translation; and component size.

No item was dropped: none of the seven areas was fixed by DB-017 through
DB-021.

## Verification (2026-12-28)

- Both READMEs carry the section in the same position, with justified
  prose and mirrored Portuguese; no internal block references were added.
- `docs/known-limitations.md` covers the seven required areas; every
  production statement is direction, not a promise.
- Diff is documentation only (`README.md`, `README.pt-BR.md`,
  `docs/known-limitations.md`, plus the request status and change-record
  bookkeeping).
- Final line counts: `README.md` 343 lines, `README.pt-BR.md` 350 lines,
  `docs/known-limitations.md` 111 lines.
- No deploy, server access, demo publication or code change.
