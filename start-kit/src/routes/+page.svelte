<script lang="ts">
    import { onMount } from 'svelte';
    import ArrowRight from '@lucide/svelte/icons/arrow-right';
    import Blocks from '@lucide/svelte/icons/blocks';
    import BookOpen from '@lucide/svelte/icons/book-open';
    import CircleCheck from '@lucide/svelte/icons/circle-check';
    import Clock from '@lucide/svelte/icons/clock';
    import FileCheck from '@lucide/svelte/icons/file-check';
    import Globe from '@lucide/svelte/icons/globe';
    import Handshake from '@lucide/svelte/icons/handshake';
    import KeyRound from '@lucide/svelte/icons/key-round';
    import Lock from '@lucide/svelte/icons/lock';
    import MessagesSquare from '@lucide/svelte/icons/messages-square';
    import PackageCheck from '@lucide/svelte/icons/package-check';
    import Play from '@lucide/svelte/icons/play';
    import Rocket from '@lucide/svelte/icons/rocket';
    import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
    import Send from '@lucide/svelte/icons/send';
    import ShieldCheck from '@lucide/svelte/icons/shield-check';
    import AssistantKeys from '#lib/components/real/AssistantKeys.svelte';
    import RealDealPanel from '#lib/components/real/RealDealPanel.svelte';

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
    let autoInspectionAttempted = $state(false);
    // True only after the owner clicked "Approve and lock" and the escrow
    // opened. The automatic refund timer never runs before that.
    let ownerApproved = $state(false);
    let activeTab = $state<'intro' | 'demo'>('intro');
    let demoMode = $state<'sim' | 'real'>('sim');
    let realTab = $state<'keys' | 'negotiation'>('keys');

    const explorerTx = 'https://stellar.expert/explorer/testnet/tx';
    const explorerContract = 'https://stellar.expert/explorer/testnet/contract';

    const messages: ChatMessage[] = $derived(outcome?.messages ?? []);
    const controlsLocked = $derived(deal !== null);
    const countdown = $derived(
        deal && deal.status === 'open' && deal.scenario === 'missed'
            ? Math.max(0, deal.deadline - now)
            : null,
    );
    const inspectionCountdown = $derived(
        deal &&
            deal.status === 'open' &&
            deal.receiptHash &&
            deal.inspectionEndsAt !== null
            ? Math.max(0, deal.inspectionEndsAt - now)
            : null,
    );

    onMount(() => {
        if (window.location.hash === '#demo') activeTab = 'demo';
        const timer = setInterval(() => {
            now = Math.floor(Date.now() / 1000);
            if (
                deal &&
                ownerApproved &&
                deal.status === 'open' &&
                deal.scenario === 'missed' &&
                !autoClaimAttempted &&
                !busy &&
                now >= deal.deadline + 2
            ) {
                autoClaimAttempted = true;
                void claimRefund();
            }
            if (
                deal &&
                ownerApproved &&
                deal.status === 'open' &&
                deal.receiptHash &&
                deal.inspectionEndsAt !== null &&
                !deal.contestedAt &&
                !autoInspectionAttempted &&
                !busy &&
                now >= deal.inspectionEndsAt + 2
            ) {
                autoInspectionAttempted = true;
                void claimInspectionRelease();
            }
        }, 500);
        return () => clearInterval(timer);
    });

    function selectTab(tab: 'intro' | 'demo') {
        activeTab = tab;
        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', tab === 'demo' ? '#demo' : '#how-it-works');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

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
        ownerApproved = false;
        autoClaimAttempted = false;
        autoInspectionAttempted = false;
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
        if (busy || !outcome || !approval || !outcome.agreed) return;
        error = null;
        busy = 'approving';
        // Send exactly the terms the owner saw in the readable agreement.
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/approve',
            {
                approved: true,
                scenario: outcome.scenario,
                capXlm: outcome.capXlm,
            },
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The deal could not be opened. Nothing was paid.';
            return;
        }
        ownerApproved = true;
        deal = res.deal;
        autoClaimAttempted = false;
        autoInspectionAttempted = false;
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

    async function contestDelivery() {
        if (busy) return;
        error = null;
        busy = 'contesting';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/contest',
            { reason: STORE_RULES.contestDemoReason },
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The delivery could not be contested. Please try again.';
            return;
        }
        deal = res.deal;
    }

    async function proposeSplit() {
        if (busy) return;
        error = null;
        busy = 'split-proposing';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/split-propose',
            { buyerShareBps: STORE_RULES.contestDemoBuyerShareBps },
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The split proposal could not be recorded. Please try again.';
            return;
        }
        deal = res.deal;
    }

    async function acceptSplit() {
        if (busy) return;
        error = null;
        busy = 'split-accepting';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/split-accept',
            { buyerShareBps: STORE_RULES.contestDemoBuyerShareBps },
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error = res.message ?? 'The split could not be accepted. Please try again.';
            return;
        }
        deal = res.deal;
    }

    async function claimInspectionRelease() {
        if (busy) return;
        error = null;
        busy = 'inspection-releasing';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/inspection-release',
            {},
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error =
                res.message ??
                'The inspection release could not be claimed yet. Please try again.';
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
        autoInspectionAttempted = false;
        ownerApproved = false;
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

    const txLabels: {
        key:
            | 'open'
            | 'receipt'
            | 'release'
            | 'inspectionRelease'
            | 'refund'
            | 'contest'
            | 'splitPropose'
            | 'splitSettle';
        label: string;
    }[] = [
        { key: 'open', label: 'Escrow opened (two locks)' },
        { key: 'receipt', label: "Store's signed receipt recorded" },
        { key: 'release', label: 'Buyer confirmed "received" — payment released' },
        {
            key: 'inspectionRelease',
            label: 'Inspection window ended — silence released payment to the store',
        },
        { key: 'contest', label: 'Buyer contested delivery — reason hash recorded' },
        { key: 'splitPropose', label: 'Mutual split proposal recorded' },
        { key: 'splitSettle', label: 'Split accepted — payment settled' },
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
            <a
                href="https://github.com/mabesi/dealbond"
                target="_blank"
                rel="noreferrer"
                aria-label="DealBond project on GitHub"
                class="mt-3 inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-stone-700 shadow-sm transition hover:border-stone-400 hover:text-stone-900"
            >
                <svg
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    fill="currentColor"
                    aria-hidden="true"
                >
                    <path
                        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                    />
                </svg>
                View on GitHub
            </a>
        </div>
    </header>

    <main class="mt-8 space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div
                role="tablist"
                aria-label="DealBond"
                class="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
            >
                <button
                    type="button"
                    role="tab"
                    id="tab-intro"
                    aria-selected={activeTab === 'intro'}
                    aria-controls="panel-intro"
                    onclick={() => selectTab('intro')}
                    class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition {activeTab ===
                    'intro'
                        ? 'bg-[#B3141F] text-white shadow-sm'
                        : 'text-stone-600 hover:bg-stone-50'}"
                >
                    <BookOpen size={16} />
                    How it works
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-demo"
                    aria-selected={activeTab === 'demo'}
                    aria-controls="panel-demo"
                    onclick={() => selectTab('demo')}
                    class="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition {activeTab ===
                    'demo'
                        ? 'bg-[#B3141F] text-white shadow-sm'
                        : 'text-stone-600 hover:bg-stone-50'}"
                >
                    <Play size={16} />
                    Live demo
                </button>
            </div>
            <p class="text-xs text-stone-500">
                {activeTab === 'intro'
                    ? 'New here? Here is the whole flow in pictures.'
                    : 'Stellar testnet only · no real funds · disposable demo wallets'}
            </p>
        </div>

        {#if activeTab === 'intro'}
            <div
                id="panel-intro"
                role="tabpanel"
                aria-labelledby="tab-intro"
                class="space-y-6"
            >
                <!-- Hero + visual flow diagram -->
                <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
                    <p class="text-xs font-bold uppercase tracking-wide text-[#B3141F]">
                        How it works
                    </p>
                    <h2 class="mt-1 max-w-3xl text-2xl font-bold text-stone-900 md:text-3xl">
                        What is DealBond?
                    </h2>
                    <p class="mt-2 text-sm font-bold text-stone-800 md:text-base">
                        Your agent makes the deal. Stellar makes sure both sides keep it.
                    </p>
                    <p class="mt-1 max-w-3xl text-sm leading-relaxed text-stone-600">
                        Two AI assistants agree on a purchase. You approve a plain-language deal
                        with delivery deadline, inspection window and 20% store guarantee. A timely
                        receipt starts the inspection window: confirm inside it, contest the delivery
                        with a reason, or stay silent (release to the store). A contest freezes
                        automatic outcomes until both sides settle; with no timely receipt, the
                        deadline refunds you plus the guarantee.
                    </p>

                    <div
                        class="mt-6 rounded-2xl bg-[#FAF7F2] p-4 md:p-6"
                        aria-label="DealBond flow diagram"
                    >
                        <div class="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
                            <div class="rounded-2xl border border-stone-200 bg-white p-4">
                                <div class="flex items-center gap-2">
                                    <span
                                        class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-[#F2B84B]"
                                    >
                                        <MessagesSquare size={20} />
                                    </span>
                                    <span class="text-xs font-bold text-[#B3141F]">1 · Negotiate</span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">
                                    Assistants negotiate
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                    Inside the store's rules and your spending cap.
                                </p>
                            </div>
                            <div class="hidden items-center justify-center text-stone-400 md:flex">
                                <ArrowRight size={22} />
                            </div>
                            <div class="rounded-2xl border border-stone-200 bg-white p-4">
                                <div class="flex items-center gap-2">
                                    <span
                                        class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#B3141F] text-white"
                                    >
                                        <Handshake size={20} />
                                    </span>
                                    <span class="text-xs font-bold text-[#B3141F]">2 · Approve</span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">You approve</p>
                                <p class="mt-1 text-xs text-stone-600">
                                    Readable deal: item, price, deadline, 20% guarantee, destination.
                                </p>
                            </div>
                            <div class="hidden items-center justify-center text-stone-400 md:flex">
                                <ArrowRight size={22} />
                            </div>
                            <div class="rounded-2xl border border-stone-200 bg-white p-4">
                                <div class="flex items-center gap-2">
                                    <span
                                        class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#F2B84B] text-[#1F1A17]"
                                    >
                                        <Lock size={20} />
                                    </span>
                                    <span class="text-xs font-bold text-[#B3141F]">3 · Lock</span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">
                                    Escrow locks both sides
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                    Your payment + the store's 20% guarantee, in one contract.
                                </p>
                            </div>
                        </div>

                        <p class="mt-5 text-center text-[11px] font-bold uppercase tracking-wide text-stone-400">
                            After the lock, one of four endings
                        </p>
                        <div class="mt-2 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                            <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <div class="flex items-center gap-2">
                                    <PackageCheck size={22} class="text-emerald-700" />
                                    <p class="text-sm font-bold text-emerald-950">
                                        4a · Delivery confirmed
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-emerald-900">
                                    <CircleCheck size={18} class="mt-0.5 flex-none text-emerald-700" />
                                    Store's signed receipt on time + your "received" confirmation
                                    inside the inspection window release the payment; the store gets
                                    its guarantee back.
                                </p>
                            </div>
                            <div class="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                                <div class="flex items-center gap-2">
                                    <ShieldCheck size={22} class="text-amber-700" />
                                    <p class="text-sm font-bold text-amber-950">
                                        4b · Inspection window
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-amber-900">
                                    <Clock size={18} class="mt-0.5 flex-none text-amber-700" />
                                    A timely receipt opens the inspection window. Confirm inside it;
                                    silence until it ends releases the payment and guarantee to the
                                    store.
                                </p>
                            </div>
                            <div class="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                                <div class="flex items-center gap-2">
                                    <Clock size={22} class="text-sky-700" />
                                    <p class="text-sm font-bold text-sky-950">
                                        4c · Deadline missed
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-sky-900">
                                    <RotateCcw size={18} class="mt-0.5 flex-none text-sky-700" />
                                    No timely receipt: you get your payment back plus the store's
                                    20% guarantee.
                                </p>
                            </div>
                            <div class="rounded-2xl border border-violet-200 bg-violet-50 p-4">
                                <div class="flex items-center gap-2">
                                    <ShieldCheck size={22} class="text-violet-700" />
                                    <p class="text-sm font-bold text-violet-950">
                                        4d · Delivery contested
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-violet-900">
                                    <Handshake size={18} class="mt-0.5 flex-none text-violet-700" />
                                    Buyer contests with a reason inside the window; both sides settle by
                                    store acceptance, buyer withdrawal or a mutual split. No agreement
                                    keeps funds locked (no arbitrator).
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Tools -->
                <div>
                    <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                        Tools used
                    </h3>
                    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Globe size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">Stellar testnet</p>
                            <p class="mt-1 text-xs text-stone-600">Practice network. No real funds.</p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Blocks size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">Soroban contract</p>
                            <p class="mt-1 text-xs text-stone-600">
                                One contract holds both locks: payment + guarantee.
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Rocket size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">NearX Start Kit</p>
                            <p class="mt-1 text-xs text-stone-600">The web app base we built on.</p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <KeyRound size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">Passkey</p>
                            <p class="mt-1 text-xs text-stone-600">
                                No seed phrase. Start Kit sign-in base; the demo uses throwaway
                                testnet wallets for now.
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Send size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">OpenZeppelin relayer</p>
                            <p class="mt-1 text-xs text-stone-600">
                                Covers network fees when set; the demo works without it too.
                            </p>
                        </div>
                    </div>
                </div>

                <!-- Try both scenes -->
                <div class="grid gap-4 lg:grid-cols-2">
                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <PackageCheck size={22} class="text-emerald-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                Scene A · Delivery confirmed
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">1</span>
                                <span>Pick <strong>Delivery confirmed</strong>, keep the cap at 10 XLM, click <strong>Start negotiation</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">2</span>
                                <span>Read the deal, click <strong>Approve and lock 10.00 XLM</strong> (or <strong>Decline</strong> — nothing locks).</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">3</span>
                                <span>Click <strong>Store delivers and signs the receipt</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">4</span>
                                <span>Click <strong>Confirm "received" and release payment</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">5</span>
                                <span>See the receipt: item, store, amount, deal hash and transaction links.</span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <Clock size={22} class="text-sky-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                Scene B · Deadline missed · guarantee
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">1</span>
                                <span>Pick <strong>Deadline missed · guarantee</strong>, keep the cap at 10 XLM, click <strong>Start negotiation</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">2</span>
                                <span>Nothing locks yet: click <strong>Approve and lock 10.00 XLM</strong> (or <strong>Decline</strong>).</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">3</span>
                                <span>Escrow is locked; the store does not deliver. A 20-second demo deadline counts down.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">4</span>
                                <span>Refund is claimed automatically: 10.00 XLM + 2.00 XLM guarantee come back to you.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">5</span>
                                <span>See the refund receipt with deal hash and transaction links.</span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <ShieldCheck size={22} class="text-amber-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                Scene C · Delivered on time · buyer silent
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">1</span>
                                <span>Pick <strong>Delivered on time · buyer silent</strong>, keep the cap at 10 XLM, click <strong>Start negotiation</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">2</span>
                                <span>Read the deal including the inspection window, then click <strong>Approve and lock 10.00 XLM</strong> (or <strong>Decline</strong>).</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">3</span>
                                <span>Click <strong>Store delivers and signs the receipt</strong>; the 20-second demo inspection window starts.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">4</span>
                                <span>Stay silent: when the window ends, the payment and guarantee are released to the store automatically.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-amber-600 text-xs font-bold text-white">5</span>
                                <span>See the receipt: store paid after the inspection window, with deal hash and transaction links.</span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <ShieldCheck size={22} class="text-violet-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                Scene D · Delivered on time · buyer contests
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">1</span>
                                <span>Pick <strong>Delivered on time · buyer contests</strong>, keep the cap at 10 XLM, click <strong>Start negotiation</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">2</span>
                                <span>Read the deal including the inspection window, then click <strong>Approve and lock 10.00 XLM</strong>.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">3</span>
                                <span>Click <strong>Store delivers and signs the receipt</strong>, then <strong>Buyer contests the delivery</strong> with the readable reason (only its hash goes on-chain).</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white">4</span>
                                <span>Buyer proposes a <strong>70/30 split</strong>; store accepts the same split.</span>
                            </li>
                            <li class="flex gap-3">
                                <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">5</span>
                                <span>See the split settlement receipt: buyer refund share, store share, returned guarantee, reason hash and transaction links.</span>
                            </li>
                        </ol>
                    </div>
                </div>

                <div
                    class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#B3141F]/20 bg-white p-5 shadow-sm"
                >
                    <p class="flex items-start gap-2 text-sm text-stone-600">
                        <FileCheck size={18} class="mt-0.5 flex-none text-[#B3141F]" />
                        <span>
                            <strong class="text-stone-800">Tip:</strong> set the cap to 9 XLM to see the
                            assistant stop and ask you instead of going over your cap. Every step shows
                            its testnet explorer link on screen as soon as it happens.
                        </span>
                    </p>
                    <button
                        type="button"
                        onclick={() => selectTab('demo')}
                        class="flex items-center gap-2 rounded-xl bg-[#B3141F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18]"
                    >
                        Open the live demo
                        <ArrowRight size={16} />
                    </button>
                </div>
            </div>
        {:else}
            <div
                id="panel-demo"
                role="tabpanel"
                aria-labelledby="tab-demo"
                class="space-y-6"
            >
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div
                        role="group"
                        aria-label="Demo mode"
                        class="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
                    >
                        <button
                            type="button"
                            aria-pressed={demoMode === 'sim'}
                            onclick={() => (demoMode = 'sim')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {demoMode ===
                            'sim'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            Simulated scene
                        </button>
                        <button
                            type="button"
                            aria-pressed={demoMode === 'real'}
                            onclick={() => (demoMode = 'real')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {demoMode ===
                            'real'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            Real assistants
                        </button>
                    </div>
                    <p class="text-xs text-stone-500">
                        {demoMode === 'sim'
                            ? 'Visitor demonstration with two simulated assistants.'
                            : 'Two real assistants connect through the API with their own keys.'}
                    </p>
                </div>

                {#if demoMode === 'sim'}
                {#if error}
                    <div
                        role="alert"
                        class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm"
                    >
                        {error}
                    </div>
                {/if}

        <div class="scroll-mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">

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
                                <button
                                    type="button"
                                    disabled={controlsLocked || busy !== null}
                                    onclick={() => selectScenario('silence')}
                                    class="rounded-2xl border px-4 py-3 text-left text-sm transition {scenario ===
                                    'silence'
                                        ? 'border-[#B3141F] bg-[#B3141F]/5 ring-1 ring-[#B3141F]'
                                        : 'border-stone-200 hover:border-stone-300'} disabled:opacity-60"
                                >
                                    <span class="block font-semibold text-stone-900">
                                        Delivered on time · buyer silent
                                    </span>
                                    <span class="mt-1 block text-xs text-stone-600">
                                        A timely receipt opens the inspection window; silence releases
                                        the payment to the store.
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    disabled={controlsLocked || busy !== null}
                                    onclick={() => selectScenario('contest')}
                                    class="rounded-2xl border px-4 py-3 text-left text-sm transition {scenario ===
                                    'contest'
                                        ? 'border-[#B3141F] bg-[#B3141F]/5 ring-1 ring-[#B3141F]'
                                        : 'border-stone-200 hover:border-stone-300'} disabled:opacity-60"
                                >
                                    <span class="block font-semibold text-stone-900">
                                        Delivered on time · buyer contests
                                    </span>
                                    <span class="mt-1 block text-xs text-stone-600">
                                        Buyer contests with a readable reason inside the inspection
                                        window; both sides agree a 70/30 split.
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
                        <dt class="text-stone-500">Inspection window (deal term)</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {Math.round(STORE_RULES.inspectionWindowSeconds / 60)} minutes ·{' '}
                            {STORE_RULES.silenceInspectionWindowSeconds}s in the silent scene
                        </dd>
                        <dt class="text-stone-500">Demo contest split</dt>
                        <dd class="text-right font-semibold text-stone-900">
                            {STORE_RULES.contestDemoBuyerShareBps / 100}% back to buyer · remainder +
                            20% guarantee to store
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
                            <dt class="text-stone-500">Inspection window</dt>
                            <dd class="text-right font-bold text-stone-900">{approval.inspectionWindowLabel}</dd>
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
                                    ? deal.contestedAt
                                        ? 'bg-violet-100 text-violet-900'
                                        : 'bg-amber-100 text-amber-900'
                                    : deal.status === 'released'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : deal.status === 'settled'
                                        ? 'bg-violet-100 text-violet-900'
                                        : 'bg-sky-100 text-sky-900'}"
                            >
                                {deal.status === 'open'
                                    ? deal.contestedAt
                                        ? 'Delivery contested'
                                        : deal.receiptHash && deal.inspectionEndsAt !== null
                                          ? 'Inspection window open'
                                          : 'Locked in escrow'
                                    : deal.status === 'released'
                                      ? deal.buyerReceived
                                          ? 'Delivered · released'
                                          : 'Inspection ended · store paid'
                                      : deal.status === 'settled'
                                        ? 'Contested · split settled'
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
                            <dt class="text-stone-500">Inspection window (deal term)</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {deal.inspectionWindowSeconds} seconds after a timely receipt
                            </dd>
                            {#if deal.inspectionEndsAt}
                                <dt class="text-stone-500">Inspection window ends</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {formatDeadline(deal.inspectionEndsAt)}
                                </dd>
                            {/if}
                            {#if deal.contestedAt}
                                <dt class="text-stone-500">Contest opened</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {formatDeadline(deal.contestedAt)}
                                </dd>
                                <dt class="text-stone-500">Reason (off-chain)</dt>
                                <dd class="text-right font-semibold text-stone-900">{deal.contestReason}</dd>
                                <dt class="text-stone-500">Reason hash (on-chain)</dt>
                                <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                    {deal.contestReasonHash}
                                </dd>
                                {#if deal.splitBps !== null}
                                    <dt class="text-stone-500">Mutual split proposal</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.splitBps / 100}% to buyer · remainder + guarantee to store
                                        {#if deal.splitProposedBy}({deal.splitProposedBy} assistant){/if}
                                    </dd>
                                {/if}
                            {/if}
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

                        <div class="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-white p-4">
                            <p class="text-xs font-bold uppercase tracking-wide text-stone-500">
                                On Stellar testnet — live transaction links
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

                        <!-- Actions per phase -->
                        {#if deal.status === 'open' && deal.scenario !== 'missed' && !deal.receiptHash}
                            <div class="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                                <p class="text-sm font-semibold text-stone-900">
                                    Both locks are in. Next: the store delivers.
                                </p>
                                <p class="mt-1 text-sm text-stone-600">
                                    The store assistant signs a delivery receipt; only its hash is
                                    recorded on-chain. A receipt recorded on time starts the{' '}
                                    {deal.inspectionWindowSeconds}-second inspection window; the
                                    receipt alone does not release the money.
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
                                    Store delivered a signed receipt on time
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    Receipt hash: {deal.receiptHash}
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    Store signature: {deal.receiptSignature?.slice(0, 64)}…
                                </p>
                                {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                    <p class="mt-2 text-sm text-emerald-900">
                                        Inspection window ends in
                                        <span class="font-mono text-base font-bold">{formatClock(inspectionCountdown)}</span>.
                                        Confirm now to release the payment; silence after that releases
                                        the payment and guarantee to the store.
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
                                {:else}
                                    <p class="mt-2 text-sm text-emerald-900">
                                        {busy === 'inspection-releasing'
                                            ? 'Inspection window ended — releasing the payment to the store…'
                                            : 'Inspection window ended. Silence releases the payment and guarantee to the store.'}
                                    </p>
                                {/if}
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.scenario === 'silence' && deal.receiptHash}
                            <div class="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-4">
                                <p class="text-sm font-bold text-sky-950">
                                    Store delivered a signed receipt on time — inspection window open
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-sky-900">
                                    Receipt hash: {deal.receiptHash}
                                </p>
                                {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                    <p class="mt-2 text-sm text-sky-900">
                                        Stay silent: the inspection window ends in
                                        <span class="font-mono text-base font-bold">{formatClock(inspectionCountdown)}</span>.
                                        When it ends, the payment and guarantee are released to the store.
                                    </p>
                                {:else}
                                    <p class="mt-2 text-sm text-sky-900">
                                        {busy === 'inspection-releasing'
                                            ? 'Inspection window ended — releasing the payment to the store…'
                                            : 'Inspection window ended. Releasing the payment and guarantee to the store.'}
                                    </p>
                                {/if}
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.scenario === 'contest' && deal.receiptHash && !deal.contestedAt}
                            <div class="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <p class="text-sm font-bold text-emerald-950">
                                    Store delivered a signed receipt on time — inspection window open
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    Receipt hash: {deal.receiptHash}
                                </p>
                                {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                    <p class="mt-2 text-sm text-emerald-900">
                                        Inspection window ends in
                                        <span class="font-mono text-base font-bold">{formatClock(inspectionCountdown)}</span>.
                                        The buyer can contest the delivery inside the window.
                                    </p>
                                    <p class="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs text-emerald-900">
                                        Readable reason: “{STORE_RULES.contestDemoReason}” — the reason
                                        text stays off-chain; only its hash is recorded.
                                    </p>
                                    <button
                                        type="button"
                                        onclick={contestDelivery}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {busy === 'contesting'
                                            ? 'Recording the contest on Stellar testnet…'
                                            : 'Buyer contests the delivery'}
                                    </button>
                                {:else}
                                    <p class="mt-2 text-sm text-emerald-900">
                                        Inspection window ended. Silence releases the payment and guarantee
                                        to the store.
                                    </p>
                                {/if}
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.contestedAt}
                            <div class="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4">
                                <p class="text-sm font-bold text-violet-950">Delivery contested — automatic outcomes frozen</p>
                                <p class="mt-1 text-sm text-violet-900">
                                    Reason (off-chain): “{deal.contestReason}”
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-violet-900">
                                    Reason hash (on-chain): {deal.contestReasonHash}
                                </p>
                                {#if deal.splitBps === null}
                                    <p class="mt-2 text-sm text-violet-900">
                                        No split proposed yet. The buyer proposes 70% back to the buyer;
                                        the remainder plus the 20% guarantee go to the store.
                                    </p>
                                    <button
                                        type="button"
                                        onclick={proposeSplit}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {busy === 'split-proposing'
                                            ? 'Recording the split proposal…'
                                            : 'Buyer proposes 70/30 split'}
                                    </button>
                                {:else if deal.splitProposedBy === 'buyer'}
                                    <p class="mt-2 text-sm text-violet-900">
                                        Proposed split: {deal.splitBps / 100}% to the buyer ·{' '}
                                        {100 - deal.splitBps / 100}% to the store plus the guarantee
                                        returned. Waiting for the store to accept.
                                    </p>
                                    <button
                                        type="button"
                                        onclick={acceptSplit}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {busy === 'split-accepting'
                                            ? 'Settling the split on Stellar testnet…'
                                            : 'Store accepts the 70/30 split'}
                                    </button>
                                {/if}
                                <p class="mt-2 text-xs text-violet-800">
                                    With no agreement the funds stay locked. There is no external
                                    arbitrator in this prototype.
                                </p>
                            </div>
                        {/if}

                        {#if deal.status === 'open' && deal.scenario === 'missed'}
                            <div class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                                <p class="text-sm font-bold text-amber-950">
                                    Escrow locked — in this scene the store does not deliver
                                </p>
                                <p class="mt-1 text-xs text-amber-900">
                                    Locked after your approval: {deal.priceXlm} XLM from the buyer
                                    (DealEscrow) + {deal.guaranteeXlm} XLM store guarantee
                                    (ResponseBond).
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
                    {#if deal.status === 'released' || deal.status === 'refunded' || deal.status === 'settled'}
                        <div
                            class="rounded-3xl border-2 {deal.status === 'released'
                                ? 'border-emerald-300'
                                : deal.status === 'settled'
                                  ? 'border-violet-300'
                                  : 'border-sky-300'} bg-white p-6 shadow-sm"
                        >
                            <span
                                class="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide {deal.status ===
                                'released'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : deal.status === 'settled'
                                      ? 'bg-violet-100 text-violet-900'
                                      : 'bg-sky-100 text-sky-900'}"
                            >
                                {deal.status === 'released'
                                    ? 'Receipt'
                                    : deal.status === 'settled'
                                      ? 'Split settlement receipt'
                                      : 'Refund receipt'}
                            </span>
                            <h2 class="mt-3 text-xl font-bold text-stone-900">
                                {deal.status === 'released'
                                    ? deal.buyerReceived
                                        ? 'Delivered and paid'
                                        : 'Inspection window ended — store paid'
                                    : deal.status === 'settled'
                                      ? 'Contested delivery settled by mutual split'
                                      : 'Deadline missed — refunded with guarantee'}
                            </h2>
                            {#if deal.status === 'released' && !deal.buyerReceived}
                                <p class="mt-1 text-sm text-stone-600">
                                    The store delivered on time and you stayed silent; the inspection
                                    window ended and the payment plus the guarantee were released to
                                    the store.
                                </p>
                            {/if}
                            {#if deal.status === 'settled' && deal.settlement}
                                <p class="mt-1 text-sm text-stone-600">
                                    The buyer contested the delivery inside the inspection window;
                                    both sides agreed a mutual split, settled exactly once. No
                                    external arbitrator was involved.
                                </p>
                            {/if}

                            <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                <dt class="text-stone-500">What you bought</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {deal.status === 'refunded' ? 'Nothing — no delivery' : deal.item}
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
                                {:else if deal.status === 'settled' && deal.settlement}
                                    <dt class="text-stone-500">Refunded to you (buyer)</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.settlement.buyerShareXlm} XLM
                                    </dd>
                                    <dt class="text-stone-500">Paid to the store</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.settlement.storeShareXlm} XLM + {deal.settlement.guaranteeXlm} XLM guarantee returned
                                    </dd>
                                {:else}
                                    <dt class="text-stone-500">You got back</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {deal.priceXlm} XLM + {deal.guaranteeXlm} XLM guarantee
                                    </dd>
                                {/if}
                                {#if deal.contestReason}
                                    <dt class="text-stone-500">Contest reason (off-chain)</dt>
                                    <dd class="text-right font-semibold text-stone-900">{deal.contestReason}</dd>
                                    <dt class="text-stone-500">Reason hash (on-chain)</dt>
                                    <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                        {deal.contestReasonHash}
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
                {:else}
                    <div
                        role="tablist"
                        aria-label="Real assistants"
                        class="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
                    >
                        <button
                            type="button"
                            role="tab"
                            id="tab-real-keys"
                            aria-selected={realTab === 'keys'}
                            aria-controls="panel-real-keys"
                            onclick={() => (realTab = 'keys')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {realTab ===
                            'keys'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            Assistant keys
                        </button>
                        <button
                            type="button"
                            role="tab"
                            id="tab-real-negotiation"
                            aria-selected={realTab === 'negotiation'}
                            aria-controls="panel-real-negotiation"
                            onclick={() => (realTab = 'negotiation')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {realTab ===
                            'negotiation'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            Negotiation
                        </button>
                    </div>
                    {#if realTab === 'keys'}
                        <div id="panel-real-keys" role="tabpanel" aria-labelledby="tab-real-keys">
                            <AssistantKeys />
                        </div>
                    {:else}
                        <div
                            id="panel-real-negotiation"
                            role="tabpanel"
                            aria-labelledby="tab-real-negotiation"
                        >
                            <RealDealPanel />
                        </div>
                    {/if}
                {/if}
            </div>
        {/if}

        <footer class="pt-4 text-center text-xs text-stone-400">
            DealBond · testnet only, no real funds, no real keys · disposable demo wallets generated on
            the spot
        </footer>
    </main>
</div>
