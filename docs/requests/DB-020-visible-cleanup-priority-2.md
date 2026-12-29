# DB-020 — Visible clean-code pass, priority 2

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-020-visible-cleanup-priority-2.md`](../changes/DB-020-visible-cleanup-priority-2.md). Four item commits on `main`, pushed to origin; no behavior change, no test edits, no deploy.

Hard deadline context: no code
change is allowed after the hackathon submission closes (December 29,
2026, 17:00 America/Sao_Paulo). This block removes the most visible
duplication in DealBond's own code by mechanical extraction only. The
NearX start-kit template is out of scope and must not be refactored.

Hard limits:

- No behavior change: no timing, copy string, API shape, status code,
  contract code, demo flow, retry count or delay changes. Every
  extracted helper must keep byte-identical output for the same input,
  in both languages where it produces text.
- No deploy, no server access, no publishing. Repository work only.
- Items are independent and ordered. Execute one item at a time, run
  the check suite after each, and commit each item separately. If an
  item cannot be done as pure extraction, skip it, report why, and move
  to the next — never fix forward into new behavior.
- **When finished, commit and push to `main`.** The owner does not push
  manually; a block left only locally is not delivered.

## 1. Shared formatting helpers (simulated × real)

`shortAddress`, `formatClock`, `formatDeadline`, `displayItem` and
`displayReason` are duplicated between the simulated flow
(`src/routes/+page.svelte`) and the real-assistant panel
(`src/lib/components/real/RealDealPanel.svelte`), with `shortAddress`
in a third place as well. Extract one shared module,
`src/lib/dealbond/format.ts`, with a module header comment, and make
every copy import from it. If two copies differ in any detail (null
handling, locale, truncation length), that difference is behavior:
keep both variants as named exports with the difference documented in
a one-line comment, or skip that helper and report it.

## 2. Single transaction-label map

Transaction labels in English and Portuguese are typed twice: the
simulated flow's label map and the real panel's link-label map carry
the same texts. Replace both with one shared map in
`src/lib/dealbond/` (next to `format.ts` or inside it, whichever reads
better), keyed by the same transaction-kind union both flows already
use. Every label string stays byte-identical in both languages. If a
label genuinely differs between flows, keep the difference explicit
in the shared map rather than silently unifying it.

## 3. Shared server helpers and the retry loop

The real and demo negotiation services
(`real-negotiations.ts`, `demo-negotiations.ts`) duplicate small
helpers, and the contract-read retry loop (8 attempts, 2-second delay,
error codes 6 and 11 — named in DB-017) is copied four times. Extract:

- one `retryContractRead` (name it for the domain) in a shared server
  module under `src/lib/server/dealbond/`, with the attempt count,
  delay and retryable codes as named constants imported by all four
  call sites;
- the duplicated pure helpers into the same shared module or a
  sibling, with headers.

Call sites keep their current arguments and error handling; only the
copied body moves.

## 4. Simulated actions as a table

The seven simulated-flow actions in `+page.svelte` repeat the same
~17-line skeleton. The real panel already solved this with a single
`act()` helper; mirror that design: one `actSim` (or table of action
descriptors) so each action declares only what differs — guard, state
transition, message. Guards, ordering, messages and timing stay
exactly as they are. This is the largest item in the block: if the
suite is not green after it, revert this item alone and report; items
1–3 stand on their own commits.

## Acceptance

- `grep -rn "function shortAddress\|function formatClock\|function formatDeadline" src/`
  shows each helper defined exactly once, in the shared module.
- Transaction labels defined in exactly one place; both flows import
  them; no label string changed in either language.
- The retry loop body exists once; four call sites import it; attempt
  count, delay and codes unchanged.
- Simulated actions share one skeleton; no guard, message or timing
  changed.
- `pnpm check` 0 errors, unit tests and Playwright suite green after
  each item; test files untouched except import paths.
- Diff review per item: extraction only, zero user-facing string
  changed.
- Report back item by item: done or skipped with reason, commit hash
  per item, and confirmation that `main` was pushed. Do not deploy;
  the owner publishes the demo and submits.
