# Project control

DealBond is run with a paper trail from day one. Three folders, three
jobs:

| Folder | What goes in | Naming |
| --- | --- | --- |
| [`requests/`](requests/) | Proposals: what to build, why, scope, acceptance criteria | `DB-001-short-title.md`, sequential |
| [`changes/`](changes/) | Completed steps: what actually landed, when, how it was verified | `0001-short-title.md`, sequential |
| [`decisions/`](decisions/) | Closed decisions with date and rationale, not reopened without a new record | `YYYY-MM-DD-short-title.md` |

Brand assets and logo proposals live in [`brand/`](brand/).

## Conventions

- A proposal is written **before** the work starts and states its
  acceptance criteria. Status lives at the top of the file:
  `proposed`, `approved`, `in progress`, `done`, `dropped`.
- A change record is written **when a step lands**, and says how it was
  verified (tests, demo run, clean clone). Nothing is declared done
  without being run.
- A decision record captures the choice, the alternatives considered and
  the date. Changing a closed decision means writing a new record that
  supersedes the old one.
- Public texts are in English. No secrets, keys or personal data in any
  record.
