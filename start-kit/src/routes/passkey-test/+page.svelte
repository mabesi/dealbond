<!--
 Isolated local passkey test (owner decision, 2026-12-21; fixes in DB-013).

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
    import { Keypair } from '@stellar/stellar-sdk';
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
    import {
        PASSKEY_TEST_AMOUNT_XLM as AMOUNT_XLM,
        PASSKEY_TEST_DEADLINE_SECONDS as DEADLINE_SECONDS,
        PASSKEY_TEST_GUARANTEE_XLM as GUARANTEE_XLM,
        PASSKEY_TEST_INSPECTION_WINDOW_SECONDS as INSPECTION_WINDOW_SECONDS,
        PASSKEY_TEST_ITEM as ITEM,
        PasskeyTestError,
        deploymentFailureMessage,
        describePasskeyTestError,
        isPasskeyCancellation,
        resolveContextRuleIds,
        simulateAndSignApproval,
        type PasskeyTestAction,
    } from '#lib/stellar/passkeyTest.js';
    import { canonicalPasskeyDeal } from '#lib/dealbond/passkey.js';
    import artifacts from '../../../caatinga.artifacts.json';

    const DEALBOND_CONTRACT_ID = artifacts.networks.testnet.contracts.dealbond.contractId;
    const DEPLOYER_STORAGE_KEY = 'dealbond-passkey-test-deployer-secret';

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

    async function fundWithFriendbot(
        publicKey: string,
        purpose: 'deployer' | 'store',
    ): Promise<void> {
        const outcome =
            purpose === 'deployer'
                ? 'The smart account was not created.'
                : 'The approval was not signed or submitted.';
        const res = await fetch(
            `https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`,
        );
        if (!res.ok && res.status !== 400) {
            throw new PasskeyTestError(
                `Friendbot answered HTTP ${res.status} while funding the disposable ${purpose}. ${outcome}`,
            );
        }
        for (let attempt = 0; attempt < 20; attempt++) {
            try {
                await rpc.getAccount(publicKey);
                return;
            } catch {
                await new Promise((resolve) => setTimeout(resolve, 1500));
            }
        }
        throw new PasskeyTestError(
            `The disposable ${purpose} did not appear on Stellar testnet after Friendbot funding. ${outcome}`,
        );
    }

    async function run(
        action: PasskeyTestAction,
        label: string,
        work: () => Promise<void>,
    ): Promise<void> {
        busy = label;
        error = '';
        try {
            await work();
        } catch (err) {
            error = describePasskeyTestError(err, action);
            status = `${label} did not complete.`;
            if (isPasskeyCancellation(err)) checks.cancelled = true;
        } finally {
            busy = '';
        }
    }

    async function createAccount(): Promise<void> {
        await run('create', 'Create account', async () => {
            if (!kit || !deployer) throw new PasskeyTestError('The test client is not ready yet.');
            status = 'Funding the disposable deployer with Friendbot…';
            await fundWithFriendbot(deployer.publicKey(), 'deployer');
            status = 'Creating the passkey and deploying the smart account (no relayer)…';
            const result = await kit.createWallet('DealBond', username.trim() || 'dealbond-test', {
                autoSubmit: true,
                autoFund: true,
                nativeTokenContract: PUBLIC_NATIVE_TOKEN_CONTRACT,
                forceMethod: 'rpc',
            });
            if (!result.submitResult?.success) {
                throw new PasskeyTestError(deploymentFailureMessage(result.submitResult?.error));
            }
            contractAddress = result.contractId;
            credentialId = result.credentialId;
            if (!result.fundResult?.success) {
                throw new PasskeyTestError(
                    `The smart account was deployed at ${result.contractId}, but Friendbot did not fund it on Stellar testnet. The account cannot pay the 10 XLM deal amount yet.`,
                );
            }
            checks.created = true;
            status =
                `Disposable smart account created and funded on testnet. ` +
                `Deployment tx ${result.submitResult.hash}.`;
        });
    }

    async function logout(): Promise<void> {
        await run('logout', 'Log out', async () => {
            if (!kit) throw new PasskeyTestError('The test client is not ready yet.');
            await kit.disconnect();
            contractAddress = null;
            status =
                'Logged out. The passkey and the smart account still exist; log back in with the passkey only.';
        });
    }

    async function login(): Promise<void> {
        await run('login', 'Log in', async () => {
            if (!kit) throw new PasskeyTestError('The test client is not ready yet.');
            const result = await kit.connectWallet({ prompt: true, fresh: true });
            if (!result) {
                throw new PasskeyTestError(
                    'No existing smart account was found for that passkey. Create the disposable account first.',
                );
            }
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
        await run('sign', 'Sign approval', async () => {
            if (!kit || !deployer || !store || !contractAddress) {
                throw new PasskeyTestError(
                    'Create the disposable account and stay logged in before signing the approval.',
                );
            }
            const activeKit = kit;
            status = 'Funding the disposable store so the simulation can lock its 2 XLM guarantee…';
            await fundWithFriendbot(store.publicKey(), 'store');

            const deadline = Math.floor(Date.now() / 1000) + DEADLINE_SECONDS;
            const canonical = canonicalPasskeyDeal({
                item: ITEM,
                amountXlm: AMOUNT_XLM,
                guaranteeXlm: GUARANTEE_XLM,
                buyer: contractAddress,
                store: store.publicKey(),
                deadline,
                inspectionWindowSeconds: INSPECTION_WINDOW_SECONDS,
                token: PUBLIC_NATIVE_TOKEN_CONTRACT,
            });
            dealHash = await sha256Hex(canonical);
            const hashBytes = Uint8Array.from(
                dealHash.match(/.{2}/g)!.map((pair) => parseInt(pair, 16)),
            );

            const source = await rpc.getAccount(deployer.publicKey());
            const credentials = await activeKit.credentials.getAll();
            const contextRuleIds = resolveContextRuleIds(
                credentials,
                credentialId,
                contractAddress,
            );

            status = 'Simulating open_deal with exactly the summary above…';
            const result = await simulateAndSignApproval({
                source,
                buyerAddress: contractAddress,
                storeAddress: store.publicKey(),
                tokenContractId: PUBLIC_NATIVE_TOKEN_CONTRACT,
                contractId: DEALBOND_CONTRACT_ID,
                amountXlm: AMOUNT_XLM,
                deadline,
                inspectionWindowSeconds: INSPECTION_WINDOW_SECONDS,
                dealHash: hashBytes,
                networkPassphrase: PUBLIC_STELLAR_NETWORK_PASSPHRASE,
                contextRuleIds,
                simulate: (transaction) => rpc.simulateTransaction(transaction),
                signAuthEntry: (entry, options) => activeKit.signAuthEntry(entry, options),
                onReadyToSign: () => {
                    status = 'Summary confirmed on screen. Approve the passkey prompt to sign it…';
                },
            });
            signedEntryBytes = result.signedEntryBytes;
            checks.signed = true;
            status =
                'Approval signed with the passkey and NOT submitted: no deal opened, ' +
                'no funds moved. The signature binds the item, 10 XLM, the store ' +
                'destination, the deadline, the inspection window and the 20% guarantee shown above.';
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

<main class="min-h-screen bg-[#FAF7F2] px-4 py-6 text-[#1F1A17]" style="background-image: none">
    <div class="mx-auto max-w-3xl space-y-6">
        <header class="space-y-2">
            <h1 class="text-3xl font-bold text-stone-900">DealBond passkey test</h1>
            <p class="text-stone-700">
                Isolated local test, testnet only. This page is not part of the visitor flow, uses
                no relayer, and the signed approval is never submitted.
            </p>
        </header>

        <section
            class="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950"
            aria-label="Browser note"
        >
            <h2 class="text-base font-bold text-sky-950">Browser note</h2>
            <p class="mt-1">
                Chrome is the supported browser for a device passkey and QR code sign-in. Firefox
                asks for a physical security key on this page instead of a device passkey or QR.
            </p>
        </section>

        {#if !isLocal}
            <section
                class="rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-sm"
            >
                <h2 class="text-xl font-bold text-stone-900">Local only</h2>
                <p class="mt-2 text-stone-700">
                    This test only runs on <code class="rounded bg-stone-100 px-1 text-stone-900">
                        localhost
                    </code>. Run the demo locally and open
                    <code class="rounded bg-stone-100 px-1 text-stone-900">
                        http://localhost:5173/passkey-test
                    </code>.
                </p>
            </section>
        {:else}
            <section
                class="rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-sm"
            >
                <h2 class="text-xl font-bold text-stone-900">1. Disposable account</h2>
                <p class="mt-2 text-stone-700">
                    The prompt must say <strong class="text-stone-900">DealBond</strong>. Nobody
                    will ask for your PIN, biometrics or any code: the prompt is your device's, on
                    your screen.
                </p>
                <label class="mt-4 block">
                    <span class="block text-sm font-semibold text-stone-700">Passkey name</span>
                    <input
                        class="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#B3141F] focus:ring-[#B3141F]"
                        type="text"
                        bind:value={username}
                    />
                </label>
                <div class="mt-4 flex flex-wrap gap-2">
                    <button
                        type="button"
                        class="rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                        onclick={createAccount}
                        disabled={!!busy}
                    >
                        Create account with passkey
                    </button>
                    <button
                        type="button"
                        class="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                        onclick={logout}
                        disabled={!!busy || !contractAddress}
                    >
                        Log out
                    </button>
                    <button
                        type="button"
                        class="rounded-xl border border-[#B3141F]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#B3141F] transition hover:bg-[#B3141F]/5 disabled:opacity-60"
                        onclick={login}
                        disabled={!!busy}
                    >
                        Log back in with passkey
                    </button>
                </div>
                <p class="mt-4 text-sm break-all text-stone-600">
                    Disposable deployer: <span class="font-mono text-stone-900">
                        {deployerAddress}
                    </span>
                </p>
                {#if contractAddress}
                    <p class="mt-1 text-sm break-all text-stone-600">
                        Smart account: <span class="font-mono text-stone-900">
                            {contractAddress}
                        </span>
                    </p>
                {/if}
                {#if credentialId}
                    <p class="mt-1 text-sm break-all text-stone-600">
                        Credential ID: <span class="font-mono text-stone-900">{credentialId}</span>
                    </p>
                {/if}
            </section>

            <section
                class="rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-sm"
            >
                <h2 class="text-xl font-bold text-stone-900">2. Approval summary</h2>
                <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt class="font-bold text-stone-600">Item</dt>
                    <dd class="text-stone-900">{ITEM}</dd>
                    <dt class="font-bold text-stone-600">Amount</dt>
                    <dd class="text-stone-900">{AMOUNT_XLM} XLM (testnet)</dd>
                    <dt class="font-bold text-stone-600">Destination (store)</dt>
                    <dd class="break-all font-mono text-stone-900">{storeAddress}</dd>
                    <dt class="font-bold text-stone-600">Delivery deadline</dt>
                    <dd class="text-stone-900">1 hour after you click Sign</dd>
                    <dt class="font-bold text-stone-600">Inspection window</dt>
                    <dd class="text-stone-900">
                        {INSPECTION_WINDOW_SECONDS / 60} minutes after a timely receipt
                    </dd>
                    <dt class="font-bold text-stone-600">Store guarantee</dt>
                    <dd class="text-stone-900">
                        {GUARANTEE_XLM} XLM (20% of the amount, locked by the store)
                    </dd>
                    <dt class="font-bold text-stone-600">Contract</dt>
                    <dd class="break-all font-mono text-stone-900">{DEALBOND_CONTRACT_ID}</dd>
                </dl>
                <p class="mt-4 text-sm text-stone-700">
                    Read the summary first, then sign. To test cancellation, start signing and
                    dismiss the prompt: nothing may be approved, and the error must say exactly
                    that.
                </p>
                <button
                    type="button"
                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                    onclick={signApproval}
                    disabled={!!busy || !contractAddress}
                >
                    Sign this approval with passkey
                </button>
                {#if dealHash}
                    <p class="mt-3 text-sm break-all text-stone-600">
                        Deal hash of the summary above:
                        <span class="font-mono text-stone-900">{dealHash}</span>
                    </p>
                {/if}
                {#if signedEntryBytes !== null}
                    <p class="mt-2 text-sm text-stone-700">
                        Signed authorization entry: {signedEntryBytes} bytes, kept in this page only.
                    </p>
                {/if}
            </section>

            <section
                class="rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-sm"
            >
                <h2 class="text-xl font-bold text-stone-900">Success criteria</h2>
                <ul class="mt-3 list-inside list-disc space-y-1 text-sm text-stone-700">
                    <li>
                        {checks.created ? '✅' : '⬜'} Account created with a passkey prompt saying DealBond
                    </li>
                    <li>
                        {checks.returned ? '✅' : '⬜'} Logged out and back in with the passkey only
                    </li>
                    <li>
                        {checks.cancelled ? '✅' : '⬜'} A cancelled prompt approved nothing and said
                        so exactly
                    </li>
                    <li>
                        {checks.signed ? '✅' : '⬜'} Approval signed for exactly the summary shown, never
                        submitted
                    </li>
                </ul>
                <p class="mt-3 text-sm text-stone-600">
                    Failure is any of: approval without biometrics/PIN, a prompt with no readable
                    summary before it, signed values different from the summary, or an error that
                    does not say exactly what happened. Losing this device without a second signer
                    means losing this disposable account: there is no recovery screen yet.
                </p>
            </section>

            <section
                class="rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-sm"
                aria-live="polite"
            >
                <h2 class="text-xl font-bold text-stone-900">Status</h2>
                <p class="mt-2 text-sm text-stone-700">{busy ? `${busy}…` : status}</p>
                {#if error}
                    <p
                        role="alert"
                        class="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
                    >
                        {error}
                    </p>
                {/if}
            </section>
        {/if}
    </div>
</main>
