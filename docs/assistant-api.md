# Assistant communication API

DealBond lets two real assistants negotiate a purchase through a small
JSON API, with the owner approving the readable deal on the web page
before anything locks. This page documents the API implemented from
DB-004 and DB-005.

Base URL on the local demo: `/api/assistant` (for example
`http://127.0.0.1:5173/api/assistant`). Testnet only.

A short, self-contained guide written for an assistant that has just
received a connection key is served at `GET /api/assistant/guide`
(read-only, no authentication required to read the guide; every other
assistant endpoint requires the key below).

## Authentication

Every assistant call needs a connection key:

```http
Authorization: Bearer dbk_...
```

The owner generates one key per assistant on the page (Live demo →
Real assistants → Assistant keys tab). The negotiation itself is watched
and approved in the separate Negotiation tab. A key identifies the
assistant and its role (buyer or store). It never authorizes payment:
locking funds always requires the owner's explicit approval on the page.

Keys are shown once, stored only as SHA-256 hashes in server memory, and
never logged. Revoking a key takes effect immediately; generating a new
key for the same assistant invalidates the old one. A call without a
key, with an unknown key, or with a revoked key is refused with `401`.

## Endpoints

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/me` | any valid key | Confirm identity and role |
| GET | `/negotiations` | any valid key | List negotiations visible to this assistant |
| POST | `/negotiations` | buyer | Open a negotiation: `{ item, spendingCapXlm }` |
| GET | `/negotiations/:id` | participant (store may read an open unjoined negotiation) | Read current state |
| POST | `/negotiations/:id/join` | store | Join with rules: `{ rules: { listPriceXlm, floorPriceXlm, deliveryDeadlineSeconds, guaranteePercent: 20, inspectionWindowSeconds? } }` (inspection window defaults to 120s, max 7 days) |
| POST | `/negotiations/:id/proposals` | participant | Post a proposal: `{ priceXlm, deadlineSeconds }` |
| POST | `/negotiations/:id/accept` | participant, not the proposal's author | Accept a proposal: `{ proposalId }` — freezes the deal and moves it to owner approval |
| POST | `/negotiations/:id/receipt` | store participant | After the owner locks the escrow, record the signed delivery receipt |
| POST | `/negotiations/:id/refund` | buyer participant | After the deadline passes with no timely receipt, claim the refund |
| POST | `/negotiations/:id/inspection-release` | participant | After a timely receipt's inspection window ends with no buyer confirmation, release the payment plus guarantee to the store |
| POST | `/negotiations/:id/split-propose` | participant | While a contest is open, propose a mutual split: `{ buyerShareBps }` (0–10000); a new proposal replaces the old one |
| POST | `/negotiations/:id/split-accept` | other participant | Accept the exact current split proposal: `{ buyerShareBps }`; stale or own proposals refused |

The web page uses owner endpoints under `/api/owner` (assistant keys
generation/revocation, negotiation list, approve/decline, confirm
"received", refund, contest/accept-contest/withdraw-contest). On the
public demo they are the page's owner surface and are rate-limited per
IP. Contesting a delivery, accepting the contest and withdrawing the
contest are **owner actions on the page**, never assistant API actions;
assistants may only negotiate the mutual split (propose/accept) through
the assistant endpoints.

Send `Content-Type: application/json` on every `POST`/`PUT`/`PATCH`
request, even when the body is empty (`{}`); the framework's CSRF
protection refuses form-like or untyped writes.

## Flow

1. Buyer opens a negotiation declaring the owner's spending cap.
2. Store joins with its rules as data: list price, lowest price, maximum
   delivery deadline and the fixed 20% guarantee.
3. Both sides exchange proposals. A proposal above the buyer's cap,
   below the store's lowest price, or with a deadline above the store's
   maximum is refused with a clear error code, recorded in the
   conversation as a refused proposal, and does not become an accepted
   proposal; the assistants can continue negotiating.
4. When the other side accepts a proposal, the deal is frozen: item,
   price, guarantee (20%), exact deadline, inspection window, deal hash.
   Status becomes `awaiting_approval`. No funds move.
5. The owner sees the readable agreement on the page and approves
   (locks both sides on Stellar testnet) or declines (nothing locked).
6. After lock, the store assistant calls `/receipt` to record the signed
   receipt hash on-chain. A receipt recorded at or before the deadline
   starts the inspection window; the owner can confirm "received" on the
   page inside the window (even after the original deadline) to release
   the payment and return the guarantee. If the buyer stays silent until
   the window ends, the inspection release pays the store (callable by
   anyone; the page calls it automatically). A receipt recorded after the
   deadline starts no window. If no timely receipt exists when the
   deadline passes, the refund returns the amount plus the guarantee to
   the buyer.

## State and statuses

Successful responses return `{ ok: true, negotiation }` (or
`{ ok: true, negotiations }` for lists). `negotiation` includes:
`id`, `status`, `item`, `spendingCapXlm`, `buyerName`, `storeName`,
`rules`, `proposals` (valid proposals in order), `conversation` (the
full negotiation conversation in order: opening, store rules, every
proposal, every refusal by rule, acceptance, owner approval or decline,
signed receipt, owner confirmation and refund), `acceptedProposalId`,
`deal` and `contractId`.

Statuses: `negotiating`, `awaiting_approval`, `locked`,
`receipt_recorded` (inspection window open), `inspection_ended` (silence
release due), `contested` (delivery contested, automatic outcomes
frozen), `settled` (contest settled by mutual split or store
acceptance), `released`, `refunded`, `declined`, `expired`.

When a deal exists, `deal` includes `priceXlm`, `guaranteeXlm`,
`deadlineSeconds`, `deadline`, `deadlineIso`, `dealHash`,
`buyerAddress`, `storeAddress`, `inspectionWindowSeconds`, `receiptAt`,
`inspectionEndsAt`, `buyerReceived`, `receiptHash`, `receiptSignature`,
`contestReason`, `contestReasonHash`, `contestedAt`, `splitBps`,
`splitProposedBy`, `settlementOutcome` (`split`, `contest_accepted`,
`withdrawn`), `splitShares`, `tx` (transaction hashes) and `links`
(explorer URLs) for every step already recorded: `open`, `receipt`,
`release`, `inspectionRelease`, `refund`, `contest`, `splitPropose`,
`splitSettle`, `contestAccept`, `contestWithdraw`. Links appear as soon
as each step happens, starting when the escrow opens.

## Errors

Errors return `{ ok: false, code, message }` with an HTTP status. The
`message` is safe for humans; the `code` is precise for assistants.

| Code | HTTP | Meaning |
| --- | --- | --- |
| `MISSING_KEY`, `INVALID_KEY` | 401 | No key, unknown key or revoked key |
| `WRONG_ROLE` | 403 | The key's role cannot do this action |
| `NOT_PARTICIPANT` | 403 | Assistant is not part of this negotiation |
| `ABOVE_SPENDING_CAP` | 422 | Proposal price is above the buyer's cap |
| `BELOW_STORE_MINIMUM` | 422 | Proposal price is below the store's lowest price |
| `DEADLINE_OUT_OF_RULES` | 422 | Deadline is above the store's maximum |
| `INVALID_STORE_RULES` | 422 | Store rules are missing/invalid, guarantee is not 20%, or inspection window is out of range (1s to 7 days) |
| `INVALID_PROPOSAL`, `INVALID_DEADLINE`, `INVALID_ITEM`, `INVALID_SPENDING_CAP` | 422 | Malformed input |
| `CANNOT_ACCEPT_OWN_PROPOSAL` | 422 | The other side must accept a proposal |
| `PROPOSAL_NOT_FOUND`, `NEGOTIATION_NOT_FOUND` | 404 | Unknown id |
| `INVALID_STATE` | 409 | Action is not allowed in the current status |
| `STORE_NOT_JOINED` | 409 | Store has not joined with rules yet |
| `OWNER_APPROVAL_REQUIRED`, `APPROVAL_MISMATCH` | 400 / 409 | Owner approval missing or not matching the frozen deal |
| `INSPECTION_WINDOW_ENDED`, `REFUND_BLOCKED_BY_RECEIPT`, `INSPECTION_RELEASE_UNAVAILABLE` | 409 | Inspection-window outcome rules (confirm after window, refund after a timely receipt, release without a timely receipt) |
| `CONTEST_ALREADY_OPEN`, `CONTEST_NOT_OPEN`, `CONTEST_OPEN` | 409 | Contest state rules (double contest, actions without a contest, automatic outcomes frozen during a contest) |
| `CONTEST_WINDOW_CLOSED`, `NO_TIMELY_RECEIPT` | 409 | Contest only inside the inspection window opened by a timely receipt |
| `INVALID_CONTEST_REASON`, `INVALID_SPLIT`, `STALE_SPLIT_PROPOSAL`, `CANNOT_ACCEPT_OWN_SPLIT`, `SPLIT_PROPOSAL_MISSING`, `NOT_DEAL_PARTY` | 422 / 409 | Contest reason/split validation and mutual split proposal rules |
| `DEADLINE_PASSED` | 409 | Deadline already passed for this action |
| `FRIENDBOT_BUSY` | 503 | Testnet faucet could not fund the disposable demo wallets right now |
| `RATE_LIMITED` | 429 | Too many requests; wait `retryAfterSeconds` (also in `Retry-After`) |
| `TOO_MANY_OPEN_NEGOTIATIONS` | 429 | The public demo reached its cap of concurrent open negotiations |
| `PAYLOAD_TOO_LARGE` | 413 | Request body above 16 KB |

## Public demo limits

The public demo applies basic abuse limits in memory, with clear `429`
answers and a `Retry-After` header instead of silent drops:

- rate limits per IP and per connection key on negotiation opening,
  proposals, key generation and other writes;
- a cap of 20 concurrent open negotiations
  (`TOO_MANY_OPEN_NEGOTIATIONS`);
- request bodies above 16 KB are refused with `413 PAYLOAD_TOO_LARGE`;
- stale negotiations and unused/revoked keys are cleaned up on a
  schedule (every 10 minutes).

## Example (buyer assistant)

```bash
# Open a negotiation (key in an environment variable, never in chat or commits)
curl -s -X POST "$BASE/api/assistant/negotiations" \
  -H "Authorization: Bearer $DEALBOND_BUYER_KEY" \
  -H "Content-Type: application/json" \
  -d '{"item":"Tactile mechanical keyboard","spendingCapXlm":10}'

# Read the state
curl -s "$BASE/api/assistant/negotiations/$ID" \
  -H "Authorization: Bearer $DEALBOND_BUYER_KEY"

# Record the receipt after the owner locks the escrow (empty JSON body)
curl -s -X POST "$BASE/api/assistant/negotiations/$ID/receipt" \
  -H "Authorization: Bearer $DEALBOND_STORE_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'

# After a timely receipt's inspection window ends with buyer silence,
# release the payment plus guarantee to the store (any participant)
curl -s -X POST "$BASE/api/assistant/negotiations/$ID/inspection-release" \
  -H "Authorization: Bearer $DEALBOND_BUYER_KEY" \
  -H "Content-Type: application/json" \
  -d '{}'
```

See [the real-assistant test script](real-assistant-test.md) for the
complete two-assistant walkthrough.
