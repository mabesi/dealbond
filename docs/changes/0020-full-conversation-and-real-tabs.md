# 0020 — Full negotiation conversation and separate Real assistants tabs

Date: 2026-12-21

During the first real-assistant test (Mia as buyer, Jimmy as store) the
owner saw only the first proposal in the conversation on the page.
Valid proposals were listed, but proposals refused by rule returned an
error without being recorded, and acceptance, receipt and confirmations
existed only as status, not as conversation lines. The owner also asked
to separate key generation and the negotiation into different tabs.

- Server (`start-kit/src/lib/server/dealbond/real.ts`): every
  negotiation now records an ordered `conversation` with each step —
  opening with the spending cap, store joining with its rules, every
  proposal, every proposal refused by rule (`BELOW_STORE_MINIMUM`,
  `ABOVE_SPENDING_CAP`, `DEADLINE_OUT_OF_RULES`), refused acceptance of
  one's own proposal, acceptance, owner approval, owner decline, signed
  receipt, owner confirmation and refund. Refusals still return the same
  clear error codes and never become proposals.
- Shared types (`start-kit/src/lib/dealbond/real.ts`):
  `RealConversationEvent` and `conversation` on the negotiation view, so
  the assistant API and the owner page expose the same full history.
- Page (`RealDealPanel.svelte`): the live conversation renders every
  recorded event in order, proposal by proposal, refusals included.
- Page (`+page.svelte`): Real assistants mode now has two tabs —
  **Assistant keys** for generating and managing connection keys, and
  **Negotiation** for watching the conversation and approving the deal.
  Opening the keys tab still focuses the assistant name field.
- Test (`real-conversation.test.ts`): opening, store rules, both rule
  refusals, a valid proposal, refused self-acceptance and acceptance are
  recorded in order.
- Published by rebuilding the bundle and recreating the container with
  the same limits. Keys and negotiations live in server memory, so the
  restart cleared the assistants created before it; fresh keys are
  generated on the page before the next test.
