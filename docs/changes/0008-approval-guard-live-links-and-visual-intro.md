# 0008 — Owner approval guard, live transaction links, visual intro tabs

Date: December 21, 2026

Owner-reported correction and follow-ups, all landed and verified the
same day on the local demo server.

## Correction: nothing locks without the owner's explicit approval

The missed-deadline scene now goes through the same steps as the
confirmed-delivery scene up to the lock: assistant conversation,
readable agreement, `Approve and lock` and `Decline`, then the escrow
opened with both locks. Only after the lock does the store fail to
deliver, the deadline expire and the refund return the amount plus the
20% guarantee.

Hardened at both layers:

- **Server (`/api/demo/approve`)** — now requires the request body
  `{ approved: true, scenario, capXlm }` matching the negotiated
  session terms. Missing approval returns `OWNER_APPROVAL_REQUIRED`
  (plain-language message, nothing locked); mismatched terms return
  `APPROVAL_MISMATCH`. The frontend sends the exact terms shown in the
  readable agreement only from the `Approve and lock` button.
- **Screen (`+page.svelte`)** — an `ownerApproved` flag is set only
  after the approve call succeeds and is required by the automatic
  refund timer; `Decline` and a new negotiation reset it. Before
  approval no deal, lock, refund or explorer link exists on screen.
- **Missed scene after approval** — explicitly shows "Escrow locked —
  in this scene the store does not deliver" with the locked amounts
  (buyer amount + 20% store guarantee), then the 20-second demo
  countdown, the automatic refund claim and the refund receipt.

## Live transaction links at every step (both scenes)

The deal card now shows an "On Stellar testnet — live transaction
links" block as soon as the escrow opens. Each following step adds its
own explorer link immediately, without waiting for the final receipt:

- Escrow opened (two locks) — right after the owner approves.
- Store's signed receipt recorded — right after the store delivers.
- Buyer confirmed "received" — payment released — right after the
  buyer confirms.
- Deadline missed — refund with guarantee — right after the claim.

The final receipt keeps its transaction links as well.

## Visual intro separated from the demo in tabs

The page now has two tabs:

- **How it works** (default) — a visual flow diagram of the whole
  journey (assistants negotiate → owner approves → escrow locks payment
  + 20% guarantee → delivery confirmed releases, or deadline missed
  refunds with guarantee), short icon cards for the tools (Stellar
  testnet, Soroban contract, NearX Start Kit, passkey, OpenZeppelin
  relayer), and visual numbered steps for testing both scenes. Short
  English text in plain language.
- **Live demo** — the existing negotiation/approval/receipt flow, with
  a button in the intro tab to open it. Opening `/#demo` goes straight
  to the demo tab.

## How it was verified (all run on 2026-12-21)

- `cargo test --workspace` — 12 contract tests passed (unchanged).
- `pnpm test:unit -- --run` — 3 files, 11 tests passed.
- `pnpm check` — 0 errors, 0 warnings.
- `pnpm test:integration` — 3 Playwright tests passed:
  - landing page: intro tab visible, demo not mixed in; switching to
    the Live demo tab shows the negotiation flow;
  - new `tests/demo-gating.test.ts` (missed scene, mocked API):
    before approval only the negotiate call happens, no deal, no
    refund, no explorer link; Decline locks nothing; the approve call
    carries `{ approved: true, scenario: 'missed', capXlm: 10 }`; the
    open link appears right after approval; the auto-claim only runs
    after approval and shows its refund link;
  - new `tests/demo-gating.test.ts` (delivery scene, mocked API): the
    explorer link count goes 0 → 1 (open) → 2 (receipt) → 3 (release)
    at each step, with the right labels.
- API guard checked against the running server: approve with `{}`
  returned "The owner has to approve the readable agreement before
  anything is locked. Nothing was paid."; mismatched scenario returned
  the terms-mismatch message; claim before any deal returned the
  no-open-deal message — no transaction was sent in any of these cases.
- Real browser click-through on `http://127.0.0.1:5173/` with no
  console errors:
  - intro tab is the default with the flow diagram, tools cards and
    both scene guides; "Open the live demo" switches to `#demo`;
  - missed scene before approval: only `negotiate` called, no deal
    card, no refund receipt, no explorer links, both Approve and
    Decline buttons present; Decline sent no chain call;
  - missed scene after approval: `approve` called, open-escrow link
    shown immediately, locked amounts line visible, 20-second deadline
    counted down, auto-claim ran, refund receipt showed both the
    open-escrow and refund links;
  - delivery scene: open link after approval (1 link), signed-receipt
    link after delivery (2 links), release link after confirmation,
    receipt with all three links.
