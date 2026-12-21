<script lang="ts">
    import { onMount } from 'svelte';

    import {
        DEFAULT_SPEND_CAP_XLM,
        STORE_RULES,
        type ApprovalView,
        type ChatMessage,
        type DealView,
        type NegotiationResponse,
        type Scenario,
    } from '#lib/dealbond/rules.js';

    type NegotiationPayload = NegotiationResponse & {
        addresses: { buyer: string; store: string };
        approval: ApprovalView | null;
    };

    let capXlm = $state<number>(DEFAULT_SPEND_CAP_XLM);
    let capInput = $state<string>(String(DEFAULT_SPEND_CAP_XLM));
    let scenario = $state<Scenario>('delivered');

    let outcome = $state<NegotiationResponse['outcome'] | null>(null);
    let approval = $state<ApprovalView | null>(null);
    let addresses = $state<{ buyer: string; store: string } | null>(null);
    let deal = $state<DealView | null>(null);

    let error = $state<string | null>(null);
    let busy = $state<string | null>(null);
    let now = $state<number>(Math.floor(Date.now() / 1000));
    let autoClaimAttempted = $state(false);

    const explorerTx = 'https://stellar.expert/explorer/testnet/tx';
    const explorerContract = 'https://stellar.expert/explorer/testnet/contract';

    const messages: ChatMessage[] = $derived(outcome?.messages ?? []);
    const controlsLocked = $derived(deal !== null);
    const countdown = $derived(
        deal && deal.status === 'open' && deal.scenario === 'missed'
            ? Math.max(0, deal.deadline - now)
            : null,
    );

    onMount(() => {
        const timer = setInterval(() => {
            now = Math.floor(Date.now() / 1000);
            if (
                deal &&
                deal.status === 'open' &&
                deal.scenario === 'missed' &&
                !autoClaimAttempted &&
                !busy &&
                now >= deal.deadline + 2
            ) {
                autoClaimAttempted = true;
                void claimRefund();
            }
        }, 500);
        return () => clearInterval(timer);
    });

    async function post<T extends { ok: boolean; message?: string }>(
        path: string,
        body: unknown = {},
    ): Promise<T> {
        try {
            const res = await fetch(path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            return (await res.json()) as T;
        } catch {
            return {
                ok: false,
                message: 'Something went wrong while talking to the demo server. Please try again.',
            } as T;
        }
    }

    function clearOutcome() {
        outcome = null;
        approval = null;
        addresses = null;
        error = null;
    }

    function selectScenario(value: Scenario) {
        if (controlsLocked || busy) return;
        scenario = value;
        clearOutcome();
    }

    function onCapInput(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        capInput = input.value;
        if (controlsLocked) return;
        const value = Number(capInput);
        if (Number.isFinite(value)) capXlm = value;
        clearOutcome();
    }

    async function startNegotiation() {
        if (busy) return;
        error = null;
        const cap = Number(capInput);
        if (!Number.isFinite(cap) || cap <= 0 || cap > 10000) {
            error = 'Enter a spending cap between 0.01 and 10,000 XLM.';
            return;
        }
        capXlm = Math.round(cap * 100) / 100;
        busy = 'negotiating';
        const res = await post<{ ok: boolean; message?: string } & Partial<NegotiationPayload>>(
            '/api/demo/negotiate',
            { capXlm, scenario },
        );
        busy = null;
        if (!res.ok) {
            error = res.message ?? 'The negotiation could not start. Please try again.';
            return;
        }
        outcome = res.outcome ?? null;
        approval = res.approval ?? null;
        addresses = res.addresses ?? null;
    }

    async function approveDeal() {
        if (busy) return;
        error = null;
        busy = 'approving';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/approve',
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The deal could not be opened. Nothing was paid.';
            return;
        }
        deal = res.deal;
        autoClaimAttempted = false;
    }

    async function deliverReceipt() {
        if (busy) return;
        error = null;
        busy = 'delivering';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/deliver',
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The store could not deliver the receipt. Please try again.';
            return;
        }
        deal = res.deal;
    }

    async function confirmReceived() {
        if (busy) return;
        error = null;
        busy = 'confirming';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/confirm',
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The payment could not be released. Nothing was lost.';
            return;
        }
        deal = res.deal;
    }

    async function claimRefund() {
        if (busy) return;
        error = null;
        busy = 'claiming';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/claim',
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The refund could not be claimed yet. Please try again.';
            return;
        }
        deal = res.deal;
    }

    function resetDemo() {
        if (busy) return;
        deal = null;
        outcome = null;
        approval = null;
        addresses = null;
        error = null;
        autoClaimAttempted = false;
    }

    function shortAddress(address: string): string {
        return `${address.slice(0, 6)}…${address.slice(-4)}`;
    }

    function formatClock(seconds: number): string {
        const s = Math.max(0, seconds);
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${r.toString().padStart(2, '0')}`;
    }

    function formatDeadline(unix: number): string {
        return new Date(unix * 1000).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    }

    function modeLabel(deal: DealView): string {
        if (deal.txMode === 'sponsored') return 'Fees sponsored by the OpenZeppelin relayer';
        if (deal.txMode === 'direct') return 'Submitted directly to Stellar testnet (relayer not used)';
        return 'Mixed: some transactions sponsored, some submitted directly';
    }

    const txLabels: { key: 'open' | 'receipt' | 'release' | 'refund'; label: string }[] = [
        { key: 'open', label: 'Escrow opened (two locks)' },
        { key: 'receipt', label: "Store's signed receipt recorded" },
        { key: 'release', label: 'Buyer confirmed "received" — payment released' },
        { key: 'refund', label: 'Deadline missed — refund with guarantee' },
    ];
</script>

<svelte:head>
    <title>DealBond — Your agent makes the deal. Stellar makes sure both sides keep it.</title>
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
    <header class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div class="flex items-center gap-4">
            <h1 class="sr-only">DealBond</h1>
            <img src="/dealbond-logo.svg" alt="DealBond" class="h-14 w-auto md:h-16" />
        </div>
        <div class="text-left md:text-right">
            <p class="text-sm font-semibold tracking-wide text-[#B3141F] uppercase">
                Stellar Hacks: Full Orbit · Testnet demo
            </p>
            <p class="mt-1 max-w-xl text-sm text-stone-600">
                Your agent makes the deal. Stellar makes sure both sides keep it.
            </p>
        </div>
    </header>

    <main class="mt-8 space-y-6">
        {#if error}
            <div
                role="alert"
                class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm"
            >
                {error}
            </div>
        {/if}

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <!-- LEFT: negotiation -->
            <section class="space-y-6">
                <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                    <h2 class="text-lg font-bold text-stone-900">1. The two assistants negotiate</h2>
                    <p class="mt-1 text-sm text-stone-600">
                        One buyer assistant and one store assistant agree on a purchase inside the
                        store's rules and your spending cap.
                    </p>

                    <div class="mt-5 grid gap-4">
                        <div>
                            <span class="text-xs font-semibold uppercase tracking-wide text-stone-500">
                                Demo outcome
                            </span>
                            <div class="mt-2 grid gap-2 sm:grid-cols-2">
                                <button
                                    type="button"
                                    disabled={controlsLocked || busy !== null}
                                    onclick={() => selectScenario('delivered')}
                                    class="rounded-2xl border px-4 py-3 text-left text-sm transition {scenario ===
                                    'delivered'
                                        ? 'border-[#B3141F] bg-[#B3141F]/5 ring-1 ring-[#B3141F]'
                                        : 'border-stone-200 hover:border-stone-300'} disabled:opacity-60"
                                >
                                    <span class="block font-semibold text-stone-900">
                                        Delivery confirmed
                                    </span>
                                    <span class="mt-1 block text-xs text-stone-600">
                                        Signed receipt + "received" releases payment to the store.
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    disabled={controlsLocked || busy !== null}
                                    onclick={() => selectScenario('missed')}
                                    class="rounded-2xl border px-4 py-3 text-left text-sm transition {scenario ===
                                    'missed'
                                        ? 'border-[#B3141F] bg-[#B3141F]/5 ring-1 ring-[#B3141F]'
                                        : 'border-stone-200 hover:border-stone-300'} disabled:opacity-60"
                                >
                                    <span class="block font-semibold text-stone-900">
                                        Deadline missed · guarantee
                                    </span>
                                    <span class="mt-1 block text-xs text-stone-600">
                                        No delivery: you get the amount back plus the store's 20%
                                        guarantee.
                                    </span>
                                </button>
                            </div>
                        </div>

                        <label class="block">
                            <span class="text-xs font-semibold uppercase tracking-wide text-stone-500">
                                Your spending cap for this purchase (XLM)
                            </span>
                            <div class="mt-2 flex items-center gap-3">
                                <input
                                    type="number"
                                    min="0.5"
                                    max="10000"
                                    step="0.5"
                                    bind:value={capInput}
                                    oninput={onCapInput}
                                    disabled={controlsLocked || busy !== null}
                                    class="w-36 rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-900 focus:border-[#B3141F] focus:ring-[#B3141F] disabled:bg-stone-100"
                                />
                                <span class="text-xs text-stone-600">
                                    Above the cap, the assistant stops and asks you. Nothing pays on
                                    its own.
                                </span>
                            </div>
                        </label>

                        {#if !deal}
                            <div class="flex flex-wrap gap-3">
                                <button
                                    type="button"
                                    onclick={startNegotiation}
                                    disabled={busy !== null}
                                    class="rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18] disabled:opacity-60"
                                >
                                    {busy === 'negotiating'
                                        ? 'Negotiating…'
                                        : outcome
                                          ? 'Run negotiation again'
                                          : 'Start negotiation'}
                                </button>
                                {#if outcome}
                                    <button
                                        type="button"
                                        onclick={resetDemo}
                                        disabled={busy !== null}
                                        class="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                                    >
                                        Clear
                                    </button>
                                {/if}
                            </div>
                        {/if}
                    </div>
                </div>

                {#if messages.length > 0}
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <div class="flex items-center justify-between">
                            <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                                Assistant conversation
                            </h3>
                            <span class="text-xs text-stone-400">Simulated assistants</span>
                        </div>
                        <div class="mt-4 space-y-3">
                            {#each messages as message}
                                <div
                                    class="flex {message.from === 'buyer'
                                        ? 'justify-end'
                                        : 'justify-start'}"
                                >
                                    <div
                                        class="max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed {message.from ===
                                        'buyer'
                                            ? 'bg-[#1F1A17] text-stone-50'
                                            : 'bg-[#F7EEDC] text-stone-900'}"
                                    >
                                        <span
                                            class="mb-1 block text-[10px] font-bold uppercase tracking-wider {message.from ===
                                            'buyer'
                                                ? 'text-[#F2B84B]'
                                                : 'text-[#B3141F]'}"
                                        >
                                            {message.from === 'buyer' ? 'Buyer assistant' : 'Store assistant'}
                                        </span>
                                        {message.text.replace(/^(Buyer|Store) assistant: /, '')}
                                    </div>
                                </div>
                            {/each}
                        </div>

                        {#if outcome?.needsCapApproval}
                            <div class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                                <p class="font-bold">Stopped at your spending cap — nothing was paid.</p>
                                <p class="mt-1">
                                    The store's best price is {outcome.priceXlm} XLM, above your cap of
                                    {outcome.capXlm} XLM. Store rules are data, not instructions, so a
                                    price outside the agreement never executes on its own. Raise the
                                    cap above the input and run the negotiation again if you want to
                                    continue.
                                </p>
                            </div>
                        {/if}
                    </div>
                {/if}

                <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                    <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                        Store rules — data, not instructions
                    </h3>
                    <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                        <dt class="text-stone-500">Item</dt>
                        <dd class="text-right font-semibold text-stone-900">{STORE_RULES.item}</dd>
                        <dt class="text-stone-500">List price</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {STORE_RULES.listPriceXlm}.00 XLM
                        </dd>
                        <dt class="text-stone-500">Lowest price the store accepts</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {STORE_RULES.floorPriceXlm}.00 XLM
                        </dd>
                        <dt class="text-stone-500">Store guarantee</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {STORE_RULES.guaranteePercent}% of the deal
                        </dd>
                        <dt class="text-stone-500">Delivery window (confirmed scene)</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {Math.round(STORE_RULES.deliveryDeadlineSeconds / 60)} minutes
                        </dd>
                        <dt class="text-stone-500">Demo deadline (missed scene)</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {STORE_RULES.missedDeadlineSeconds} seconds
                        </dd>
                    </dl>
                </div>
            </section>

            <!-- RIGHT: deal, approval, receipt -->
            <section class="space-y-6">
                {#if !outcome && !deal}
                    <div class="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-8 text-center">
                        <p class="text-sm font-semibold text-stone-700">
                            Start the negotiation on the left.
                        </p>
                        <p class="mx-auto mt-2 max-w-md text-sm text-stone-500">
                            The assistants will agree a deal inside the store's rules and your cap.
                            You then approve a readable summary before anything is locked on Stellar
                            testnet.
                        </p>
                    </div>
                {/if}

                {#if outcome?.agreed && !deal && approval}
                    <div class="rounded-3xl border-2 border-[#B3141F]/30 bg-white p-6 shadow-sm">
                        <div class="flex items-center gap-2">
                            <span
                                class="rounded-full bg-[#B3141F]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#B3141F]"
                            >
                                Owner approval required
                            </span>
                        </div>
                        <h2 class="mt-3 text-xl font-bold text-stone-900">Readable agreement</h2>

                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-[#FAF7F2] p-4 text-sm">
                            <dt class="text-stone-500">Item</dt>
                            <dd class="text-right font-bold text-stone-900">{STORE_RULES.item}</dd>
                            <dt class="text-stone-500">Price</dt>
                            <dd class="text-right font-bold text-stone-900">{approval.amountXlm} XLM</dd>
                            <dt class="text-stone-500">Delivery deadline</dt>
                            <dd class="text-right font-bold text-stone-900">{approval.deadlineLabel}</dd>
                            <dt class="text-stone-500">Store guarantee (20%)</dt>
                            <dd class="text-right font-bold text-stone-900">
                                {approval.guaranteeXlm} XLM
                            </dd>
                            <dt class="text-stone-500">Paid to</dt>
                            <dd class="min-w-0 break-all text-right font-semibold text-stone-900">
                                {approval.destinationLabel}<br />
                                <span class="font-mono text-xs font-normal text-stone-500">
                                    {approval.destinationAddress}
                                </span>
                            </dd>
                        </dl>

                        <div class="mt-4 space-y-2 text-sm leading-relaxed text-stone-700">
                            {#each approval.plainLines as line}
                                <p>{line}</p>
                            {/each}
                        </div>

                        <div class="mt-5 flex flex-wrap gap-3">
                            <button
                                type="button"
                                onclick={approveDeal}
                                disabled={busy !== null}
                                class="rounded-xl bg-[#B3141F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18] disabled:opacity-60"
                            >
                                {busy === 'approving'
                                    ? 'Locking both sides on Stellar testnet…'
                                    : `Approve and lock ${approval.amountXlm} XLM`}
                            </button>
                            <button
                                type="button"
                                onclick={resetDemo}
                                disabled={busy !== null}
                                class="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                            >
                                Decline
                            </button>
                        </div>
                        <p class="mt-3 text-xs text-stone-500">
                            Nothing moves until you approve. Your assistant never holds your key.
                        </p>
                    </div>
                {/if}

                {#if deal}
                    <!-- Deal summary -->
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h2 class="text-xl font-bold text-stone-900">The deal on Stellar testnet</h2>
                            <span
                                class="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide {deal.status ===
                                'open'
                                    ? 'bg-amber-100 text-amber-900'
                                    : deal.status === 'released'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-sky-100 text-sky-900'}"
                            >
                                {deal.status === 'open'
                                    ? 'Locked in escrow'
                                    : deal.status === 'released'
                                      ? 'Delivered · released'
                                      : 'Deadline missed · refunded'}
                            </span>
                        </div>

                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <dt class="text-stone-500">Item</dt>
                            <dd class="text-right font-semibold text-stone-900">{deal.item}</dd>
                            <dt class="text-stone-500">Price locked by buyer (DealEscrow)</dt>
                            <dd class="text-right font-semibold text-stone-900">{deal.priceXlm} XLM</dd>
                            <dt class="text-stone-500">Store guarantee locked (ResponseBond)</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {deal.guaranteeXlm} XLM (20%)
                            </dd>
                            <dt class="text-stone-500">Deadline</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {formatDeadline(deal.deadline)}
                            </dd>
                            <dt class="text-stone-500">Deal hash (recorded on-chain)</dt>
                            <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                {deal.dealHash}
                            </dd>
                        </dl>

                        <div class="mt-4 rounded-2xl bg-[#FAF7F2] p-4 text-xs text-stone-600">
                            <div class="flex items-center justify-between gap-2">
                                <span class="font-semibold text-stone-700">Escrow holding for this deal</span>
                                <span class="font-mono font-bold text-stone-900">{deal.balances.lockedXlm} XLM</span>
                            </div>
                            <div class="mt-2 grid gap-1 font-mono text-[11px]">
                                <div class="flex justify-between gap-2">
                                    <span>Buyer wallet {shortAddress(deal.buyerAddress)}</span>
                                    <span>{deal.balances.buyerXlm} XLM</span>
                                </div>
                                <div class="flex justify-between gap-2">
                                    <span>Store wallet {shortAddress(deal.storeAddress)}</span>
                                    <span>{deal.balances.storeXlm} XLM</span>
                                </div>
                            </div>
                            <div class="mt-2 text-[11px] text-stone-500">
                                Disposable demo wallets, generated for this run. No personal data
                                on-chain — only hashes and amounts.
                            </div>
                        </div>

                        <!-- Actions per phase -->
                        {#if deal.status === 'open' && deal.scenario === 'delivered' && !deal.receiptHash}
                            <div class="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                                <p class="text-sm font-semibold text-stone-900">
                                    Both locks are in. Next: the store delivers.
                                </p>
                                <p class="mt-1 text-sm text-stone-600">
                                    The store assistant signs a delivery receipt; only its hash is
                                    recorded on-chain. The receipt alone does not release the money.
                                </p>
                                <button
                                    type="button"
                                    onclick={deliverReceipt}
                                    disabled={busy !== null}
                                    class="mt-3 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-stone-700 disabled:opacity-60"
                                >
                                    {busy === 'delivering'
                                        ? 'Store is signing the receipt…'
                                        : 'Store delivers and signs the receipt'}
                                </button>
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.scenario === 'delivered' && deal.receiptHash}
                            <div class="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <p class="text-sm font-bold text-emerald-950">
                                    Store delivered a signed receipt
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    Receipt hash: {deal.receiptHash}
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    Store signature: {deal.receiptSignature?.slice(0, 64)}…
                                </p>
                                <p class="mt-2 text-sm text-emerald-900">
                                    Your turn: confirm you received the item. The store's receipt and
                                    your confirmation together unlock both sides.
                                </p>
                                <button
                                    type="button"
                                    onclick={confirmReceived}
                                    disabled={busy !== null}
                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                >
                                    {busy === 'confirming'
                                        ? 'Releasing the payment…'
                                        : 'Confirm "received" and release payment'}
                                </button>
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.scenario === 'missed'}
                            <div class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                                <p class="text-sm font-bold text-amber-950">
                                    The store is not delivering in this scene
                                </p>
                                {#if countdown !== null && countdown > 0}
                                    <p class="mt-1 text-sm text-amber-900">
                                        Deadline passes in
                                        <span class="font-mono text-base font-bold">{formatClock(countdown)}</span>.
                                        When it expires, the buyer's assistant claims the refund: your
                                        amount back plus the store's 20% guarantee.
                                    </p>
                                {:else}
                                    <p class="mt-1 text-sm text-amber-900">
                                        {busy === 'claiming'
                                            ? 'Deadline passed — claiming your refund with the guarantee…'
                                            : 'Deadline passed. Claiming the refund returns your amount plus the store\'s 20% guarantee.'}
                                    </p>
                                    {#if !busy}
                                        <button
                                            type="button"
                                            onclick={claimRefund}
                                            class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                        >
                                            Claim refund with guarantee
                                        </button>
                                    {/if}
                                {/if}
                            </div>
                        {/if}
                    </div>

                    <!-- Final receipt -->
                    {#if deal.status === 'released' || deal.status === 'refunded'}
                        <div
                            class="rounded-3xl border-2 {deal.status === 'released'
                                ? 'border-emerald-300'
                                : 'border-sky-300'} bg-white p-6 shadow-sm"
                        >
                            <span
                                class="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide {deal.status ===
                                'released'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-sky-100 text-sky-900'}"
                            >
                                {deal.status === 'released' ? 'Receipt' : 'Refund receipt'}
                            </span>
                            <h2 class="mt-3 text-xl font-bold text-stone-900">
                                {deal.status === 'released'
                                    ? 'Delivered and paid'
                                    : 'Deadline missed — refunded with guarantee'}
                            </h2>

                            <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                <dt class="text-stone-500">What you bought</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {deal.status === 'released' ? deal.item : 'Nothing — no delivery'}
                                </dd>
                                <dt class="text-stone-500">From</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    Store assistant ({shortAddress(deal.storeAddress)})
                                </dd>
                                {#if deal.status === 'released'}
                                    <dt class="text-stone-500">You paid</dt>
                                    <dd class="text-right font-semibold text-stone-900">{deal.priceXlm} XLM</dd>
                                    <dt class="text-stone-500">Store guarantee returned</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.guaranteeXlm} XLM
                                    </dd>
                                {:else}
                                    <dt class="text-stone-500">You got back</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.priceXlm} XLM + {deal.guaranteeXlm} XLM guarantee
                                    </dd>
                                {/if}
                                <dt class="text-stone-500">Deal hash</dt>
                                <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                    {deal.dealHash}
                                </dd>
                                {#if deal.receiptHash}
                                    <dt class="text-stone-500">Receipt hash</dt>
                                    <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                        {deal.receiptHash}
                                    </dd>
                                {/if}
                            </dl>

                            <div class="mt-4 space-y-1.5">
                                <p class="text-xs font-bold uppercase tracking-wide text-stone-500">
                                    Transactions on Stellar testnet
                                </p>
                                {#each txLabels as item}
                                    {#if deal.tx[item.key]}
                                        <a
                                            href="{explorerTx}/{deal.tx[item.key]}"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="block break-all text-sm font-medium text-[#B3141F] underline decoration-[#B3141F]/30 underline-offset-2 hover:decoration-[#B3141F]"
                                        >
                                            {item.label} ↗
                                        </a>
                                    {/if}
                                {/each}
                            </div>

                            <p class="mt-3 text-xs text-stone-500">{modeLabel(deal)}</p>

                            <button
                                type="button"
                                onclick={resetDemo}
                                disabled={busy !== null}
                                class="mt-5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-stone-700 disabled:opacity-60"
                            >
                                Start a new negotiation
                            </button>
                        </div>
                    {/if}

                    <div class="rounded-2xl border border-stone-200 bg-white/70 p-4 text-xs text-stone-500">
                        Contract:
                        <a
                            href="{explorerContract}/{deal.contractId}"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="break-all font-mono text-stone-700 underline hover:text-[#B3141F]"
                        >
                            {deal.contractId}
                        </a>
                        — one DealBond contract holds both locks: DealEscrow (buyer's amount) and
                        ResponseBond (store's 20% guarantee).
                    </div>
                {/if}
            </section>
        </div>

        <footer class="pt-4 text-center text-xs text-stone-400">
            DealBond · testnet only, no real funds, no real keys · disposable demo wallets generated on
            the spot
        </footer>
    </main>
</div>
