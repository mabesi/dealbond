<!-- @component
     Passkey approval flow: owns the disposable smart account, passkey signing
     and relayer submission state for the third demo flow.
-->
<script lang="ts">
    import { onMount } from 'svelte';
    import { Keypair, scValToNative } from '@stellar/stellar-sdk';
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
    import { isPt, t } from '#lib/i18n/lang.svelte.js';
    import { translatePasskeyMessage, translateRelayerError } from '#lib/i18n/passkey.js';
    import {
        PASSKEY_DEAL_AMOUNT_XLM,
        PASSKEY_DEAL_DEADLINE_SECONDS,
        PASSKEY_DEAL_GUARANTEE_XLM,
        PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
        PASSKEY_DEAL_ITEM,
        canonicalPasskeyDeal,
    } from '#lib/dealbond/passkey.js';
    import {
        PasskeyTestError,
        deploymentFailureMessage,
        describePasskeyTestError,
        resolveContextRuleIds,
        type PasskeyTestAction,
    } from '#lib/stellar/passkeyTest.js';
    import { RelayerRequestError, buildSignedPasskeyApproval } from '#lib/dealbond/passkeyFlow.js';
    import artifacts from '../../../caatinga.artifacts.json';

    const DEALBOND_CONTRACT_ID = artifacts.networks.testnet.contracts.dealbond.contractId;
    const DEPLOYER_STORAGE_KEY = 'dealbond-passkey-test-deployer-secret';
    const EXPLORER_TX = 'https://stellar.expert/explorer/testnet/tx';
    const FRIENDBOT_ATTEMPTS = 20;
    const FRIENDBOT_INTERVAL_MS = 1500;
    const CONFIRMATION_ATTEMPTS = 30;
    const CONFIRMATION_INTERVAL_MS = 1500;

    type StatusKey =
        | 'ready'
        | 'fundingDeployer'
        | 'deploying'
        | 'created'
        | 'loggedOut'
        | 'loggingIn'
        | 'loggedIn'
        | 'fundingStore'
        | 'simulating'
        | 'prompt'
        | 'signedOnly'
        | 'submitting'
        | 'confirming'
        | 'opened'
        | 'error';

    let relayerConfigured = $state<boolean | null>(null);
    let relayerStatusError = $state<string | null>(null);
    let username = $state('dealbond-demo');
    let busy = $state<PasskeyTestAction | null>(null);
    let statusKey = $state<StatusKey>('ready');
    let error = $state('');
    let errorCode = $state<string | null>(null);
    let contractAddress = $state<string | null>(null);
    let credentialId = $state<string | null>(null);
    let deployerAddress = $state('');
    let storeAddress = $state('');
    let signedEntryBytes = $state<number | null>(null);
    let dealHash = $state('');
    let txHash = $state<string | null>(null);
    let dealId = $state<string | null>(null);
    let dealOpened = $state(false);

    let kit: SmartAccountKit | null = null;
    let deployer: Keypair | null = null;
    let store: Keypair | null = null;

    function statusMessage(): string {
        switch (statusKey) {
            case 'ready':
                return t(
                    'Ready. Create the disposable passkey account or log back in with it.',
                    'Pronto. Crie a conta descartável com passkey ou entre novamente com ela.',
                );
            case 'fundingDeployer':
                return t(
                    'Funding the disposable deployer with Friendbot…',
                    'Financiando o deployer descartável com a Friendbot…',
                );
            case 'deploying':
                return t(
                    'Creating the passkey and deploying the smart account…',
                    'Criando a passkey e publicando a smart account…',
                );
            case 'created':
                return t(
                    'Disposable smart account created and funded on testnet.',
                    'Smart account descartável criada e financiada na testnet.',
                );
            case 'loggedOut':
                return t(
                    'Logged out. The passkey and the smart account still exist; log back in with the passkey only.',
                    'Desconectado. A passkey e a smart account continuam existindo; entre novamente só com a passkey.',
                );
            case 'loggingIn':
                return t(
                    'Waiting for the passkey to log back in…',
                    'Aguardando a passkey para entrar novamente…',
                );
            case 'loggedIn':
                return t(
                    'Back in with the passkey only. No seed phrase was used.',
                    'De volta só com a passkey. Nenhuma frase semente foi usada.',
                );
            case 'fundingStore':
                return t(
                    'Funding the disposable store so the deal can lock its 2 XLM guarantee…',
                    'Financiando a loja descartável para o acordo travar sua garantia de 2 XLM…',
                );
            case 'simulating':
                return t(
                    'Simulating open_deal with exactly the summary above…',
                    'Simulando open_deal exatamente com o resumo acima…',
                );
            case 'prompt':
                return t(
                    'Summary confirmed on screen. Approve the passkey prompt to sign it…',
                    'Resumo confirmado na tela. Aprove o prompt de passkey para assinar…',
                );
            case 'signedOnly':
                return relayerStatusError
                    ? t(
                          'Approval signed with the passkey. The relayer status could not be confirmed, so nothing was submitted and no deal opened.',
                          'Aprovação assinada com a passkey. O status da relayer não pôde ser confirmado, então nada foi enviado e nenhum acordo foi aberto.',
                      )
                    : t(
                          'Approval signed with the passkey. The relayer is not configured on this server, so nothing was submitted and no deal opened.',
                          'Aprovação assinada com a passkey. A relayer não está configurada neste servidor, então nada foi enviado e nenhum acordo foi aberto.',
                      );
            case 'submitting':
                return t(
                    'Submitting the signed approval through the OpenZeppelin relayer…',
                    'Enviando a aprovação assinada pela relayer OpenZeppelin…',
                );
            case 'confirming':
                return t(
                    'Relayer accepted the approval. Waiting for Stellar testnet to confirm the transaction…',
                    'A relayer aceitou a aprovação. Aguardando a testnet Stellar confirmar a transação…',
                );
            case 'opened':
                return t('Deal opened on Stellar testnet.', 'Acordo aberto na testnet Stellar.');
            case 'error':
                return t('The last action did not complete.', 'A última ação não foi concluída.');
        }
    }

    function displayError(): string {
        if (!error) return '';
        if (!isPt()) return error;
        return errorCode ? translateRelayerError(errorCode, error) : translatePasskeyMessage(error);
    }

    function disposableDeployer(): Keypair {
        const saved = localStorage.getItem(DEPLOYER_STORAGE_KEY);
        if (saved) return Keypair.fromSecret(saved);
        const fresh = Keypair.random();
        localStorage.setItem(DEPLOYER_STORAGE_KEY, fresh.secret());
        return fresh;
    }

    async function checkRelayer(): Promise<void> {
        try {
            const res = await fetch('/api/send');
            const payload = await res.json().catch(() => null);
            if (!res.ok || !payload || typeof payload.configured !== 'boolean') {
                relayerConfigured = false;
                relayerStatusError =
                    'Could not check whether the relayer is configured. Nothing will be submitted until the server answers.';
                return;
            }
            relayerConfigured = payload.configured;
        } catch {
            relayerConfigured = false;
            relayerStatusError =
                'Could not check whether the relayer is configured. Nothing will be submitted until the server answers.';
        }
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
        for (let attempt = 0; attempt < FRIENDBOT_ATTEMPTS; attempt++) {
            try {
                await rpc.getAccount(publicKey);
                return;
            } catch {
                await new Promise((resolve) => setTimeout(resolve, FRIENDBOT_INTERVAL_MS));
            }
        }
        throw new PasskeyTestError(
            `The disposable ${purpose} did not appear on Stellar testnet after Friendbot funding. ${outcome}`,
        );
    }

    async function run(action: PasskeyTestAction, work: () => Promise<void>): Promise<void> {
        busy = action;
        error = '';
        errorCode = null;
        try {
            await work();
        } catch (err) {
            if (err instanceof RelayerRequestError) {
                errorCode = err.code;
                error = err.message;
            } else {
                error = describePasskeyTestError(err, action);
            }
            statusKey = 'error';
        } finally {
            busy = null;
        }
    }

    async function createAccount(): Promise<void> {
        await run('create', async () => {
            if (!kit || !deployer) throw new PasskeyTestError('The test client is not ready yet.');
            statusKey = 'fundingDeployer';
            await fundWithFriendbot(deployer.publicKey(), 'deployer');
            statusKey = 'deploying';
            const result = await kit.createWallet('DealBond', username.trim() || 'dealbond-demo', {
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
            statusKey = 'created';
        });
    }

    async function logout(): Promise<void> {
        await run('logout', async () => {
            if (!kit) throw new PasskeyTestError('The test client is not ready yet.');
            await kit.disconnect();
            contractAddress = null;
            statusKey = 'loggedOut';
        });
    }

    async function login(): Promise<void> {
        await run('login', async () => {
            if (!kit) throw new PasskeyTestError('The test client is not ready yet.');
            statusKey = 'loggingIn';
            const result = await kit.connectWallet({ prompt: true, fresh: true });
            if (!result) {
                throw new PasskeyTestError(
                    'No existing smart account was found for that passkey. Create the disposable passkey account first.',
                );
            }
            contractAddress = result.contractId;
            credentialId = result.credentialId;
            statusKey = 'loggedIn';
        });
    }

    async function sha256Hex(text: string): Promise<string> {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return [...new Uint8Array(digest)]
            .map((byte) => byte.toString(16).padStart(2, '0'))
            .join('');
    }

    async function waitForTransaction(hash: string): Promise<'SUCCESS' | 'FAILED' | 'TIMEOUT'> {
        for (let attempt = 0; attempt < CONFIRMATION_ATTEMPTS; attempt++) {
            try {
                const result = await rpc.getTransaction(hash);
                if (result.status === 'SUCCESS') {
                    const withReturn = result as unknown as { returnValue?: unknown };
                    if (withReturn.returnValue !== undefined) {
                        try {
                            const native = scValToNative(withReturn.returnValue as never);
                            if (typeof native === 'bigint' || typeof native === 'number') {
                                dealId = String(native);
                            }
                        } catch {
                            // Deal id is optional; the confirmed transaction link is enough.
                        }
                    }
                    return 'SUCCESS';
                }
                if (result.status === 'FAILED') return 'FAILED';
            } catch {
                // keep polling
            }
            await new Promise((resolve) => setTimeout(resolve, CONFIRMATION_INTERVAL_MS));
        }
        return 'TIMEOUT';
    }

    async function approveDeal(): Promise<void> {
        await run('sign', async () => {
            if (!kit || !deployer || !store || !contractAddress) {
                throw new PasskeyTestError(
                    'Create the disposable passkey account and stay logged in before approving the deal.',
                );
            }
            const activeKit = kit;
            txHash = null;
            dealId = null;
            dealOpened = false;
            signedEntryBytes = null;

            statusKey = 'fundingStore';
            await fundWithFriendbot(store.publicKey(), 'store');

            const deadline = Math.floor(Date.now() / 1000) + PASSKEY_DEAL_DEADLINE_SECONDS;
            const canonical = canonicalPasskeyDeal({
                item: PASSKEY_DEAL_ITEM,
                amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
                guaranteeXlm: PASSKEY_DEAL_GUARANTEE_XLM,
                buyer: contractAddress,
                store: store.publicKey(),
                deadline,
                inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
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
            const latest = await rpc.getLatestLedger();

            statusKey = 'simulating';
            const payload = await buildSignedPasskeyApproval({
                source,
                buyerAddress: contractAddress,
                storeAddress: store.publicKey(),
                storeSigner: store,
                tokenContractId: PUBLIC_NATIVE_TOKEN_CONTRACT,
                contractId: DEALBOND_CONTRACT_ID,
                deadline,
                inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
                dealHash: hashBytes,
                networkPassphrase: PUBLIC_STELLAR_NETWORK_PASSPHRASE,
                contextRuleIds,
                validUntilLedger: latest.sequence + 100,
                simulate: (transaction) => rpc.simulateTransaction(transaction),
                signBuyerAuthEntry: (entry, options) => activeKit.signAuthEntry(entry, options),
                onReadyToSign: () => {
                    statusKey = 'prompt';
                },
            });
            signedEntryBytes = payload.signedEntryBytes;

            if (relayerConfigured !== true) {
                statusKey = 'signedOnly';
                return;
            }

            statusKey = 'submitting';
            let res: Response;
            try {
                res = await fetch('/api/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ func: payload.func, auth: payload.auth }),
                });
            } catch {
                throw new PasskeyTestError(
                    'Could not reach the DealBond server to submit the approval. Nothing was submitted; check the connection and try again.',
                );
            }
            const responseBody = await res.json().catch(() => null);
            if (!res.ok || responseBody?.success !== true) {
                const code =
                    typeof responseBody?.code === 'string' ? responseBody.code : 'RELAYER_REJECTED';
                const message =
                    typeof responseBody?.message === 'string'
                        ? responseBody.message
                        : 'The OpenZeppelin relayer rejected the approval. Nothing was submitted.';
                throw new RelayerRequestError(code, message);
            }
            const hash = responseBody?.data?.hash ?? responseBody?.hash;
            if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash)) {
                throw new RelayerRequestError(
                    'RELAYER_REJECTED',
                    'The OpenZeppelin relayer answered without a valid transaction hash. Nothing was submitted.',
                );
            }
            txHash = hash;
            statusKey = 'confirming';
            const status = await waitForTransaction(hash);
            if (status === 'SUCCESS') {
                dealOpened = true;
                statusKey = 'opened';
                return;
            }
            if (status === 'FAILED') {
                throw new PasskeyTestError(
                    'The approval was submitted to Stellar testnet but the transaction failed on-chain. No deal opened.',
                );
            }
            throw new PasskeyTestError(
                `The relayer accepted the approval, but Stellar testnet did not confirm it within ${(CONFIRMATION_ATTEMPTS * CONFIRMATION_INTERVAL_MS) / 1000} seconds. Check the transaction link before trying again.`,
            );
        });
    }

    onMount(() => {
        if (!browser) return;
        void checkRelayer();
        deployer = disposableDeployer();
        store = Keypair.random();
        deployerAddress = deployer.publicKey();
        storeAddress = store.publicKey();
        kit = new SmartAccountKit({
            rpcUrl: PUBLIC_STELLAR_RPC_URL,
            networkPassphrase: PUBLIC_STELLAR_NETWORK_PASSPHRASE,
            accountWasmHash: PUBLIC_ACCOUNT_WASM_HASH,
            webauthnVerifierAddress: PUBLIC_WEBAUTHN_VERIFIER_ADDRESS,
            deployerSecret: deployer.secret(),
            storage: new IndexedDBStorage(),
            rpName: 'DealBond',
            timeoutInSeconds: 30,
        });
        statusKey = 'ready';
    });
</script>

<div class="space-y-6">
    {#if relayerStatusError}
        <div
            role="alert"
            class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm"
        >
            {isPt() ? translatePasskeyMessage(relayerStatusError) : relayerStatusError}
        </div>
    {:else if relayerConfigured === false}
        <div
            role="status"
            class="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950 shadow-sm"
        >
            <p class="font-bold">
                {t('Relayer not configured', 'Relayer não configurada')}
            </p>
            <p class="mt-1">
                {t(
                    'The OpenZeppelin relayer key is not set on this server. You can create the disposable passkey account and sign the approval with your device passkey, but the flow stops at the signature: nothing is submitted and no deal opens.',
                    'A chave da relayer OpenZeppelin não está configurada neste servidor. Você pode criar a conta descartável com passkey e assinar a aprovação com a passkey do dispositivo, mas o fluxo para na assinatura: nada é enviado e nenhum acordo é aberto.',
                )}
            </p>
        </div>
    {:else if relayerConfigured === true}
        <div
            role="status"
            class="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-950 shadow-sm"
        >
            <p class="font-bold">
                {t('OpenZeppelin relayer configured', 'Relayer OpenZeppelin configurada')}
            </p>
            <p class="mt-1">
                {t(
                    'The signed approval will be submitted to Stellar testnet through the OpenZeppelin relayer.',
                    'A aprovação assinada será enviada à testnet Stellar pela relayer OpenZeppelin.',
                )}
            </p>
        </div>
    {:else}
        <div
            role="status"
            class="rounded-2xl border border-stone-200 bg-white px-5 py-4 text-sm text-stone-600 shadow-sm"
        >
            {t(
                'Checking whether the OpenZeppelin relayer is configured…',
                'Verificando se a relayer OpenZeppelin está configurada…',
            )}
        </div>
    {/if}

    <div class="grid gap-6 lg:grid-cols-2">
        <section class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 class="text-lg font-bold text-stone-900">
                {t('1. Disposable passkey account', '1. Conta descartável com passkey')}
            </h2>
            <p class="mt-1 text-sm text-stone-600">
                {t(
                    'The passkey prompt must say DealBond. Nobody will ask for your PIN, biometrics or any code: the prompt is your device’s, on your screen.',
                    'O prompt de passkey deve dizer DealBond. Ninguém vai pedir seu PIN, biometria ou código: o prompt é do seu dispositivo, na sua tela.',
                )}
            </p>
            <p
                class="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-950"
            >
                {t(
                    'Browser note: use Chrome for a device passkey or QR code sign-in. Firefox asks for a physical security key.',
                    'Aviso de navegador: use o Chrome para passkey de dispositivo ou código QR. O Firefox pede uma chave de segurança física.',
                )}
            </p>
            <label class="mt-4 block">
                <span class="block text-xs font-semibold tracking-wide text-stone-500 uppercase">
                    {t('Passkey name', 'Nome da passkey')}
                </span>
                <input
                    type="text"
                    bind:value={username}
                    class="mt-1 block w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#B3141F] focus:ring-[#B3141F]"
                />
            </label>
            <div class="mt-4 flex flex-wrap gap-2">
                <button
                    type="button"
                    onclick={createAccount}
                    disabled={busy !== null}
                    class="rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                >
                    {t('Create account with passkey', 'Criar conta com passkey')}
                </button>
                <button
                    type="button"
                    onclick={logout}
                    disabled={busy !== null || !contractAddress}
                    class="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                >
                    {t('Log out', 'Sair')}
                </button>
                <button
                    type="button"
                    onclick={login}
                    disabled={busy !== null}
                    class="rounded-xl border border-[#B3141F]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#B3141F] transition hover:bg-[#B3141F]/5 disabled:opacity-60"
                >
                    {t('Log back in with passkey', 'Entrar novamente com passkey')}
                </button>
            </div>
            <div class="mt-4 space-y-1 text-xs break-all text-stone-500">
                <p>
                    {t('Disposable deployer:', 'Deployer descartável:')}
                    <span class="font-mono text-stone-700">{deployerAddress}</span>
                </p>
                {#if contractAddress}
                    <p>
                        {t('Smart account:', 'Smart account:')}
                        <span class="font-mono text-stone-700">{contractAddress}</span>
                    </p>
                {/if}
                {#if credentialId}
                    <p>
                        {t('Credential ID:', 'ID da credencial:')}
                        <span class="font-mono text-stone-700">{credentialId}</span>
                    </p>
                {/if}
            </div>
        </section>

        <section class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 class="text-lg font-bold text-stone-900">
                {t('2. Readable approval summary', '2. Resumo legível da aprovação')}
            </h2>
            <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt class="font-semibold text-stone-500">{t('Item', 'Item')}</dt>
                <dd class="text-right text-stone-900">
                    {t(PASSKEY_DEAL_ITEM, 'Teclado mecânico tátil')}
                </dd>
                <dt class="font-semibold text-stone-500">{t('Amount', 'Valor')}</dt>
                <dd class="text-right text-stone-900">
                    {PASSKEY_DEAL_AMOUNT_XLM} XLM {t('(testnet)', '(testnet)')}
                </dd>
                <dt class="font-semibold text-stone-500">
                    {t('Destination (store)', 'Destino (loja)')}
                </dt>
                <dd class="text-right font-mono text-xs break-all text-stone-900">
                    {storeAddress}
                </dd>
                <dt class="font-semibold text-stone-500">
                    {t('Delivery deadline', 'Prazo de entrega')}
                </dt>
                <dd class="text-right text-stone-900">
                    {t('1 hour after approval', '1 hora após a aprovação')}
                </dd>
                <dt class="font-semibold text-stone-500">
                    {t('Inspection window', 'Janela de inspeção')}
                </dt>
                <dd class="text-right text-stone-900">
                    {PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS / 60}
                    {t('minutes after a timely receipt', 'minutos após um recibo no prazo')}
                </dd>
                <dt class="font-semibold text-stone-500">
                    {t('Store guarantee', 'Garantia da loja')}
                </dt>
                <dd class="text-right text-stone-900">
                    {PASSKEY_DEAL_GUARANTEE_XLM} XLM (20%)
                </dd>
                <dt class="font-semibold text-stone-500">{t('Contract', 'Contrato')}</dt>
                <dd class="text-right font-mono text-xs break-all text-stone-900">
                    {DEALBOND_CONTRACT_ID}
                </dd>
            </dl>
            <p class="mt-4 text-sm text-stone-600">
                {t(
                    'Read the summary first. Your device passkey signs exactly these terms: item, 10 XLM, store destination, deadline, inspection window and the 20% store guarantee.',
                    'Leia o resumo primeiro. A passkey do seu dispositivo assina exatamente estes termos: item, 10 XLM, destino da loja, prazo, janela de inspeção e a garantia de 20% da loja.',
                )}
            </p>
            <button
                type="button"
                onclick={approveDeal}
                disabled={busy !== null ||
                    !contractAddress ||
                    relayerConfigured === null ||
                    dealOpened}
                class="mt-4 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
            >
                {busy === 'sign'
                    ? t('Waiting for the passkey…', 'Aguardando a passkey…')
                    : relayerConfigured === false
                      ? t(
                            'Sign approval with passkey (not submitted)',
                            'Assinar aprovação com passkey (sem envio)',
                        )
                      : t('Approve with passkey and submit', 'Aprovar com passkey e enviar')}
            </button>
            {#if dealHash}
                <p class="mt-3 text-xs break-all text-stone-500">
                    {t('Deal hash of the summary above:', 'Hash do acordo do resumo acima:')}
                    <span class="font-mono text-stone-700">{dealHash}</span>
                </p>
            {/if}
            {#if signedEntryBytes !== null}
                <p class="mt-2 text-xs text-stone-600">
                    {t('Signed authorization entry:', 'Entrada de autorização assinada:')}
                    {signedEntryBytes}
                    {t('bytes, kept in this page only.', 'bytes, mantida apenas nesta página.')}
                </p>
            {/if}
            {#if txHash}
                <p class="mt-2 text-xs break-all text-stone-600">
                    {t('Transaction:', 'Transação:')}
                    <a
                        href="{EXPLORER_TX}/{txHash}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="font-medium text-[#B3141F] underline decoration-[#B3141F]/30 underline-offset-2 hover:decoration-[#B3141F]"
                    >
                        {t('View on Stellar testnet', 'Ver na testnet Stellar')} ↗
                    </a>
                </p>
            {/if}
            {#if dealId}
                <p class="mt-2 text-xs text-stone-600">
                    {t('Opened deal id:', 'ID do acordo aberto:')}
                    <span class="font-mono">{dealId}</span>
                </p>
            {/if}
        </section>
    </div>

    <section
        aria-live="polite"
        class="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-700 shadow-sm"
    >
        <h2 class="text-base font-bold text-stone-900">{t('Status', 'Status')}</h2>
        <p class="mt-2">{statusMessage()}</p>
        {#if error}
            <p
                role="alert"
                class="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
            >
                {displayError()}
            </p>
        {/if}
    </section>
</div>
