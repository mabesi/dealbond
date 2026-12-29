# Known limitations

DealBond is a testnet demo built for the Stellar Hacks: Full Orbit submission.
The limitations below are conscious trade-offs that keep the demo simple and
runnable end to end; they are documented here so readers can tell a deliberate
choice from an oversight.

## 1. Owner API authentication

**What it is.** The demo's owner endpoints rely only on per-IP rate limiting.
There is no account login, no per-action authorization, and no concurrency lock
or idempotency key on owner actions, so anyone who can reach the demo can act as
the owner and parallel calls can open duplicate deals.

**Why it is acceptable for this demo.** A visitor can run the full scene
without creating an account, and the demo uses only disposable testnet wallets
and testnet funds.

**What a production version would do instead.** It would authenticate the owner,
authorize each action against that owner's session, and serialize or make owner
actions idempotent so concurrent requests cannot duplicate a deal.

## 2. In-memory negotiation state

**What it is.** Negotiations and demo sessions live in server memory. A server
restart clears them, and the oldest sessions are evicted silently under load
(the maps keep a fixed number of entries).

**Why it is acceptable for this demo.** The demo is a short interactive scene,
not a durable workspace, and disposable testnet wallets are generated per
negotiation.

**What a production version would do instead.** It would persist negotiation
state in a durable store, make expiry explicit, and return a clear response
when a state was evicted or expired.

## 3. Money as decimal XLM at the edge

**What it is.** Amounts enter the server as decimal XLM and are converted to
integer stroops (`bigint`, sent as `i128` to the contract) through one
conversion helper. The conversion rounds values beyond stroop precision instead
of rejecting them.

**Why it is acceptable for this demo.** The demo uses small two-decimal XLM
values where the conversion is exact, and the fixed passkey summary amount is
derived from its XLM constant.

**What a production version would do instead.** It would accept integer stroops
at the API boundary (or a decimal string parsed exactly) so money never exists
as a floating-point number, and it would reject values that cannot be
represented exactly.

## 4. Contract guardrails kept minimal

**What it is.** The contract computes the guarantee with unchecked
multiplication (`amount * GUARANTEE_BPS / BPS_DENOMINATOR`), does not bound the
deadline against storage TTL, does not reject `buyer == store` or a zero deal
hash at opening, and does not emit events on every transition (for example,
opening, confirmation and refund emit none). The split calculation already uses
checked arithmetic.

**Why it is acceptable for this demo.** The demo uses testnet-scale amounts and
short deadlines, and the contract is deployed only on Stellar testnet.

**What a production version would do instead.** It would check every
multiplication for overflow, bound the deadline against storage TTL, validate
distinct buyer and store addresses and a non-zero deal hash at opening, and emit
events for every state transition.

## 5. Relayer fallback may resubmit with unknown result

**What it is.** When the relayer request fails, returns no confirmed hash, or
reports a failed sponsored submission, the server falls back to submitting the
same signed transaction directly. If the relayer's result is unknown (for
example after a timeout), that fallback can resubmit a transaction whose
outcome was not observed.

**Why it is acceptable for this demo.** The demo uses testnet transactions and
the fallback keeps the scene runnable when the relayer is unavailable.

**What a production version would do instead.** It would reconcile the
transaction hash and network status before retrying, and use an idempotent
submission or outbox flow instead of blindly falling back.

## 6. Demo and passkey translation keyed by exact English sentence

**What it is.** Demo and passkey error translations live in dictionaries keyed
by the exact English sentence (with some regex matches for dynamic passkey
messages). The real-assistant flow already translates by stable error code.

**Why it is acceptable for this demo.** The message strings are short and
stable, and the translated output is plain language for visitors.

**What a production version would do instead.** It would key every message by a
stable error code or message id in every flow, so wording changes cannot silently
drop a translation.

## 7. Component size

**What it is.** The main page (`+page.svelte`) and the real-assistant panel
(`RealDealPanel.svelte`) concentrate presentation, rules and network calls in
large components. Extraction was deliberately limited to shared helpers and
action tables for this version.

**Why it is acceptable for this demo.** The current structure keeps the demo
easy to run and review end to end, and shared formatting, labels, helpers and
action descriptors were extracted where duplication was most visible.

**What a production version would do instead.** It would split the screens into
smaller components and separate the presentation, rule evaluation and network
state into dedicated modules.
