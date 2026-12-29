# DB-017 — README refresh and safe clean-code pass

Status: done (2026-12-28)

## Claims

- 2026-12-28 — Implemented, tested and recorded by the implementation agent; see [`docs/changes/DB-017-readme-refresh-and-safe-cleanup.md`](../changes/DB-017-readme-refresh-and-safe-cleanup.md). No production publication; VPS, DNS, Caddy, Hostinger and the public demo were not touched. Repository work only; the owner reviews and publishes.

Scope is deliberately small: documentation truth
plus mechanical, behavior-preserving cleanup in code we added. The NearX
start-kit template is out of scope — do not refactor template files
(`ConnectButtons/*`, `ui/*`, `UserState`, `stellar/*`, `toaster`,
`passkey-test/`, `initialize.js`, tool configs).

Hard limits for this block:

- No behavior change. No timing value, copy string, API shape, status code,
  contract code, or demo flow changes.
- Do not touch the deployed contract, the approval flow, demo route error
  status codes (HTTP 200 on error is current contract with the front end),
  the relayer fallback, i18n dictionaries, or component structure.
- No deploy, no server access, no publishing. Repository work only; the
  owner publishes.
- If any item below turns out to require more than a mechanical edit,
  skip that item and report it instead of improvising.

## 1. README truth (README.md and README.pt-BR.md)

The public demo has run all three flows since December 24, 2026, with the
OpenZeppelin relayer key in the demo server environment. The READMEs still
say the opposite. Apply these four replacements, mirrored in both files.

English (`README.md`):

1. Replace the closing sentence of the DB-014 bullet
   ("The public demo deployment was not touched by DB-014; placing the
   relayer key on the server is the owner's next step.") with:
   "DB-014 was published to the public demo on December 24, 2026: the
   owner placed the OpenZeppelin relayer key in the demo's server
   environment, and the passkey flow now signs and submits to Stellar
   testnet for real, with sponsored fees. Tested and approved in Chrome;
   Firefox offers only a physical security key."
2. Replace "The demo uses disposable testnet wallets generated for each
   negotiation; the passkey approval flow is wired in the repository and
   awaits the owner-approved server publication." with:
   "The demo uses disposable testnet wallets generated for each
   negotiation. All three flows — simulated scene, real assistants and
   passkey approval — are live on the public demo."
3. Replace the closing "Next step: polish, README refresh and clean-clone
   test on December 26–28, then submit on December 29 before 17:00
   (America/Sao_Paulo)." with:
   "Submission to Stellar Hacks: Full Orbit closes December 29, 2026,
   17:00 America/Sao_Paulo."
   Do not claim the submission is done; it is not, as of this block.
4. Where the launch history says the demo started "without a relayer
   key", make the tense explicit: "**without a relayer key** at launch
   (the relayer was added on December 24, 2026 — see DB-014 below)".
   Keep the surrounding sentence otherwise unchanged.

Portuguese (`README.pt-BR.md`), same four points:

1. "O DB-014 foi publicado na demo pública em 24 de dezembro de 2026: o
   dono colocou a chave do relayer da OpenZeppelin no ambiente do
   servidor da demo, e o fluxo com passkey agora assina e envia para a
   testnet da Stellar de verdade, com taxas patrocinadas. Testado e
   aprovado no Chrome; no Firefox só aparece chave de segurança física."
2. "A demo usa carteiras descartáveis da testnet geradas para cada
   negociação. Os três fluxos — cena simulada, assistentes reais e
   aprovação com passkey — estão ao vivo na demo pública."
3. "A submissão ao Stellar Hacks: Full Orbit fecha em 29 de dezembro de
   2026, às 17h de Brasília."
4. "**sem chave de relayer** no lançamento (o relayer entrou em 24 de
   dezembro de 2026 — ver DB-014 abaixo)".

Also add one short demo-only note to both READMEs, in the current-status
area, stating plainly: the owner API has no authentication beyond rate
limiting and all negotiation state is in server memory; both are
demo/testnet-only choices, not a production design. Two sentences maximum,
no new section.

## 2. Remove template residue in our routes/tests

- Delete `start-kit/src/index.test.ts` (template addition test).
- Remove the unused `greeting` return from `start-kit/src/routes/+page.ts`
  (lines 3–7 at audit time). If the file becomes empty of purpose, keep
  whatever SvelteKit requires and nothing more.

