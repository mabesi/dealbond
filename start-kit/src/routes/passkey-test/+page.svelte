<!--
 Isolated local passkey test (owner decision, 2026-12-21).

 This route is NOT part of the visitor flow and refuses to run anywhere but
 localhost. It proves, on the owner's own device, that the Start Kit passkey
 can create a disposable testnet smart account, come back after logout, be
 cancelled without effect, and sign the buyer's authorization entry for a
 DealBond `open_deal` whose readable summary is shown before the prompt.

 No relayer: a disposable deployer keypair generated in this browser is
 funded by Friendbot and sources/pays for the deployment over RPC. The
 signed approval entry is never submitted, so no deal opens and no funds move.
-->
<script lang="ts">
    import { onMount } from 'svelte';
    import {
        Address,
        BASE_FEE,
        Contract,
        Keypair,
        TransactionBuilder,
        nativeToScVal,
        xdr,
    } from '@stellar/stellar-sdk';
    import { Api } from '@stellar/stellar-sdk/rpc';
    import { IndexedDBStorage, SmartAccountKit } from 'smart-account-kit';
    import {
        PUBLIC_ACCOUNT_WASM_HASH,
        PUBLIC_NATIVE_TOKEN_CONTRACT,
        PUBLIC_STELLAR_NETWORK_PASSPHRASE,
        PUBLIC_STELLAR_RPC_URL,
        PUBLIC_WEBAUTHN_VERIFIER_ADDRESS,
    } from '$app/env/public';
    import { browser } from '$app/env';
    import { rpc } from '#lib/stellar/rpc.js';
    import { userDismissedPasskey } from '#lib/stellar/smartAccountClient.js';
    import artifacts from '../../../caatinga.artifacts.json';

    const DEALBOND_CONTRACT_ID = artifacts.networks.testnet.contracts.dealbond.contractId;
    const DEPLOYER_STORAGE_KEY = 'dealbond-passkey-test-deployer-secret';

    // The readable summary the owner approves. The signature binds exactly
    // these values: buyer = the passkey smart account, store = destination,
    // amount = 10 XLM, guarantee = 20% locked by the store.
    const ITEM = 'Tactile mechanical keyboard';
    const AMOUNT_XLM = 10;
    const GUARANTEE_XLM = 2;

    let isLocal = $state(browser && ['localhost', '127.0.0.1'].includes(window.location.hostname));
    let username = $state('dealbond-test');
    let busy = $state('');
    let status = $state('Not started.');
    let error = $state('');
    let contractAddress = $state<string | null>(null);
    let credentialId = $state<string | null>(null);
    let deployerAddress = $state('');
    let storeAddress = $state('');
    let signedEntryBytes = $state<number | null>(null);
    let dealHash = $state('');

    let checks = $state({
        created: false,
        returned: false,
        cancelled: false,
        signed: false,
    });

    let kit: SmartAccountKit | null = null;
    let deployer: Keypair | null = null;
    let store: Keypair | null = null;

    function disposableDeployer(): Keypair {
        const saved = localStorage.getItem(DEPLOYER_STORAGE_KEY);
        if (saved) return Keypair.fromSecret(saved);
        const fresh = Keypair.random();
        // Testnet-only, Friendbot-funded, holds nothing of value. Persisted so
        // the same deployer salt is used when the owner comes back to log in.
        localStorage.setItem(DEPLOYER_STORAGE_KEY, fresh.secret());
        return fresh;
    }

    async function fundWithFriendbot(publicKey: string): Promise<void> {
        const res = await fetch(
            `https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`,
        );
        if (!res.ok && res.status !== 400) {
            throw new Error(`Friendbot answered HTTP ${res.status} for ${publicKey}`);
        }
        for (let attempt = 0; attempt < 20; attempt++) {
            try {
                await rpc.getAccount(publicKey);
                return;
            } catch {
                await new Promise((resolve) => setTimeout(resolve, 1500));
            }
        }
        throw new Error(`Account ${publicKey} did not appear after Friendbot funding`);
    }

    function exactError(err: unknown): string {
        if (userDismissedPasskey(err)) {
            return 'Passkey prompt cancelled. Nothing was created, approved or submitted.';
        }
        const name = (err as { name?: string } | null)?.name;
        const message = err instanceof Error ? err.message : String(err);
        return name && name !== 'Error' ? `${name}: ${message}` : message;
    }

    async function run(label: string, action: () => Promise<void>): Promise<void> {
        busy = label;
        error = '';
        try {
            await action();
        } catch (err) {
            error = exactError(err);
            status = `${label} did not complete.`;
            if (userDismissedPasskey(err)) checks.cancelled = true;
        } finally {
            busy = '';
        }
    }

    async function createAccount(): Promise<void> {
        await run('Create account', async () => {
            if (!kit || !deployer) throw new Error('Test client is not ready yet');
            status = 'Funding the disposable deployer with Friendbot…';
            await fundWithFriendbot(deployer.publicKey());
            status = 'Creating the passkey and deploying the smart account (no relayer)…';
            const result = await kit.createWallet('DealBond', username.trim() || 'dealbond-test', {
                autoSubmit: true,
                autoFund: true,
                nativeTokenContract: PUBLIC_NATIVE_TOKEN_CONTRACT,
                forceMethod: 'rpc',
            });
            if (!result.submitResult?.success) {
                throw result.submitResult?.error ?? new Error('Smart account deployment failed');
            }
            contractAddress = result.contractId;
            credentialId = result.credentialId;
            checks.created = true;
            status =
                `Disposable smart account created and funded on testnet. ` +
                `Deployment tx ${result.submitResult.hash}.`;
        });
    }

    async function logout(): Promise<void> {
        await run('Log out', async () => {
            if (!kit) throw new Error('Test client is not ready yet');
            await kit.disconnect();
            contractAddress = null;
            status =
                'Logged out. The passkey and the smart account still exist; log back in with the passkey only.';
        });
    }

    async function login(): Promise<void> {
        await run('Log in', async () => {
            if (!kit) throw new Error('Test client is not ready yet');
            const result = await kit.connectWallet({ prompt: true, fresh: true });
            if (!result) throw new Error('No wallet was connected');
            contractAddress = result.contractId;
            credentialId = result.credentialId;
            if (checks.created) checks.returned = true;
            status = 'Back in with the passkey only. No seed phrase was used.';
        });
    }

    async function sha256Hex(text: string): Promise<string> {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return [...new Uint8Array(digest)]
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('');
    }

    async function signApproval(): Promise<void> {
        await run('Sign approval', async () => {
            if (!kit || !deployer || !store || !contractAddress) {
                throw new Error('Create the account and stay logged in before signing');
            }
            status = 'Funding the disposable store so the simulation can lock its guarantee…';
            await fundWithFriendbot(store.publicKey());

            const deadline = Math.floor(Date.now() / 1000) + 3600;
            const canonical = JSON.stringify({
                item: ITEM,
                amountXlm: AMOUNT_XLM,
                guaranteeXlm: GUARANTEE_XLM,
                buyer: contractAddress,
                store: store.publicKey(),
                deadline,
                token: PUBLIC_NATIVE_TOKEN_CONTRACT,
            });
            dealHash = await sha256Hex(canonical);
            const hashBytes = Uint8Array.from(
                dealHash.match(/.{2}/g)!.map((pair) => parseInt(pair, 16)),
            );

            const source = await rpc.getAccount(deployer.publicKey());
            const transaction = new TransactionBuilder(source, {
                fee: BASE_FEE,
                networkPassphrase: PUBLIC_STELLAR_NETWORK_PASSPHRASE,
            })
                .addOperation(
                    new Contract(DEALBOND_CONTRACT_ID).call(
                        'open_deal',
                        new Address(contractAddress).toScVal(),
                        new Address(store.publicKey()).toScVal(),
                        new Address(PUBLIC_NATIVE_TOKEN_CONTRACT).toScVal(),
                        nativeToScVal(BigInt(AMOUNT_XLM) * 10_000_000n, { type: 'i128' }),
                        nativeToScVal(BigInt(deadline), { type: 'u64' }),
                        xdr.ScVal.scvBytes(hashBytes),
                    ),
                )
                .setTimeout(50)
                .build();

            status = 'Simulating open_deal with exactly the summary above…';
            const simulation = await rpc.simulateTransaction(transaction);
            if (!Api.isSimulationSuccess(simulation) || !simulation.result) {
                throw new Error(`Simulation failed: ${JSON.stringify(simulation).slice(0, 400)}`);
            }
            const buyerEntry = (simulation.result.auth ?? []).find((entry) => {
                const credentials = entry.credentials;
                if (credentials.type === 'sorobanCredentialsSourceAccount') return false;
                const withAddress = credentials as unknown as {
                    address?: xdr.ScAddress;
                    addressV2?: { address: xdr.ScAddress };
                };
                const scAddress = withAddress.addressV2?.address ?? withAddress.address;
                return (
                    scAddress !== undefined &&
                    Address.fromScAddress(scAddress).toString() === contractAddress
                );
            });
            if (!buyerEntry) {
                throw new Error('Simulation returned no authorization entry for the buyer');
            }

            status = 'Summary confirmed on screen. Approve the passkey prompt to sign it…';
            const signed = await kit.signAuthEntry(buyerEntry);
            signedEntryBytes = signed.toXdr().length;
            checks.signed = true;
            status =
                'Approval signed with the passkey and NOT submitted: no deal opened, ' +
                'no funds moved. The signature binds the item hash, 10 XLM, the store ' +
                'destination and the 20% guarantee shown above.';
        });
    }

    onMount(() => {
        isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
        if (!isLocal) return;
        deployer = disposableDeployer();
        store = Keypair.random();
        deployerAddress = deployer.publicKey();
        storeAddress = store.publicKey();
        kit = new SmartAccountKit({
            rpcUrl: PUBLIC_STELLAR_RPC_URL,
            networkPassphrase: PUBLIC_STELLAR_NETWORK_PASSPHRASE,
            accountWasmHash: PUBLIC_ACCOUNT_WASM_HASH,
            webauthnVerifierAddress: PUBLIC_WEBAUTHN_VERIFIER_ADDRESS,
            // No relayerUrl on purpose: the disposable deployer below sources
            // and pays for deployment over RPC.
            deployerSecret: deployer.secret(),
            storage: new IndexedDBStorage(),
            rpName: 'DealBond',
            timeoutInSeconds: 30,
        });
        status = 'Ready. Create the disposable account to start.';
    });
