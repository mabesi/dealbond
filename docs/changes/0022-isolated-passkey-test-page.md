# 0022 — Isolated local passkey test page

Date: 2026-12-21

Completed step: the owner approved building the isolated local passkey test
page before deciding whether the passkey enters the owner-approval flow.
Nothing was wired into production and the public demo was not touched.

## What is standing

- New route `/passkey-test` in the start kit, outside the visitor flow. It
  refuses to run anywhere but `localhost`/`127.0.0.1`, so even a build that
  contains it cannot expose the test on the public demo.
- The passkey prompt now says **DealBond**: `rpName` in
  `smartAccountClient.ts` and the signup app name no longer carry the
  template's "Dapp Title".
- **No relayer.** The test page builds its own Smart Account Kit client
  without a `relayerUrl`. A disposable deployer keypair generated in the
  browser, funded by Friendbot and persisted in that browser's local storage
  (testnet only, holds nothing of value), sources and pays for the smart
  account deployment over RPC (`forceMethod: 'rpc'`). The relayer key and the
  `/api/send` route are untouched and still waiting on the owner's decision.
- The page walks the owner through the whole test on his own device:
  create a disposable testnet smart account with a passkey, log out, log
  back in with the passkey only, cancel a prompt and read the exact error,
  and sign the buyer's authorization entry for an `open_deal` whose readable
  summary (item, 10 XLM, store destination, 20% store guarantee, contract)
  is shown before the prompt.
- The signed approval entry is **never submitted**: no deal opens and no
  funds move. The signature binds exactly the summary shown, through the
  deal hash of that summary.
- Success and failure criteria are printed on the page, including the
  honest limit: without a second signer there is no recovery screen yet,
  and losing the device means losing this disposable account.

## How it was verified

- `pnpm run build` passes; the built server answers HTTP 200 on
  `/passkey-test` and on `/` locally.
- `pnpm run test:unit` passes (19 tests).
- `pnpm run check` reports only the 8 pre-existing favicon/OG
  `brand-assets` import errors recorded before this step; no new errors.
- The passkey ceremony itself still needs the owner's device: creating the
  credential, returning after logout, cancelling once and signing the
  summary are his clicks, in that order, before any decision to wire the
  passkey into approval.
