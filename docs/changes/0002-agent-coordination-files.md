# 0002 — Agent coordination files (.assistant and AGENTS.md)

- **Date:** 2026-12-21
- **Proposal:** [DB-001](../requests/DB-001-build-dealbond.md)

## What landed

- `.assistant/README.md`: short pointer to the canonical sources
  (project control, active proposal, completed steps, closed
  decisions, brand, roles and rules). A pointer, never an inbox or a
  parallel source of truth.
- `AGENTS.md`: agent roles and coordination rules adapted to this
  project — read order, claiming work, handoffs as numbered proposals,
  owner approval for external operations, immutable change records,
  English-only, testnet-only and no secrets in the repo.
- README repository structure updated to list both files.

## How it was verified

- Repository state read back through the GitHub connector after
  publishing.
- Every path referenced from `.assistant/README.md` and `AGENTS.md`
  exists in the repository.