## 3. Name the time and retry constants (values unchanged)

In our components only, replace bare numbers with named constants declared
next to the existing pacing constants, same values:

- `500` ms simulated tick → `SIM_TICK_MS` (`+page.svelte`, audit line 173).
- `deadline + 2` claim margin → `CLAIM_MARGIN_SECONDS` (`+page.svelte`,
  audit lines 153 and 168), with a one-line comment saying why the margin
  exists (clock skew between browser and ledger time).
- `1200` ms real-flow polling → `REAL_POLL_MS` (`RealDealPanel.svelte`,
  audit line 259).
- Friendbot retry `20 × 1500` ms and confirmation wait `30 × 1500` ms in
  `PasskeyDealFlow.svelte` (audit lines 203, 294, 431) → named attempt and
  interval constants. The user-facing error text that spells out the total
  wait must keep saying the same total; derive it from the constants if
  that is a one-line change, otherwise leave the text untouched.

Server side, same rule:

- Contract error codes `6` and `11` in the wait-and-retry loops
  (`real-negotiations.ts` audit lines 1122–1139 and 1178–1195;
  `demo-negotiations.ts` audit lines 526–543 and 566–583) → a named constant object, e.g.
  `CONTRACT_ERROR = { DEADLINE_NOT_PASSED: 6, ... }`, using the real
  contract error names from `contracts/dealbond/src/lib.rs`. Add a
  one-line comment at each loop: which error is being waited out and why
  retrying is correct. Do not change loop counts or delays.
- `Retry-After: '120'` duplicated in `api.ts` (audit lines 11 and 70) →
  one named constant.

## 4. Type `busy` as a literal union

`busy: string | null` in `+page.svelte` (line 60), `RealDealPanel.svelte`
(line 23) and `AssistantKeys.svelte` (line 16) becomes a union of the exact
string literals each component assigns and compares. Model:
`PasskeyDealFlow.svelte:58`. In `AssistantKeys`, `busy` mixes `'create'`
with `assistant.id`; keep one state variable but type it as
`'create' | (string & {}) | null` only if a plain union cannot express it,
and add a one-line comment explaining the two domains. No template logic
changes beyond what the compiler requires.

## 5. Keys on unkeyed `{#each}` blocks

Add stable keys using ids or values already available, no new state:
`+page.svelte` audit lines 1661, 1895, 2148, 2705 and
`RealDealPanel.svelte` audit line 1063. If a list has no stable identity,
key by a field combination that is unique per item; if none exists, skip
that list and report it.

## 6. Cache `getContractId()`

`src/lib/server/dealbond/config.ts` (audit lines 20–40) re-reads the
artifact file synchronously on every call, and `toRealView` calls it per
negotiation. Cache the parsed value after the first successful read.
Failed reads must not be cached (a later call may succeed). No other
config behavior changes.

## 7. Module headers and comment standard

Adopt this standard for our code and apply the header part now:

- English comments. Comment why, invariants and traps — never what the
  next line does.
- Server/client TS modules: one `/** ... */` header stating the module's
  responsibility, the state it holds, and who calls it. Models:
  `abuse.ts:1-4`, `rules.ts:1`. Add the missing headers to
  `src/lib/server/dealbond/api.ts`, `real-negotiations.ts` and
  `demo-negotiations.ts`.
- Exported functions with side effects, preconditions or thrown errors get
  a short JSDoc (`@throws` where it throws a typed error). Pure obvious
  functions need none. Do not add `@param` that repeats the type.
- Svelte components we own (`+page.svelte`, `RealDealPanel.svelte`,
  `PasskeyDealFlow.svelte`, `AssistantKeys.svelte`): add a 2–4 line
  `<!-- @component ... -->` header stating what the component owns.
- Remove dated task references in comments (e.g. `DB-004` in
  `real-negotiations.ts` audit line 320); a reference may stay only if it points to a
  decision document.
- No commented-out code, no TODO without owner and deadline.

This item is comments only. If a header cannot be written without
guessing, write only what the code proves.

## Acceptance

- `pnpm check`, `pnpm lint` and the unit tests pass; Playwright suite
  passes unchanged (no test edits except deleting the template test).
- Diff review: every numeric literal replaced keeps its exact value;
  no user-facing string changed except the README sentences above.
- Report back item by item: done, skipped with reason, and the commit
  hash. Do not deploy; the owner reviews and publishes.
