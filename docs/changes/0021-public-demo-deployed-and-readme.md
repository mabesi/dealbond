# 0021 — Public demo deployed (DB-008 executed) and README refresh

Date: 2026-12-21

Completed step: DB-008 is executed. The public demo is live at
https://dealbond.mabesi.com.br, and the READMEs now point to it with the
Real assistants mode in the spotlight.

## What is standing

- **Public demo live** at https://dealbond.mabesi.com.br on the VPS,
  serving the tabbed page (explanation, simulation and Real assistants),
  the assistant API with mandatory connection keys and the abuse limits
  prepared in
  [0015](0015-public-demo-preparation.md).
- The demo runs in a container with known resource limits and **without
  a relayer key**: no relayer secret is configured on the server, and the
  disposable demo wallets submit directly to Stellar testnet, which is
  the documented fallback. Testnet only — no real funds, no real keys,
  no personal data on-chain.
- **Real-assistant test on the public demo**, completed on 2026-12-21:
  Jimmy as the store's assistant and Mia as the buyer's assistant ran
  both scenes end to end — delivery confirmed, releasing the escrow and
  returning the store's guarantee, and deadline missed, refunding the
  amount plus the store's 20% guarantee. The full conversation and the
  separate **Assistant keys** / **Negotiation** tabs from
  [0020](0020-full-conversation-and-real-tabs.md) are what the owner
  watched and approved on the page.
- [DB-008](../requests/DB-008-public-demo-deployment.md) is marked as
  executed, with the execution recorded in its claims.
- `README.md` and `README.pt-BR.md` now link the public demo in the
  header navigation, carry a "Live demo" / "Demo ao vivo" section
  highlighting Real assistants (the two tabs, the full conversation and
  the Jimmy × Mia test of 2026-12-21), and record the public demo in
  the current status. The project stays in English, with
  `README.pt-BR.md` as the single exception.

## Notes

- Keys and negotiations live in server memory, so a container restart
  clears the assistants created before it; fresh keys are generated on
  the page before the next test.
- Next step remains polish and a clean-clone check before submitting on
  2026-12-29 before 17:00 (America/Sao_Paulo).