</script>

<main class="mx-auto max-w-3xl space-y-6 p-6">
    <header class="space-y-2">
        <h1 class="text-3xl font-bold">DealBond passkey test</h1>
        <p>
            Isolated local test, testnet only. This page is not part of the visitor flow, uses no
            relayer, and the signed approval is never submitted.
        </p>
    </header>

    {#if !isLocal}
        <section class="card bg-surface-100-900 space-y-2 p-4">
            <h2 class="text-xl font-bold">Local only</h2>
            <p>
                This test only runs on <code>localhost</code>. Run the demo locally and open
                <code>http://localhost:5173/passkey-test</code>.
            </p>
        </section>
    {:else}
        <section class="card bg-surface-100-900 space-y-3 p-4">
            <h2 class="text-xl font-bold">1. Disposable account</h2>
            <p>
                The prompt must say <strong>DealBond</strong>. Nobody will ask for your PIN,
                biometrics or any code: the prompt is your device's, on your screen.
            </p>
            <label class="label">
                <span>Passkey name</span>
                <input class="input" type="text" bind:value={username} />
            </label>
            <div class="flex flex-wrap gap-2">
                <button class="btn preset-filled" onclick={createAccount} disabled={!!busy}>
                    Create account with passkey
                </button>
                <button
                    class="btn preset-tonal"
                    onclick={logout}
                    disabled={!!busy || !contractAddress}
                >
                    Log out
                </button>
                <button class="btn preset-tonal-primary" onclick={login} disabled={!!busy}>
                    Log back in with passkey
                </button>
            </div>
            <p class="text-sm break-all">Disposable deployer: {deployerAddress}</p>
            {#if contractAddress}
                <p class="text-sm break-all">Smart account: {contractAddress}</p>
            {/if}
            {#if credentialId}
                <p class="text-sm break-all">Credential ID: {credentialId}</p>
            {/if}
        </section>

        <section class="card bg-surface-100-900 space-y-3 p-4">
            <h2 class="text-xl font-bold">2. Approval summary</h2>
            <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt class="font-bold">Item</dt>
                <dd>{ITEM}</dd>
                <dt class="font-bold">Amount</dt>
                <dd>{AMOUNT_XLM} XLM (testnet)</dd>
                <dt class="font-bold">Destination (store)</dt>
                <dd class="break-all">{storeAddress}</dd>
                <dt class="font-bold">Store guarantee</dt>
                <dd>{GUARANTEE_XLM} XLM (20% of the amount, locked by the store)</dd>
                <dt class="font-bold">Contract</dt>
                <dd class="break-all">{DEALBOND_CONTRACT_ID}</dd>
            </dl>
            <p>
                Read the summary first, then sign. To test cancellation, start signing and dismiss
                the prompt: nothing may be approved, and the error must say exactly that.
            </p>
            <button
                class="btn preset-filled"
                onclick={signApproval}
                disabled={!!busy || !contractAddress}
            >
                Sign this approval with passkey
            </button>
            {#if dealHash}
                <p class="text-sm break-all">Deal hash of the summary above: {dealHash}</p>
            {/if}
            {#if signedEntryBytes !== null}
                <p class="text-sm">
                    Signed authorization entry: {signedEntryBytes} bytes, kept in this page only.
                </p>
            {/if}
        </section>

        <section class="card bg-surface-100-900 space-y-3 p-4">
            <h2 class="text-xl font-bold">Success criteria</h2>
            <ul class="list-inside list-disc space-y-1">
                <li>
                    {checks.created ? '✅' : '⬜'} Account created with a passkey prompt saying DealBond
                </li>
                <li>
                    {checks.returned ? '✅' : '⬜'} Logged out and back in with the passkey only
                </li>
                <li>
                    {checks.cancelled ? '✅' : '⬜'} A cancelled prompt approved nothing and said so exactly
                </li>
                <li>
                    {checks.signed ? '✅' : '⬜'} Approval signed for exactly the summary shown, never
                    submitted
                </li>
            </ul>
            <p>
                Failure is any of: approval without biometrics/PIN, a prompt with no readable
                summary before it, signed values different from the summary, or an error that does
                not say exactly what happened. Losing this device without a second signer means
                losing this disposable account: there is no recovery screen yet.
            </p>
        </section>

        <section class="card bg-surface-100-900 space-y-2 p-4" aria-live="polite">
            <h2 class="text-xl font-bold">Status</h2>
            <p>{busy ? `${busy}…` : status}</p>
            {#if error}
                <p class="text-error-500">{error}</p>
            {/if}
        </section>
    {/if}
</main>
