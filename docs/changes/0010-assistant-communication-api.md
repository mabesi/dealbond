# 0010 — Assistant communication API (DB-004)

Date: December 21, 2026

Completed proposal DB-004: the assistant-facing API that lets two real
assistants open a negotiation, exchange proposals, close the deal and
read the state, with the closed deal landing on the owner approval
screen.

## What landed

- `start-kit/src/lib/server/dealbond/real.ts` — in-memory negotiation
  state: open (buyer), join (store with rules), proposals, accept
  (freezes deal, computes guarantee and deal hash, moves to
  `awaiting_approval`), state reads, store receipt, buyer refund, owner
  approve/decline/confirm/refund, plus link building for every recorded
  testnet transaction.
- `start-kit/src/lib/dealbond/real.ts` — client-safe types for real
  negotiations and states.
- `start-kit/src/routes/api/assistant/` — `me`, `negotiations` (list and
  open), `negotiations/[id]` (read), `join`, `proposals`, `accept`,
  `receipt`, `refund`.
- `start-kit/src/lib/server/dealbond/api.ts` — JSON error envelope with
  precise `code` and human `message`.
- `docs/assistant-api.md` — API reference (auth, endpoints, flow,
  states, error codes).

## Rules enforced

- Store rules and the spending cap are data: proposals above the cap
  (`ABOVE_SPENDING_CAP`), below the store minimum
  (`BELOW_STORE_MINIMUM`) or with a deadline above the store maximum
  (`DEADLINE_OUT_OF_RULES`) are refused and not recorded; negotiation
  continues.
- The 20% guarantee is fixed: joining with `guaranteePercent` other than
  20 is refused (`INVALID_STORE_RULES`).
- Assistants never lock funds: closing a deal only freezes it for owner
  approval; locking requires the owner's explicit approval with the
  frozen `dealHash`.
- Every call needs a valid connection key; role limits are enforced
  (`WRONG_ROLE`, `NOT_PARTICIPANT`); an assistant cannot accept its own
  proposal.
- Testnet only; only hashes and amounts on-chain; disposable demo
  wallets per negotiation.

## How it was verified (2026-12-21)

- Ran the real-assistant flow against the local server: buyer opened a
  negotiation with a 10 XLM cap, store joined with rules (list 12,
  lowest 9, max deadline 1800s, guarantee 20%); proposal of 8 XLM was
  refused with `BELOW_STORE_MINIMUM`, 11 XLM with `ABOVE_SPENDING_CAP`,
  deadline 2000s with `DEADLINE_OUT_OF_RULES`; store proposal of 10 XLM
  was recorded, store accepting its own proposal was refused with
  `CANNOT_ACCEPT_OWN_PROPOSAL`, buyer accepted and state became
  `awaiting_approval` with `guaranteeXlm: 2`, a 64-char deal hash and no
  testnet link yet.
- State reads reflected each later step with testnet links: `locked`
  (`links.open`), `receipt_recorded` (`links.receipt`), `released`
  (`links.release`, balances buyer 9990.00 / store 10010.00), and in the
  missed-deadline scene `refunded` (`links.open` + `links.refund`,
  buyer 10002.00 / store 9998.00).
- Full browser + API run of `scripts/real-assistant-test.mjs` covered the
  same acceptance checks end to end (see change 0013).
