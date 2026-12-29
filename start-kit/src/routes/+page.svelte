<!-- @component
     Main DealBond demo page: owns the simulated, real-assistant and passkey
     mode tabs, negotiation state and the owner approval/action controls.
-->
<script lang="ts">
    import { initLanguage, isPt, t } from '#lib/i18n/lang.svelte.js';
    import LanguageSelector from '#lib/components/LanguageSelector.svelte';
    import PasskeyDealFlow from '#lib/components/PasskeyDealFlow.svelte';
    import {
        itemLabel,
        localizedApprovalLines,
        localizedDeadlineLabel,
        localizedDemoMessages,
        localizedDestinationLabel,
        localizedInspectionLabel,
        translateDemoError,
    } from '#lib/i18n/translate.js';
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

    type DemoBusy =
        | 'negotiating'
        | 'approving'
        | 'delivering'
        | 'confirming'
        | 'contesting'
        | 'split-proposing'
        | 'split-accepting'
        | 'inspection-releasing'
        | 'claiming';

    let capXlm = $state<number>(DEFAULT_SPEND_CAP_XLM);
    let capInput = $state<string>(String(DEFAULT_SPEND_CAP_XLM));
    let scenario = $state<Scenario>('delivered');

    let outcome = $state<NegotiationResponse['outcome'] | null>(null);
    let approval = $state<ApprovalView | null>(null);
    let deal = $state<DealView | null>(null);

    let error = $state<string | null>(null);
    let busy = $state<DemoBusy | null>(null);
    let now = $state<number>(Math.floor(Date.now() / 1000));
    let autoClaimAttempted = $state(false);
    let autoInspectionAttempted = $state(false);
    // True only after the owner clicked "Approve and lock" and the escrow
    // opened. The automatic refund timer never runs before that.
    let ownerApproved = $state(false);
    let activeTab = $state<'intro' | 'demo'>('intro');
    let demoMode = $state<'sim' | 'real' | 'passkey'>('sim');
    let realTab = $state<'keys' | 'negotiation'>('keys');

    const explorerTx = 'https://stellar.expert/explorer/testnet/tx';
    const explorerContract = 'https://stellar.expert/explorer/testnet/contract';
    const SIM_STEP_INTERVAL_MS = 3000;
    const SIM_DIALOGUE_INTERVAL_MS = 3000;
    const SIM_TICK_MS = 500;
    // Small margin for clock skew between browser and ledger time before claiming.
    const CLAIM_MARGIN_SECONDS = 2;
    let autoPacingTimer: ReturnType<typeof setTimeout> | null = null;
    let dialogueTimers: ReturnType<typeof setTimeout>[] = [];
    let autoNotBefore = 0;
    let visibleMessageCount = $state(0);
    let dialogueFinished = $state(false);
    let approvalReady = $state(false);

    const messages: ChatMessage[] = $derived(
        outcome
            ? isPt()
                ? (localizedDemoMessages(outcome) ?? outcome.messages)
                : outcome.messages
            : [],
    );
    const approvalLines = $derived(
        approval && outcome
            ? isPt()
                ? localizedApprovalLines(approval, outcome)
                : approval.plainLines
            : [],
    );
    const approvalDeadlineText = $derived(
        approval
            ? isPt() && outcome
                ? localizedDeadlineLabel(outcome)
                : approval.deadlineLabel
            : '',
    );
    const approvalInspectionText = $derived(
        approval
            ? isPt() && outcome
                ? localizedInspectionLabel(outcome)
                : approval.inspectionWindowLabel
            : '',
    );
    const approvalDestinationText = $derived(
        approval ? (isPt() ? localizedDestinationLabel(true) : approval.destinationLabel) : '',
    );
    const demoReason = $derived(
        t(STORE_RULES.contestDemoReason, 'O teclado chegou com a carcaça rachada.'),
    );

    function displayItem(item: string): string {
        return itemLabel(item, isPt());
    }

    function displayReason(reason: string | null): string {
        if (!reason) return '';
        if (reason === STORE_RULES.contestDemoReason) {
            return t(STORE_RULES.contestDemoReason, 'O teclado chegou com a carcaça rachada.');
        }
        return reason;
    }
    const controlsLocked = $derived(deal !== null);
    const countdown = $derived(
        deal && deal.status === 'open' && deal.scenario === 'missed'
            ? Math.max(0, deal.deadline - now)
            : null,
    );
    const inspectionCountdown = $derived(
        deal && deal.status === 'open' && deal.receiptHash && deal.inspectionEndsAt !== null
            ? Math.max(0, deal.inspectionEndsAt - now)
            : null,
    );

    onMount(() => {
        initLanguage();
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
                Date.now() >= autoNotBefore &&
                now >= deal.deadline + CLAIM_MARGIN_SECONDS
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
                Date.now() >= autoNotBefore &&
                now >= deal.inspectionEndsAt + CLAIM_MARGIN_SECONDS
            ) {
                autoInspectionAttempted = true;
                void claimInspectionRelease();
            }
        }, SIM_TICK_MS);
        return () => {
            clearInterval(timer);
            clearAutoPacing();
            clearDialoguePacing();
        };
    });

    function clearDialoguePacing() {
        for (const timer of dialogueTimers) clearTimeout(timer);
        dialogueTimers = [];
    }

    function resetDialoguePacing() {
        clearDialoguePacing();
        visibleMessageCount = 0;
        dialogueFinished = false;
        approvalReady = false;
    }

    function startDialoguePacing(count: number) {
        resetDialoguePacing();
        if (count <= 0) {
            dialogueFinished = true;
            dialogueTimers.push(
                setTimeout(() => {
                    approvalReady = true;
                }, SIM_DIALOGUE_INTERVAL_MS),
            );
            return;
        }
        visibleMessageCount = 1;
        if (count === 1) dialogueFinished = true;
        for (let index = 2; index <= count; index++) {
            dialogueTimers.push(
                setTimeout(
                    () => {
                        visibleMessageCount = index;
                        if (index === count) dialogueFinished = true;
                    },
                    (index - 1) * SIM_DIALOGUE_INTERVAL_MS,
                ),
            );
        }
        dialogueTimers.push(
            setTimeout(() => {
                approvalReady = true;
            }, count * SIM_DIALOGUE_INTERVAL_MS),
        );
    }

    function clearAutoPacing() {
        if (autoPacingTimer !== null) {
            clearTimeout(autoPacingTimer);
            autoPacingTimer = null;
        }
    }

    function nextPacedStep(): (() => Promise<void>) | null {
        if (!deal || deal.status !== 'open' || !ownerApproved || demoMode !== 'sim') return null;
        if (!deal.receiptHash) return deliverReceipt;
        if (deal.scenario === 'delivered') return confirmReceived;
        if (deal.scenario === 'silence') return null;
        if (deal.scenario === 'contest') {
            if (!deal.contestedAt) return contestDelivery;
            if (deal.splitBps === null) return proposeSplit;
            if (deal.splitProposedBy === 'buyer') return acceptSplit;
        }
        return null;
    }

    function scheduleNextPacedStep() {
        clearAutoPacing();
        if (!ownerApproved || busy || !deal || demoMode !== 'sim') return;
        if (deal.status !== 'open' || deal.scenario === 'missed') return;
        if (deal.scenario === 'silence' && deal.receiptHash) return;
        if (!nextPacedStep()) return;
        autoPacingTimer = setTimeout(() => {
            autoPacingTimer = null;
            if (busy || !ownerApproved || !deal || demoMode !== 'sim') return;
            const step = nextPacedStep();
            if (step) void step();
        }, SIM_STEP_INTERVAL_MS);
    }

    function markSimulatedStageDone() {
        autoNotBefore = Date.now() + SIM_STEP_INTERVAL_MS;
        scheduleNextPacedStep();
    }

    function selectDemoMode(mode: 'sim' | 'real' | 'passkey') {
        if (demoMode === mode) return;
        clearAutoPacing();
        demoMode = mode;
    }

    function selectTab(tab: 'intro' | 'demo') {
        clearAutoPacing();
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
        resetDialoguePacing();
        outcome = null;
        approval = null;
        error = null;
    }

    function selectScenario(value: Scenario) {
        if (controlsLocked || busy) return;
        clearAutoPacing();
        scenario = value;
        clearOutcome();
    }

    function onCapInput(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        capInput = input.value;
        if (controlsLocked) return;
        clearAutoPacing();
        const value = Number(capInput);
        if (Number.isFinite(value)) capXlm = value;
        clearOutcome();
    }

    async function startNegotiation() {
        if (busy) return;
        clearAutoPacing();
        resetDialoguePacing();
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
        autoNotBefore = 0;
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
        startDialoguePacing(res.outcome?.messages.length ?? 0);
    }

    async function approveDeal() {
        if (busy || !outcome || !approval || !outcome.agreed) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function deliverReceipt() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function confirmReceived() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function contestDelivery() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function proposeSplit() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function acceptSplit() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    async function claimInspectionRelease() {
        if (busy) return;
        clearAutoPacing();
        error = null;
        busy = 'inspection-releasing';
        const res = await post<{ ok: boolean; message?: string; deal?: DealView }>(
            '/api/demo/inspection-release',
            {},
        );
        busy = null;
        if (!res.ok || !res.deal) {
            error =
                res.message ?? 'The inspection release could not be claimed yet. Please try again.';
            return;
        }
        deal = res.deal;
        markSimulatedStageDone();
    }

    async function claimRefund() {
        if (busy) return;
        clearAutoPacing();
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
        markSimulatedStageDone();
    }

    function resetDemo() {
        if (busy) return;
        clearAutoPacing();
        resetDialoguePacing();
        autoNotBefore = 0;
        deal = null;
        outcome = null;
        approval = null;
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
        return new Date(unix * 1000).toLocaleString(isPt() ? 'pt-BR' : 'en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    }

    function modeLabel(deal: DealView): string {
        if (deal.txMode === 'sponsored') {
            return t(
                'Fees sponsored by the OpenZeppelin relayer',
                'Taxas patrocinadas pelo relayer OpenZeppelin',
            );
        }
        if (deal.txMode === 'direct') {
            return t(
                'Submitted directly to Stellar testnet (relayer not used)',
                'Enviado direto para a testnet Stellar (relayer não usado)',
            );
        }
        return t(
            'Mixed: some transactions sponsored, some submitted directly',
            'Misto: algumas transações patrocinadas, outras enviadas direto',
        );
    }

    const txLabels = $derived<
        {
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
        }[]
    >([
        { key: 'open', label: t('Escrow opened (two locks)', 'Escrow aberto (duas travas)') },
        {
            key: 'receipt',
            label: t("Store's signed receipt recorded", 'Recibo assinado da loja registrado'),
        },
        {
            key: 'release',
            label: t(
                'Buyer confirmed "received" — payment released',
                'Comprador confirmou "recebi" — pagamento liberado',
            ),
        },
        {
            key: 'inspectionRelease',
            label: t(
                'Inspection window ended — silence released payment to the store',
                'Janela de inspeção terminou — silêncio liberou o pagamento para a loja',
            ),
        },
        {
            key: 'contest',
            label: t(
                'Buyer contested delivery — reason hash recorded',
                'Comprador contestou a entrega — hash do motivo registrado',
            ),
        },
        {
            key: 'splitPropose',
            label: t('Mutual split proposal recorded', 'Proposta de divisão mútua registrada'),
        },
        {
            key: 'splitSettle',
            label: t('Split accepted — payment settled', 'Divisão aceita — pagamento liquidado'),
        },
        {
            key: 'refund',
            label: t(
                'Deadline missed — refund with guarantee',
                'Prazo vencido — reembolso com garantia',
            ),
        },
    ]);
</script>

<svelte:head>
    <title
        >{t(
            'DealBond — Your agent makes the deal. Stellar makes sure both sides keep it.',
            'DealBond — Seu agente faz o acordo. A Stellar garante que os dois lados cumpram.',
        )}</title
    >
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-4 md:px-8 md:py-6">
    <header class="flex items-center justify-between gap-2 sm:gap-3">
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
            <h1 class="sr-only">{t('DealBond', 'DealBond')}</h1>
            <img
                src="/dealbond-logo.svg"
                alt={t('DealBond', 'DealBond')}
                class="h-8 w-auto flex-none sm:h-10 lg:h-14"
            />
            <div class="min-w-0">
                <p
                    class="text-[10px] leading-tight font-semibold tracking-normal text-[#B3141F] uppercase sm:text-xs sm:tracking-wide md:text-sm"
                >
                    <a
                        href="https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="underline decoration-[#B3141F]/40 underline-offset-2 transition hover:decoration-[#B3141F]"
                    >
                        <span class="block sm:inline">Stellar Hacks:</span>
                        <span class="block sm:inline">Full Orbit</span>
                    </a>
                    <span class="hidden sm:inline">
                        · {t('Testnet demo', 'Demo na testnet')}
                    </span>
                </p>
                <p class="mt-1 hidden max-w-xl text-sm text-stone-600 md:block">
                    {t(
                        'Your agent makes the deal. Stellar makes sure both sides keep it.',
                        'Seu agente faz o acordo. A Stellar garante que os dois lados cumpram.',
                    )}
                </p>
            </div>
        </div>
        <div class="flex flex-none items-center gap-1.5 sm:gap-2">
            <LanguageSelector />
            <a
                href="https://github.com/mabesi/dealbond"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('DealBond project on GitHub', 'Projeto DealBond no GitHub')}
                title={t('DealBond project on GitHub', 'Projeto DealBond no GitHub')}
                class="inline-flex h-10 w-10 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white text-sm font-semibold text-stone-700 shadow-sm transition hover:border-stone-400 hover:text-stone-900 lg:w-auto lg:px-3.5"
            >
                <svg
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    fill="currentColor"
                    aria-hidden="true"
                    class="flex-none"
                >
                    <path
                        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                    />
                </svg>
                <span class="hidden lg:inline">{t('View on GitHub', 'Ver no GitHub')}</span>
            </a>
        </div>
    </header>

    <main class="mt-6 space-y-6 md:mt-8">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div
                role="tablist"
                aria-label={t('DealBond', 'DealBond')}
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
                    {t('How it works', 'Como funciona')}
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
                    {t('Live demo', 'Demo ao vivo')}
                </button>
            </div>
            <p class="text-xs text-stone-500">
                {activeTab === 'intro'
                    ? t(
                          'New here? Here is the whole flow in pictures.',
                          'Novo por aqui? Veja o fluxo inteiro em imagens.',
                      )
                    : t(
                          'Stellar testnet only · no real funds · disposable demo wallets',
                          'Só testnet Stellar · sem fundos reais · carteiras demo descartáveis',
                      )}
            </p>
        </div>

        {#if activeTab === 'intro'}
            <div id="panel-intro" role="tabpanel" aria-labelledby="tab-intro" class="space-y-6">
                <!-- Hero + visual flow diagram -->
                <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
                    <p class="text-xs font-bold uppercase tracking-wide text-[#B3141F]">
                        {t('How it works', 'Como funciona')}
                    </p>
                    <h2 class="mt-1 max-w-3xl text-2xl font-bold text-stone-900 md:text-3xl">
                        {t('What is DealBond?', 'O que é o DealBond?')}
                    </h2>
                    <p class="mt-2 text-sm font-bold text-stone-800 md:text-base">
                        {t(
                            'Your agent makes the deal. Stellar makes sure both sides keep it.',
                            'Seu agente faz o acordo. A Stellar garante que os dois lados cumpram.',
                        )}
                    </p>
                    <p class="mt-1 max-w-3xl text-sm leading-relaxed text-stone-600">
                        {t(
                            'Two AI assistants agree on a purchase. You approve a plain-language deal with delivery deadline, inspection window and 20% store guarantee. A timely receipt starts the inspection window: confirm inside it, contest the delivery with a reason, or stay silent (release to the store). A contest freezes automatic outcomes until both sides settle; with no timely receipt, the deadline refunds you plus the guarantee.',
                            'Dois assistentes de IA combinam uma compra. Você aprova um acordo em linguagem simples com prazo de entrega, janela de inspeção e garantia de 20% da loja. Um recibo no prazo inicia a janela de inspeção: confirme dentro dela, conteste a entrega com um motivo ou fique em silêncio (liberação para a loja). Uma contestação congela os desfechos automáticos até os dois lados resolverem; sem recibo no prazo, o vencimento devolve seu valor mais a garantia.',
                        )}
                    </p>

                    <div
                        class="mt-6 rounded-2xl bg-[#FAF7F2] p-4 md:p-6"
                        aria-label={t('DealBond flow diagram', 'Diagrama do fluxo DealBond')}
                    >
                        <div class="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
                            <div class="rounded-2xl border border-stone-200 bg-white p-4">
                                <div class="flex items-center gap-2">
                                    <span
                                        class="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-[#F2B84B]"
                                    >
                                        <MessagesSquare size={20} />
                                    </span>
                                    <span class="text-xs font-bold text-[#B3141F]">
                                        {t('1 · Negotiate', '1 · Negociar')}
                                    </span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">
                                    {t('Assistants negotiate', 'Assistentes negociam')}
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                    {t(
                                        "Inside the store's rules and your spending cap.",
                                        'Dentro das regras da loja e do seu teto de gasto.',
                                    )}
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
                                    <span class="text-xs font-bold text-[#B3141F]">
                                        {t('2 · Approve', '2 · Aprovar')}
                                    </span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">
                                    {t('You approve', 'Você aprova')}
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                    {t(
                                        'Readable deal: item, price, deadline, 20% guarantee, destination.',
                                        'Acordo legível: item, preço, prazo, garantia de 20%, destino.',
                                    )}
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
                                    <span class="text-xs font-bold text-[#B3141F]">
                                        {t('3 · Lock', '3 · Travar')}
                                    </span>
                                </div>
                                <p class="mt-2 text-sm font-bold text-stone-900">
                                    {t('Escrow locks both sides', 'O escrow trava os dois lados')}
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                    {t(
                                        "Your payment + the store's 20% guarantee, in one contract.",
                                        'Seu pagamento + a garantia de 20% da loja, em um contrato.',
                                    )}
                                </p>
                            </div>
                        </div>

                        <p
                            class="mt-5 text-center text-[11px] font-bold uppercase tracking-wide text-stone-400"
                        >
                            {t(
                                'After the lock, one of four endings',
                                'Depois da trava, um de quatro desfechos',
                            )}
                        </p>
                        <div class="mt-2 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                            <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <div class="flex items-center gap-2">
                                    <PackageCheck size={22} class="text-emerald-700" />
                                    <p class="text-sm font-bold text-emerald-950">
                                        {t('4a · Delivery confirmed', '4a · Entrega confirmada')}
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-emerald-900">
                                    <CircleCheck
                                        size={18}
                                        class="mt-0.5 flex-none text-emerald-700"
                                    />
                                    {t(
                                        'Store\'s signed receipt on time + your "received" confirmation inside the inspection window release the payment; the store gets its guarantee back.',
                                        'O recibo assinado da loja no prazo + sua confirmação "recebi" dentro da janela de inspeção liberam o pagamento; a loja recupera a garantia.',
                                    )}
                                </p>
                            </div>
                            <div class="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                                <div class="flex items-center gap-2">
                                    <ShieldCheck size={22} class="text-amber-700" />
                                    <p class="text-sm font-bold text-amber-950">
                                        {t('4b · Inspection window', '4b · Janela de inspeção')}
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-amber-900">
                                    <Clock size={18} class="mt-0.5 flex-none text-amber-700" />
                                    {t(
                                        'A timely receipt opens the inspection window. Confirm inside it; silence until it ends releases the payment and guarantee to the store.',
                                        'Um recibo no prazo abre a janela de inspeção. Confirme dentro dela; o silêncio até o fim libera o pagamento e a garantia para a loja.',
                                    )}
                                </p>
                            </div>
                            <div class="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                                <div class="flex items-center gap-2">
                                    <Clock size={22} class="text-sky-700" />
                                    <p class="text-sm font-bold text-sky-950">
                                        {t('4c · Deadline missed', '4c · Prazo vencido')}
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-sky-900">
                                    <RotateCcw size={18} class="mt-0.5 flex-none text-sky-700" />
                                    {t(
                                        "No timely receipt: you get your payment back plus the store's 20% guarantee.",
                                        'Sem recibo no prazo: você recebe seu pagamento de volta mais a garantia de 20% da loja.',
                                    )}
                                </p>
                            </div>
                            <div class="rounded-2xl border border-violet-200 bg-violet-50 p-4">
                                <div class="flex items-center gap-2">
                                    <ShieldCheck size={22} class="text-violet-700" />
                                    <p class="text-sm font-bold text-violet-950">
                                        {t('4d · Delivery contested', '4d · Entrega contestada')}
                                    </p>
                                </div>
                                <p class="mt-2 flex items-start gap-2 text-sm text-violet-900">
                                    <Handshake size={18} class="mt-0.5 flex-none text-violet-700" />
                                    {t(
                                        'Buyer contests with a reason inside the window; both sides settle by store acceptance, buyer withdrawal or a mutual split. No agreement keeps funds locked (no arbitrator).',
                                        'O comprador contesta com um motivo dentro da janela; os lados liquidam por aceite da loja, desistência do comprador ou divisão mútua. Sem acordo, os fundos ficam travados (sem árbitro).',
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Tools -->
                <div>
                    <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                        {t('Tools used', 'Ferramentas usadas')}
                    </h3>
                    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Globe size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">
                                {t('Stellar testnet', 'Testnet Stellar')}
                            </p>
                            <p class="mt-1 text-xs text-stone-600">
                                {t(
                                    'Practice network. No real funds.',
                                    'Rede de prática. Sem fundos reais.',
                                )}
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Blocks size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">
                                {t('Soroban contract', 'Contrato Soroban')}
                            </p>
                            <p class="mt-1 text-xs text-stone-600">
                                {t(
                                    'One contract holds both locks: payment + guarantee.',
                                    'Um contrato guarda as duas travas: pagamento + garantia.',
                                )}
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Rocket size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">
                                {t('NearX Start Kit', 'Start Kit NearX')}
                            </p>
                            <p class="mt-1 text-xs text-stone-600">
                                {t(
                                    'The web app base we built on.',
                                    'A base de aplicativo web em que construímos.',
                                )}
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <KeyRound size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">
                                {t('Passkey', 'Passkey')}
                            </p>
                            <p class="mt-1 text-xs text-stone-600">
                                {t(
                                    'No seed phrase. The passkey flow creates a disposable smart account and signs the deal approval on this device.',
                                    'Sem frase semente. O fluxo com passkey cria uma smart account descartável e assina a aprovação do acordo neste dispositivo.',
                                )}
                            </p>
                        </div>
                        <div class="rounded-2xl border border-stone-200 bg-white p-4">
                            <Send size={22} class="text-[#B3141F]" />
                            <p class="mt-2 text-sm font-bold text-stone-900">
                                {t('OpenZeppelin relayer', 'Relayer OpenZeppelin')}
                            </p>
                            <p class="mt-1 text-xs text-stone-600">
                                {t(
                                    'Covers network fees when set; the demo works without it too.',
                                    'Cobre as taxas de rede quando configurado; a demo funciona sem ele também.',
                                )}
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
                                {t('Scene A · Delivery confirmed', 'Cena A · Entrega confirmada')}
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    1
                                </span>
                                <span>
                                    {t('Pick', 'Escolha')}
                                    <strong>
                                        {t('Delivery confirmed', 'Entrega confirmada')}
                                    </strong>{t(
                                        ', keep the cap at 10 XLM, click',
                                        ', mantenha o teto em 10 XLM, clique em',
                                    )}
                                    <strong>{t('Start negotiation', 'Iniciar negociação')}</strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    2
                                </span>
                                <span>
                                    {t('Read the deal, click', 'Leia o acordo, clique em')}
                                    <strong>
                                        {t(
                                            'Approve and lock 10.00 XLM',
                                            'Aprovar e travar 10,00 XLM',
                                        )}
                                    </strong>
                                    (or <strong>{t('Decline', 'Recusar')}</strong>
                                    {t('— nothing locks).', '— nada é travado).')}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    3
                                </span>
                                <span>
                                    {t('Click', 'Clique em')}
                                    <strong>
                                        {t(
                                            'Store delivers and signs the receipt',
                                            'A loja entrega e assina o recibo',
                                        )}
                                    </strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    4
                                </span>
                                <span>
                                    {t('Click', 'Clique em')}
                                    <strong>
                                        {t(
                                            'Confirm "received" and release payment',
                                            'Confirmar "recebi" e liberar o pagamento',
                                        )}
                                    </strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white"
                                >
                                    5
                                </span>
                                <span>
                                    {t(
                                        'See the receipt: item, store, amount, deal hash and transaction links.',
                                        'Veja o recibo: item, loja, valor, hash do acordo e links das transações.',
                                    )}
                                </span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <Clock size={22} class="text-sky-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                {t(
                                    'Scene B · Deadline missed · guarantee',
                                    'Cena B · Prazo vencido · garantia',
                                )}
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    1
                                </span>
                                <span>
                                    {t('Pick', 'Escolha')}
                                    <strong>
                                        {t(
                                            'Deadline missed · guarantee',
                                            'Prazo vencido · garantia',
                                        )}
                                    </strong>{t(
                                        ', keep the cap at 10 XLM, click',
                                        ', mantenha o teto em 10 XLM, clique em',
                                    )}
                                    <strong>{t('Start negotiation', 'Iniciar negociação')}</strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    2
                                </span>
                                <span>
                                    {t(
                                        'Nothing locks yet: click',
                                        'Nada é travado ainda: clique em',
                                    )}
                                    <strong>
                                        {t(
                                            'Approve and lock 10.00 XLM',
                                            'Aprovar e travar 10,00 XLM',
                                        )}
                                    </strong>
                                    (or <strong>{t('Decline', 'Recusar')}</strong>).
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    3
                                </span>
                                <span>
                                    {t(
                                        'Escrow is locked; the store does not deliver. A 20-second demo deadline counts down.',
                                        'O escrow está travado; a loja não entrega. Um prazo demo de 20 segundos faz a contagem regressiva.',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    4
                                </span>
                                <span>
                                    {t(
                                        'Refund is claimed automatically: 10.00 XLM + 2.00 XLM guarantee come back to you.',
                                        'O reembolso é pedido automaticamente: 10,00 XLM + 2,00 XLM de garantia voltam para você.',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white"
                                >
                                    5
                                </span>
                                <span>
                                    {t(
                                        'See the refund receipt with deal hash and transaction links.',
                                        'Veja o recibo de reembolso com hash do acordo e links das transações.',
                                    )}
                                </span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <ShieldCheck size={22} class="text-amber-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                {t(
                                    'Scene C · Delivered on time · buyer silent',
                                    'Cena C · Entrega no prazo · comprador silencioso',
                                )}
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    1
                                </span>
                                <span>
                                    {t('Pick', 'Escolha')}
                                    <strong>
                                        {t(
                                            'Delivered on time · buyer silent',
                                            'Entrega no prazo · comprador silencioso',
                                        )}
                                    </strong>{t(
                                        ', keep the cap at 10 XLM, click',
                                        ', mantenha o teto em 10 XLM, clique em',
                                    )}
                                    <strong>{t('Start negotiation', 'Iniciar negociação')}</strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    2
                                </span>
                                <span>
                                    {t(
                                        'Read the deal including the inspection window, then click',
                                        'Leia o acordo incluindo a janela de inspeção e clique em',
                                    )}
                                    <strong>
                                        {t(
                                            'Approve and lock 10.00 XLM',
                                            'Aprovar e travar 10,00 XLM',
                                        )}
                                    </strong>
                                    (or <strong>{t('Decline', 'Recusar')}</strong>).
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    3
                                </span>
                                <span>
                                    {t('Click', 'Clique em')}
                                    <strong>
                                        {t(
                                            'Store delivers and signs the receipt',
                                            'A loja entrega e assina o recibo',
                                        )}
                                    </strong>{t(
                                        '; the 20-second demo inspection window starts.',
                                        '; a janela de inspeção demo de 20 segundos começa.',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    4
                                </span>
                                <span>
                                    {t(
                                        'Stay silent: when the window ends, the payment and guarantee are released to the store automatically.',
                                        'Fique em silêncio: quando a janela termina, o pagamento e a garantia são liberados automaticamente para a loja.',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-amber-600 text-xs font-bold text-white"
                                >
                                    5
                                </span>
                                <span>
                                    {t(
                                        'See the receipt: store paid after the inspection window, with deal hash and transaction links.',
                                        'Veja o recibo: loja paga após a janela de inspeção, com hash do acordo e links das transações.',
                                    )}
                                </span>
                            </li>
                        </ol>
                    </div>

                    <div class="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6">
                        <div class="flex items-center gap-2">
                            <ShieldCheck size={22} class="text-violet-700" />
                            <h3 class="text-base font-bold text-stone-900">
                                {t(
                                    'Scene D · Delivered on time · buyer contests',
                                    'Cena D · Entrega no prazo · comprador contesta',
                                )}
                            </h3>
                        </div>
                        <ol class="mt-4 space-y-3 text-sm text-stone-700">
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    1
                                </span>
                                <span>
                                    {t('Pick', 'Escolha')}
                                    <strong>
                                        {t(
                                            'Delivered on time · buyer contests',
                                            'Entrega no prazo · comprador contesta',
                                        )}
                                    </strong>{t(
                                        ', keep the cap at 10 XLM, click',
                                        ', mantenha o teto em 10 XLM, clique em',
                                    )}
                                    <strong>{t('Start negotiation', 'Iniciar negociação')}</strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    2
                                </span>
                                <span>
                                    {t(
                                        'Read the deal including the inspection window, then click',
                                        'Leia o acordo incluindo a janela de inspeção e clique em',
                                    )}
                                    <strong>
                                        {t(
                                            'Approve and lock 10.00 XLM',
                                            'Aprovar e travar 10,00 XLM',
                                        )}
                                    </strong>.
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    3
                                </span>
                                <span>
                                    {t('Click', 'Clique em')}
                                    <strong>
                                        {t(
                                            'Store delivers and signs the receipt',
                                            'A loja entrega e assina o recibo',
                                        )}
                                    </strong>{t(', then', ', depois')}
                                    <strong>
                                        {t(
                                            'Buyer contests the delivery',
                                            'Comprador contesta a entrega',
                                        )}
                                    </strong>
                                    {t(
                                        'with the readable reason (only its hash goes on-chain).',
                                        'com o motivo legível (só o hash vai on-chain).',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#1F1A17] text-xs font-bold text-white"
                                >
                                    4
                                </span>
                                <span>
                                    {t('Buyer proposes a', 'O comprador propõe uma')}
                                    <strong>{t('70/30 split', 'divisão 70/30')}</strong>{t(
                                        '; store accepts the same split.',
                                        '; a loja aceita a mesma divisão.',
                                    )}
                                </span>
                            </li>
                            <li class="flex gap-3">
                                <span
                                    class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white"
                                >
                                    5
                                </span>
                                <span>
                                    {t(
                                        'See the split settlement receipt: buyer refund share, store share, returned guarantee, reason hash and transaction links.',
                                        'Veja o recibo da liquidação: parte devolvida ao comprador, parte da loja, garantia devolvida, hash do motivo e links das transações.',
                                    )}
                                </span>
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
                            <strong class="text-stone-800">{t('Tip:', 'Dica:')}</strong>
                            {t(
                                'set the cap to 9 XLM to see the assistant stop and ask you instead of going over your cap. Every step shows its testnet explorer link on screen as soon as it happens.',
                                'defina o teto em 9 XLM para ver o assistente parar e perguntar a você em vez de passar do seu teto. Cada passo mostra seu link no explorer da testnet na tela assim que acontece.',
                            )}
                        </span>
                    </p>
                    <button
                        type="button"
                        onclick={() => selectTab('demo')}
                        class="flex items-center gap-2 rounded-xl bg-[#B3141F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18]"
                    >
                        {t('Open the live demo', 'Abrir a demo ao vivo')}
                        <ArrowRight size={16} />
                    </button>
                </div>
            </div>
        {:else}
            <div id="panel-demo" role="tabpanel" aria-labelledby="tab-demo" class="space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div
                        role="group"
                        aria-label={t('Demo mode', 'Modo da demo')}
                        class="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
                    >
                        <button
                            type="button"
                            aria-pressed={demoMode === 'sim'}
                            onclick={() => selectDemoMode('sim')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {demoMode ===
                            'sim'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            {t('Simulated scene', 'Cena simulada')}
                        </button>
                        <button
                            type="button"
                            aria-pressed={demoMode === 'real'}
                            onclick={() => selectDemoMode('real')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {demoMode ===
                            'real'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            {t('Real assistants', 'Assistentes reais')}
                        </button>
                        <button
                            type="button"
                            aria-pressed={demoMode === 'passkey'}
                            onclick={() => selectDemoMode('passkey')}
                            class="rounded-xl px-4 py-2 text-sm font-bold transition {demoMode ===
                            'passkey'
                                ? 'bg-[#1F1A17] text-white'
                                : 'text-stone-600 hover:bg-stone-50'}"
                        >
                            {t('Passkey approval', 'Aprovação com passkey')}
                        </button>
                    </div>
                    <p class="text-xs text-stone-500">
                        {demoMode === 'sim'
                            ? t(
                                  'Visitor demonstration with two simulated assistants.',
                                  'Demonstração para visitantes com dois assistentes simulados.',
                              )
                            : demoMode === 'real'
                              ? t(
                                    'Two real assistants connect through the API with their own keys.',
                                    'Dois assistentes reais se conectam pela API com as próprias chaves.',
                                )
                              : t(
                                    'Owner approves the readable deal with a device passkey and submits it through the OpenZeppelin relayer.',
                                    'O dono aprova o acordo legível com a passkey do dispositivo e o envia pela relayer OpenZeppelin.',
                                )}
                    </p>
                </div>

                {#if demoMode === 'sim'}
                    {#if error}
                        <div
                            role="alert"
                            class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm"
                        >
                            {isPt() ? translateDemoError(error) : error}
                        </div>
                    {/if}

                    <div class="scroll-mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                        <!-- LEFT: negotiation -->
                        <section class="space-y-6">
                            <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                                <h2 class="text-lg font-bold text-stone-900">
                                    {t(
                                        '1. The two assistants negotiate',
                                        '1. Os dois assistentes negociam',
                                    )}
                                </h2>
                                <p class="mt-1 text-sm text-stone-600">
                                    {t(
                                        "One buyer assistant and one store assistant agree on a purchase inside the store's rules and your spending cap.",
                                        'Um assistente do comprador e um assistente da loja combinam uma compra dentro das regras da loja e do seu teto de gasto.',
                                    )}
                                </p>

                                <div class="mt-5 grid gap-4">
                                    <div>
                                        <span
                                            class="text-xs font-semibold uppercase tracking-wide text-stone-500"
                                        >
                                            {t('Demo outcome', 'Desfecho da demo')}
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
                                                    {t('Delivery confirmed', 'Entrega confirmada')}
                                                </span>
                                                <span class="mt-1 block text-xs text-stone-600">
                                                    {t(
                                                        'Signed receipt + "received" releases payment to the store.',
                                                        'Recibo assinado + "recebi" libera o pagamento para a loja.',
                                                    )}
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
                                                    {t(
                                                        'Deadline missed · guarantee',
                                                        'Prazo vencido · garantia',
                                                    )}
                                                </span>
                                                <span class="mt-1 block text-xs text-stone-600">
                                                    {t(
                                                        "No delivery: you get the amount back plus the store's 20% guarantee.",
                                                        'Sem entrega: você recebe o valor de volta mais a garantia de 20% da loja.',
                                                    )}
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
                                                    {t(
                                                        'Delivered on time · buyer silent',
                                                        'Entrega no prazo · comprador silencioso',
                                                    )}
                                                </span>
                                                <span class="mt-1 block text-xs text-stone-600">
                                                    {t(
                                                        'A timely receipt opens the inspection window; silence releases the payment to the store.',
                                                        'Um recibo no prazo abre a janela de inspeção; o silêncio libera o pagamento para a loja.',
                                                    )}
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
                                                    {t(
                                                        'Delivered on time · buyer contests',
                                                        'Entrega no prazo · comprador contesta',
                                                    )}
                                                </span>
                                                <span class="mt-1 block text-xs text-stone-600">
                                                    {t(
                                                        'Buyer contests with a readable reason inside the inspection window; both sides agree a 70/30 split.',
                                                        'O comprador contesta com um motivo legível dentro da janela de inspeção; os dois lados concordam com uma divisão 70/30.',
                                                    )}
                                                </span>
                                            </button>
                                        </div>
                                    </div>

                                    <label class="block">
                                        <span
                                            class="text-xs font-semibold uppercase tracking-wide text-stone-500"
                                        >
                                            {t(
                                                'Your spending cap for this purchase (XLM)',
                                                'Seu teto de gasto para esta compra (XLM)',
                                            )}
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
                                                {t(
                                                    'Above the cap, the assistant stops and asks you. Nothing pays on its own.',
                                                    'Acima do teto, o assistente para e pergunta a você. Nada é pago sozinho.',
                                                )}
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
                                                    ? t('Negotiating…', 'Negociando…')
                                                    : outcome
                                                      ? t(
                                                            'Run negotiation again',
                                                            'Negociar novamente',
                                                        )
                                                      : t(
                                                            'Start negotiation',
                                                            'Iniciar negociação',
                                                        )}
                                            </button>
                                            {#if outcome}
                                                <button
                                                    type="button"
                                                    onclick={resetDemo}
                                                    disabled={busy !== null}
                                                    class="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                                                >
                                                    {t('Clear', 'Limpar')}
                                                </button>
                                            {/if}
                                        </div>
                                    {/if}
                                </div>
                            </div>

                            {#if visibleMessageCount > 0}
                                <div
                                    class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
                                >
                                    <div class="flex items-center justify-between">
                                        <h3
                                            class="text-sm font-bold uppercase tracking-wide text-stone-500"
                                        >
                                            {t(
                                                'Assistant conversation',
                                                'Conversa dos assistentes',
                                            )}
                                        </h3>
                                        <span class="text-xs text-stone-400">
                                            {t('Simulated assistants', 'Assistentes simulados')}
                                        </span>
                                    </div>
                                    <div class="mt-4 space-y-3">
                                        {#each messages.slice(0, visibleMessageCount) as message (`${message.from}:${message.text}`)}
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
                                                        {message.from === 'buyer'
                                                            ? t(
                                                                  'Buyer assistant',
                                                                  'Assistente do comprador',
                                                              )
                                                            : t(
                                                                  'Store assistant',
                                                                  'Assistente da loja',
                                                              )}
                                                    </span>
                                                    {message.text.replace(
                                                        /^(?:(?:Buyer|Store) assistant|Assistente da loja|Assistente do comprador): /,
                                                        '',
                                                    )}
                                                </div>
                                            </div>
                                        {/each}
                                    </div>

                                    {#if outcome?.needsCapApproval && dialogueFinished}
                                        <div
                                            class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                                        >
                                            <p class="font-bold">
                                                {t(
                                                    'Stopped at your spending cap — nothing was paid.',
                                                    'Parou no seu teto de gasto — nada foi pago.',
                                                )}
                                            </p>
                                            <p class="mt-1">
                                                {t(
                                                    "The store's best price is",
                                                    'O melhor preço da loja é',
                                                )}
                                                {outcome.priceXlm} XLM{t(
                                                    ', above your cap of',
                                                    ', acima do seu teto de',
                                                )}
                                                {outcome.capXlm} XLM.
                                                {t(
                                                    "The store's limits are fixed before the negotiation, so a price outside the agreement never executes on its own. Raise the cap above the input and run the negotiation again if you want to continue.",
                                                    'Os limites da loja são fixados antes da negociação, então um preço fora do acordo nunca é executado sozinho. Aumente o teto acima do valor informado e faça a negociação novamente se quiser continuar.',
                                                )}
                                            </p>
                                        </div>
                                    {/if}
                                </div>
                            {/if}

                            <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                                <h3
                                    class="text-sm font-bold uppercase tracking-wide text-stone-500"
                                >
                                    {t(
                                        "Store's price and delivery rules",
                                        'Preços e regras de entrega da loja',
                                    )}
                                </h3>
                                <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                    <dt class="text-stone-500">{t('Item', 'Item')}</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {displayItem(STORE_RULES.item)}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t('List price', 'Preço de tabela')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {STORE_RULES.listPriceXlm}.00 XLM
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Lowest price the store accepts',
                                            'Menor preço que a loja aceita',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {STORE_RULES.floorPriceXlm}.00 XLM
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t('Store guarantee', 'Garantia da loja')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {STORE_RULES.guaranteePercent}% {t(
                                            'of the deal',
                                            'do acordo',
                                        )}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Delivery window (confirmed scene)',
                                            'Janela de entrega (cena confirmada)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {Math.round(STORE_RULES.deliveryDeadlineSeconds / 60)}
                                        {t('minutes', 'minutos')}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Demo deadline (missed scene)',
                                            'Prazo demo (cena vencida)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {STORE_RULES.missedDeadlineSeconds}
                                        {t('seconds', 'segundos')}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Inspection window (deal term)',
                                            'Janela de inspeção (termo do acordo)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {Math.round(STORE_RULES.inspectionWindowSeconds / 60)}
                                        {t('minutes', 'minutos')} · {STORE_RULES.silenceInspectionWindowSeconds}s
                                        {t('in the silent scene', 'na cena silenciosa')}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t('Demo contest split', 'Divisão demo da contestação')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {STORE_RULES.contestDemoBuyerShareBps / 100}%
                                        {t(
                                            'back to buyer · remainder + 20% guarantee to store',
                                            'de volta ao comprador · restante + garantia de 20% para a loja',
                                        )}
                                    </dd>
                                </dl>
                            </div>
                        </section>

                        <!-- RIGHT: deal, approval, receipt -->
                        <section class="space-y-6">
                            {#if !outcome && !deal}
                                <div
                                    class="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-8 text-center"
                                >
                                    <p class="text-sm font-semibold text-stone-700">
                                        {t(
                                            'Start the negotiation on the left.',
                                            'Inicie a negociação à esquerda.',
                                        )}
                                    </p>
                                    <p class="mx-auto mt-2 max-w-md text-sm text-stone-500">
                                        {t(
                                            "The assistants will agree a deal inside the store's rules and your cap. You then approve a readable summary before anything is locked on Stellar testnet.",
                                            'Os assistentes vão combinar um acordo dentro das regras da loja e do seu teto. Depois você aprova um resumo legível antes de qualquer coisa ser travada na testnet Stellar.',
                                        )}
                                    </p>
                                </div>
                            {/if}

                            {#if outcome?.agreed && approvalReady && !deal && approval}
                                <div
                                    class="rounded-3xl border-2 border-[#B3141F]/30 bg-white p-6 shadow-sm"
                                >
                                    <div class="flex items-center gap-2">
                                        <span
                                            class="rounded-full bg-[#B3141F]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#B3141F]"
                                        >
                                            {t(
                                                'Owner approval required',
                                                'Aprovação do dono necessária',
                                            )}
                                        </span>
                                    </div>
                                    <h2 class="mt-3 text-xl font-bold text-stone-900">
                                        {t('Readable agreement', 'Acordo legível')}
                                    </h2>

                                    <dl
                                        class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-[#FAF7F2] p-4 text-sm"
                                    >
                                        <dt class="text-stone-500">{t('Item', 'Item')}</dt>
                                        <dd class="text-right font-bold text-stone-900">
                                            {displayItem(STORE_RULES.item)}
                                        </dd>
                                        <dt class="text-stone-500">{t('Price', 'Preço')}</dt>
                                        <dd class="text-right font-bold text-stone-900">
                                            {approval.amountXlm} XLM
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t('Delivery deadline', 'Prazo de entrega')}
                                        </dt>
                                        <dd class="text-right font-bold text-stone-900">
                                            {approvalDeadlineText}
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t('Inspection window', 'Janela de inspeção')}
                                        </dt>
                                        <dd class="text-right font-bold text-stone-900">
                                            {approvalInspectionText}
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t('Store guarantee (20%)', 'Garantia da loja (20%)')}
                                        </dt>
                                        <dd class="text-right font-bold text-stone-900">
                                            {approval.guaranteeXlm} XLM
                                        </dd>
                                        <dt class="text-stone-500">{t('Paid to', 'Pago para')}</dt>
                                        <dd
                                            class="min-w-0 break-all text-right font-semibold text-stone-900"
                                        >
                                            {approvalDestinationText}<br />
                                            <span
                                                class="font-mono text-xs font-normal text-stone-500"
                                            >
                                                {approval.destinationAddress}
                                            </span>
                                        </dd>
                                    </dl>

                                    <div
                                        class="mt-4 space-y-2 text-sm leading-relaxed text-stone-700"
                                    >
                                        {#each approvalLines as line (line)}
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
                                                ? t(
                                                      'Locking both sides on Stellar testnet…',
                                                      'Travando os dois lados na testnet Stellar…',
                                                  )
                                                : isPt()
                                                  ? `Aprovar e travar ${approval.amountXlm} XLM`
                                                  : `Approve and lock ${approval.amountXlm} XLM`}
                                        </button>
                                        <button
                                            type="button"
                                            onclick={resetDemo}
                                            disabled={busy !== null}
                                            class="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                                        >
                                            {t('Decline', 'Recusar')}
                                        </button>
                                    </div>
                                    <p class="mt-3 text-xs text-stone-500">
                                        {t(
                                            'Nothing moves until you approve. Your assistant never holds your key.',
                                            'Nada se move até você aprovar. Seu assistente nunca guarda sua chave.',
                                        )}
                                    </p>
                                </div>
                            {/if}

                            {#if deal}
                                <!-- Deal summary -->
                                <div
                                    class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
                                >
                                    <div class="flex flex-wrap items-center justify-between gap-2">
                                        <h2 class="text-xl font-bold text-stone-900">
                                            {t(
                                                'The deal on Stellar testnet',
                                                'O acordo na testnet Stellar',
                                            )}
                                        </h2>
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
                                                    ? t('Delivery contested', 'Entrega contestada')
                                                    : deal.receiptHash &&
                                                        deal.inspectionEndsAt !== null
                                                      ? t(
                                                            'Inspection window open',
                                                            'Janela de inspeção aberta',
                                                        )
                                                      : t('Locked in escrow', 'Travado no escrow')
                                                : deal.status === 'released'
                                                  ? deal.buyerReceived
                                                      ? t(
                                                            'Delivered · released',
                                                            'Entregue · liberado',
                                                        )
                                                      : t(
                                                            'Inspection ended · store paid',
                                                            'Inspeção encerrada · loja paga',
                                                        )
                                                  : deal.status === 'settled'
                                                    ? t(
                                                          'Contested · split settled',
                                                          'Contestado · divisão liquidada',
                                                      )
                                                    : t(
                                                          'Deadline missed · refunded',
                                                          'Prazo vencido · reembolsado',
                                                      )}
                                        </span>
                                    </div>

                                    <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                                        <dt class="text-stone-500">{t('Item', 'Item')}</dt>
                                        <dd class="text-right font-semibold text-stone-900">
                                            {displayItem(deal.item)}
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t(
                                                'Price locked by buyer (DealEscrow)',
                                                'Preço travado pelo comprador (DealEscrow)',
                                            )}
                                        </dt>
                                        <dd class="text-right font-semibold text-stone-900">
                                            {deal.priceXlm} XLM
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t(
                                                'Store guarantee locked (ResponseBond)',
                                                'Garantia da loja travada (ResponseBond)',
                                            )}
                                        </dt>
                                        <dd class="text-right font-semibold text-stone-900">
                                            {deal.guaranteeXlm} XLM (20%)
                                        </dd>
                                        <dt class="text-stone-500">{t('Deadline', 'Prazo')}</dt>
                                        <dd class="text-right font-semibold text-stone-900">
                                            {formatDeadline(deal.deadline)}
                                        </dd>
                                        <dt class="text-stone-500">
                                            {t(
                                                'Inspection window (deal term)',
                                                'Janela de inspeção (termo do acordo)',
                                            )}
                                        </dt>
                                        <dd class="text-right font-semibold text-stone-900">
                                            {deal.inspectionWindowSeconds}
                                            {t(
                                                'seconds after a timely receipt',
                                                'segundos após um recibo no prazo',
                                            )}
                                        </dd>
                                        {#if deal.inspectionEndsAt}
                                            <dt class="text-stone-500">
                                                {t(
                                                    'Inspection window ends',
                                                    'Fim da janela de inspeção',
                                                )}
                                            </dt>
                                            <dd class="text-right font-semibold text-stone-900">
                                                {formatDeadline(deal.inspectionEndsAt)}
                                            </dd>
                                        {/if}
                                        {#if deal.contestedAt}
                                            <dt class="text-stone-500">
                                                {t('Contest opened', 'Contestação aberta')}
                                            </dt>
                                            <dd class="text-right font-semibold text-stone-900">
                                                {formatDeadline(deal.contestedAt)}
                                            </dd>
                                            <dt class="text-stone-500">
                                                {t('Reason (off-chain)', 'Motivo (fora da cadeia)')}
                                            </dt>
                                            <dd class="text-right font-semibold text-stone-900">
                                                {displayReason(deal.contestReason)}
                                            </dd>
                                            <dt class="text-stone-500">
                                                {t(
                                                    'Reason hash (on-chain)',
                                                    'Hash do motivo (on-chain)',
                                                )}
                                            </dt>
                                            <dd
                                                class="break-all text-right font-mono text-[11px] text-stone-700"
                                            >
                                                {deal.contestReasonHash}
                                            </dd>
                                            {#if deal.splitBps !== null}
                                                <dt class="text-stone-500">
                                                    {t(
                                                        'Mutual split proposal',
                                                        'Proposta de divisão mútua',
                                                    )}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.splitBps / 100}%
                                                    {t(
                                                        'to buyer · remainder + guarantee to store',
                                                        'para o comprador · restante + garantia para a loja',
                                                    )}
                                                    {#if deal.splitProposedBy}({deal.splitProposedBy ===
                                                        'buyer'
                                                            ? t('buyer', 'comprador')
                                                            : t('store', 'loja')}
                                                        {t('assistant', 'assistente')}){/if}
                                                </dd>
                                            {/if}
                                        {/if}
                                        <dt class="text-stone-500">
                                            {t(
                                                'Deal hash (recorded on-chain)',
                                                'Hash do acordo (registrado on-chain)',
                                            )}
                                        </dt>
                                        <dd
                                            class="break-all text-right font-mono text-[11px] text-stone-700"
                                        >
                                            {deal.dealHash}
                                        </dd>
                                    </dl>

                                    <div
                                        class="mt-4 rounded-2xl bg-[#FAF7F2] p-4 text-xs text-stone-600"
                                    >
                                        <div class="flex items-center justify-between gap-2">
                                            <span class="font-semibold text-stone-700">
                                                {t(
                                                    'Escrow holding for this deal',
                                                    'Retido no escrow para este acordo',
                                                )}
                                            </span>
                                            <span class="font-mono font-bold text-stone-900">
                                                {deal.balances.lockedXlm} XLM
                                            </span>
                                        </div>
                                        <div class="mt-2 grid gap-1 font-mono text-[11px]">
                                            <div class="flex justify-between gap-2">
                                                <span>
                                                    {t('Buyer wallet', 'Carteira do comprador')}
                                                    {shortAddress(deal.buyerAddress)}
                                                </span>
                                                <span>{deal.balances.buyerXlm} XLM</span>
                                            </div>
                                            <div class="flex justify-between gap-2">
                                                <span>
                                                    {t('Store wallet', 'Carteira da loja')}
                                                    {shortAddress(deal.storeAddress)}
                                                </span>
                                                <span>{deal.balances.storeXlm} XLM</span>
                                            </div>
                                        </div>
                                        <div class="mt-2 text-[11px] text-stone-500">
                                            {t(
                                                'Disposable demo wallets, generated for this run. No personal data on-chain — only hashes and amounts.',
                                                'Carteiras demo descartáveis, geradas para esta execução. Nenhum dado pessoal on-chain — só hashes e valores.',
                                            )}
                                        </div>
                                    </div>

                                    <div
                                        class="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-white p-4"
                                    >
                                        <p
                                            class="text-xs font-bold uppercase tracking-wide text-stone-500"
                                        >
                                            {t(
                                                'On Stellar testnet — live transaction links',
                                                'Na testnet Stellar — links de transações ao vivo',
                                            )}
                                        </p>
                                        {#each txLabels as item (item.key)}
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
                                        <div
                                            class="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-4"
                                        >
                                            <p class="text-sm font-semibold text-stone-900">
                                                {t(
                                                    'Both locks are in. Next: the store delivers.',
                                                    'As duas travas estão feitas. Agora: a loja entrega.',
                                                )}
                                            </p>
                                            <p class="mt-1 text-sm text-stone-600">
                                                {t(
                                                    'The store assistant signs a delivery receipt; only its hash is recorded on-chain. A receipt recorded on time starts the',
                                                    'O assistente da loja assina um recibo de entrega; só o hash dele é registrado on-chain. Um recibo registrado no prazo inicia a',
                                                )}
                                                {deal.inspectionWindowSeconds}{t(
                                                    '-second inspection window; the receipt alone does not release the money.',
                                                    '-segundos de janela de inspeção; só o recibo não libera o dinheiro.',
                                                )}
                                            </p>
                                            <button
                                                type="button"
                                                onclick={deliverReceipt}
                                                disabled={busy !== null}
                                                class="mt-3 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-stone-700 disabled:opacity-60"
                                            >
                                                {busy === 'delivering'
                                                    ? t(
                                                          'Store is signing the receipt…',
                                                          'A loja está assinando o recibo…',
                                                      )
                                                    : t(
                                                          'Store delivers and signs the receipt',
                                                          'Loja entrega e assina o recibo',
                                                      )}
                                            </button>
                                        </div>
                                    {/if}

                                    {#if deal.status === 'open' && deal.scenario === 'delivered' && deal.receiptHash}
                                        <div
                                            class="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
                                        >
                                            <p class="text-sm font-bold text-emerald-950">
                                                {t(
                                                    'Store delivered a signed receipt on time',
                                                    'A loja entregou um recibo assinado no prazo',
                                                )}
                                            </p>
                                            <p
                                                class="mt-1 break-all font-mono text-[11px] text-emerald-900"
                                            >
                                                {t('Receipt hash:', 'Hash do recibo:')}
                                                {deal.receiptHash}
                                            </p>
                                            <p
                                                class="mt-1 break-all font-mono text-[11px] text-emerald-900"
                                            >
                                                {t('Store signature:', 'Assinatura da loja:')}
                                                {deal.receiptSignature?.slice(0, 64)}…
                                            </p>
                                            {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                                <p class="mt-2 text-sm text-emerald-900">
                                                    {t(
                                                        'Inspection window ends in',
                                                        'A janela de inspeção termina em',
                                                    )}
                                                    <span class="font-mono text-base font-bold">
                                                        {formatClock(inspectionCountdown)}
                                                    </span>{t(
                                                        '. Confirm now to release the payment; silence after that releases the payment and guarantee to the store.',
                                                        '. Confirme agora para liberar o pagamento; o silêncio depois disso libera o pagamento e a garantia para a loja.',
                                                    )}
                                                </p>
                                                <button
                                                    type="button"
                                                    onclick={confirmReceived}
                                                    disabled={busy !== null}
                                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                                >
                                                    {busy === 'confirming'
                                                        ? t(
                                                              'Releasing the payment…',
                                                              'Liberando o pagamento…',
                                                          )
                                                        : t(
                                                              'Confirm "received" and release payment',
                                                              'Confirmar "recebi" e liberar o pagamento',
                                                          )}
                                                </button>
                                            {:else}
                                                <p class="mt-2 text-sm text-emerald-900">
                                                    {busy === 'inspection-releasing'
                                                        ? t(
                                                              'Inspection window ended — releasing the payment to the store…',
                                                              'Janela de inspeção terminou — liberando o pagamento para a loja…',
                                                          )
                                                        : t(
                                                              'Inspection window ended. Silence releases the payment and guarantee to the store.',
                                                              'A janela de inspeção terminou. O silêncio libera o pagamento e a garantia para a loja.',
                                                          )}
                                                </p>
                                            {/if}
                                        </div>
                                    {/if}

                                    {#if deal.status === 'open' && deal.scenario === 'silence' && deal.receiptHash}
                                        <div
                                            class="mt-5 rounded-2xl border border-sky-200 bg-sky-50 p-4"
                                        >
                                            <p class="text-sm font-bold text-sky-950">
                                                {t(
                                                    'Store delivered a signed receipt on time — inspection window open',
                                                    'A loja entregou um recibo assinado no prazo — janela de inspeção aberta',
                                                )}
                                            </p>
                                            <p
                                                class="mt-1 break-all font-mono text-[11px] text-sky-900"
                                            >
                                                {t('Receipt hash:', 'Hash do recibo:')}
                                                {deal.receiptHash}
                                            </p>
                                            {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                                <p class="mt-2 text-sm text-sky-900">
                                                    {t(
                                                        'Stay silent: the inspection window ends in',
                                                        'Fique em silêncio: a janela de inspeção termina em',
                                                    )}
                                                    <span class="font-mono text-base font-bold">
                                                        {formatClock(inspectionCountdown)}
                                                    </span>{t(
                                                        '. When it ends, the payment and guarantee are released to the store.',
                                                        '. Quando ela termina, o pagamento e a garantia são liberados para a loja.',
                                                    )}
                                                </p>
                                            {:else}
                                                <p class="mt-2 text-sm text-sky-900">
                                                    {busy === 'inspection-releasing'
                                                        ? t(
                                                              'Inspection window ended — releasing the payment to the store…',
                                                              'Janela de inspeção terminou — liberando o pagamento para a loja…',
                                                          )
                                                        : t(
                                                              'Inspection window ended. Releasing the payment and guarantee to the store.',
                                                              'A janela de inspeção terminou. Liberando o pagamento e a garantia para a loja.',
                                                          )}
                                                </p>
                                            {/if}
                                        </div>
                                    {/if}

                                    {#if deal.status === 'open' && deal.scenario === 'contest' && deal.receiptHash && !deal.contestedAt}
                                        <div
                                            class="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
                                        >
                                            <p class="text-sm font-bold text-emerald-950">
                                                {t(
                                                    'Store delivered a signed receipt on time — inspection window open',
                                                    'A loja entregou um recibo assinado no prazo — janela de inspeção aberta',
                                                )}
                                            </p>
                                            <p
                                                class="mt-1 break-all font-mono text-[11px] text-emerald-900"
                                            >
                                                {t('Receipt hash:', 'Hash do recibo:')}
                                                {deal.receiptHash}
                                            </p>
                                            {#if inspectionCountdown !== null && inspectionCountdown > 0}
                                                <p class="mt-2 text-sm text-emerald-900">
                                                    {t(
                                                        'Inspection window ends in',
                                                        'A janela de inspeção termina em',
                                                    )}
                                                    <span class="font-mono text-base font-bold">
                                                        {formatClock(inspectionCountdown)}
                                                    </span>{t(
                                                        '. The buyer can contest the delivery inside the window.',
                                                        '. O comprador pode contestar a entrega dentro da janela.',
                                                    )}
                                                </p>
                                                <p
                                                    class="mt-2 rounded-xl bg-white/70 px-3 py-2 text-xs text-emerald-900"
                                                >
                                                    {t('Readable reason:', 'Motivo legível:')} “{demoReason}”
                                                    —
                                                    {t(
                                                        'the reason text stays off-chain; only its hash is recorded.',
                                                        'o texto do motivo fica fora da cadeia; só o hash é registrado.',
                                                    )}
                                                </p>
                                                <button
                                                    type="button"
                                                    onclick={contestDelivery}
                                                    disabled={busy !== null}
                                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                                >
                                                    {busy === 'contesting'
                                                        ? t(
                                                              'Recording the contest on Stellar testnet…',
                                                              'Registrando a contestação na testnet Stellar…',
                                                          )
                                                        : t(
                                                              'Buyer contests the delivery',
                                                              'Comprador contesta a entrega',
                                                          )}
                                                </button>
                                            {:else}
                                                <p class="mt-2 text-sm text-emerald-900">
                                                    {t(
                                                        'Inspection window ended. Silence releases the payment and guarantee to the store.',
                                                        'A janela de inspeção terminou. O silêncio libera o pagamento e a garantia para a loja.',
                                                    )}
                                                </p>
                                            {/if}
                                        </div>
                                    {/if}

                                    {#if deal.status === 'open' && deal.contestedAt}
                                        <div
                                            class="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4"
                                        >
                                            <p class="text-sm font-bold text-violet-950">
                                                {t(
                                                    'Delivery contested — automatic outcomes frozen',
                                                    'Entrega contestada — desfechos automáticos congelados',
                                                )}
                                            </p>
                                            <p class="mt-1 text-sm text-violet-900">
                                                {t(
                                                    'Reason (off-chain):',
                                                    'Motivo (fora da cadeia):',
                                                )} “{displayReason(deal.contestReason)}”
                                            </p>
                                            <p
                                                class="mt-1 break-all font-mono text-[11px] text-violet-900"
                                            >
                                                {t(
                                                    'Reason hash (on-chain):',
                                                    'Hash do motivo (on-chain):',
                                                )}
                                                {deal.contestReasonHash}
                                            </p>
                                            {#if deal.splitBps === null}
                                                <p class="mt-2 text-sm text-violet-900">
                                                    {t(
                                                        'No split proposed yet. The buyer proposes 70% back to the buyer; the remainder plus the 20% guarantee go to the store.',
                                                        'Nenhuma divisão proposta ainda. O comprador propõe 70% de volta para o comprador; o restante mais a garantia de 20% vão para a loja.',
                                                    )}
                                                </p>
                                                <button
                                                    type="button"
                                                    onclick={proposeSplit}
                                                    disabled={busy !== null}
                                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                                >
                                                    {busy === 'split-proposing'
                                                        ? t(
                                                              'Recording the split proposal…',
                                                              'Registrando a proposta de divisão…',
                                                          )
                                                        : t(
                                                              'Buyer proposes 70/30 split',
                                                              'Comprador propõe divisão 70/30',
                                                          )}
                                                </button>
                                            {:else if deal.splitProposedBy === 'buyer'}
                                                <p class="mt-2 text-sm text-violet-900">
                                                    {t('Proposed split:', 'Divisão proposta:')}
                                                    {deal.splitBps / 100}%
                                                    {t('to the buyer ·', 'para o comprador ·')}
                                                    {100 - deal.splitBps / 100}%
                                                    {t(
                                                        'to the store plus the guarantee returned. Waiting for the store to accept.',
                                                        'para a loja mais a garantia devolvida. Aguardando a loja aceitar.',
                                                    )}
                                                </p>
                                                <button
                                                    type="button"
                                                    onclick={acceptSplit}
                                                    disabled={busy !== null}
                                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                                >
                                                    {busy === 'split-accepting'
                                                        ? t(
                                                              'Settling the split on Stellar testnet…',
                                                              'Liquidando a divisão na testnet Stellar…',
                                                          )
                                                        : t(
                                                              'Store accepts the 70/30 split',
                                                              'Loja aceita a divisão 70/30',
                                                          )}
                                                </button>
                                            {/if}
                                            <p class="mt-2 text-xs text-violet-800">
                                                {t(
                                                    'With no agreement the funds stay locked. There is no external arbitrator in this prototype.',
                                                    'Sem acordo, os fundos ficam travados. Não há árbitro externo neste protótipo.',
                                                )}
                                            </p>
                                        </div>
                                    {/if}

                                    {#if deal.status === 'open' && deal.scenario === 'missed'}
                                        <div
                                            class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4"
                                        >
                                            <p class="text-sm font-bold text-amber-950">
                                                {t(
                                                    'Escrow locked — in this scene the store does not deliver',
                                                    'Escrow travado — nesta cena a loja não entrega',
                                                )}
                                            </p>
                                            <p class="mt-1 text-xs text-amber-900">
                                                {t(
                                                    'Locked after your approval:',
                                                    'Travado após sua aprovação:',
                                                )}
                                                {deal.priceXlm} XLM
                                                {t(
                                                    'from the buyer (DealEscrow) +',
                                                    'do comprador (DealEscrow) +',
                                                )}
                                                {deal.guaranteeXlm} XLM {t(
                                                    'store guarantee (ResponseBond).',
                                                    'de garantia da loja (ResponseBond).',
                                                )}
                                            </p>
                                            {#if countdown !== null && countdown > 0}
                                                <p class="mt-1 text-sm text-amber-900">
                                                    {t('Deadline passes in', 'O prazo vence em')}
                                                    <span class="font-mono text-base font-bold">
                                                        {formatClock(countdown)}
                                                    </span>{t(
                                                        ". When it expires, the buyer's assistant claims the refund: your amount back plus the store's 20% guarantee.",
                                                        '. Quando ele vence, o assistente do comprador pede o reembolso: seu valor de volta mais a garantia de 20% da loja.',
                                                    )}
                                                </p>
                                            {:else}
                                                <p class="mt-1 text-sm text-amber-900">
                                                    {busy === 'claiming'
                                                        ? t(
                                                              'Deadline passed — claiming your refund with the guarantee…',
                                                              'Prazo vencido — pedindo seu reembolso com a garantia…',
                                                          )
                                                        : t(
                                                              "Deadline passed. Claiming the refund returns your amount plus the store's 20% guarantee.",
                                                              'Prazo vencido. Pedir o reembolso devolve seu valor mais a garantia de 20% da loja.',
                                                          )}
                                                </p>
                                                {#if !busy}
                                                    <button
                                                        type="button"
                                                        onclick={claimRefund}
                                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                                    >
                                                        {t(
                                                            'Claim refund with guarantee',
                                                            'Pedir reembolso com garantia',
                                                        )}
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
                                                ? t('Receipt', 'Recibo')
                                                : deal.status === 'settled'
                                                  ? t(
                                                        'Split settlement receipt',
                                                        'Recibo de liquidação da divisão',
                                                    )
                                                  : t('Refund receipt', 'Recibo de reembolso')}
                                        </span>
                                        <h2 class="mt-3 text-xl font-bold text-stone-900">
                                            {deal.status === 'released'
                                                ? deal.buyerReceived
                                                    ? t('Delivered and paid', 'Entregue e pago')
                                                    : t(
                                                          'Inspection window ended — store paid',
                                                          'Janela de inspeção encerrada — loja paga',
                                                      )
                                                : deal.status === 'settled'
                                                  ? t(
                                                        'Contested delivery settled by mutual split',
                                                        'Entrega contestada liquidada por divisão mútua',
                                                    )
                                                  : t(
                                                        'Deadline missed — refunded with guarantee',
                                                        'Prazo vencido — reembolsado com garantia',
                                                    )}
                                        </h2>
                                        {#if deal.status === 'released' && !deal.buyerReceived}
                                            <p class="mt-1 text-sm text-stone-600">
                                                {t(
                                                    'The store delivered on time and you stayed silent; the inspection window ended and the payment plus the guarantee were released to the store.',
                                                    'A loja entregou no prazo e você ficou em silêncio; a janela de inspeção terminou e o pagamento mais a garantia foram liberados para a loja.',
                                                )}
                                            </p>
                                        {/if}
                                        {#if deal.status === 'settled' && deal.settlement}
                                            <p class="mt-1 text-sm text-stone-600">
                                                {t(
                                                    'The buyer contested the delivery inside the inspection window; both sides agreed a mutual split, settled exactly once. No external arbitrator was involved.',
                                                    'O comprador contestou a entrega dentro da janela de inspeção; os dois lados concordaram com uma divisão mútua, liquidada exatamente uma vez. Nenhum árbitro externo participou.',
                                                )}
                                            </p>
                                        {/if}

                                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                            <dt class="text-stone-500">
                                                {t('What you bought', 'O que você comprou')}
                                            </dt>
                                            <dd class="text-right font-semibold text-stone-900">
                                                {deal.status === 'refunded'
                                                    ? t(
                                                          'Nothing — no delivery',
                                                          'Nada — sem entrega',
                                                      )
                                                    : displayItem(deal.item)}
                                            </dd>
                                            <dt class="text-stone-500">{t('From', 'De')}</dt>
                                            <dd class="text-right font-semibold text-stone-900">
                                                {t('Store assistant', 'Assistente da loja')} ({shortAddress(
                                                    deal.storeAddress,
                                                )})
                                            </dd>
                                            {#if deal.status === 'released'}
                                                <dt class="text-stone-500">
                                                    {t('You paid', 'Você pagou')}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.priceXlm} XLM
                                                </dd>
                                                <dt class="text-stone-500">
                                                    {t(
                                                        'Store guarantee returned',
                                                        'Garantia da loja devolvida',
                                                    )}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.guaranteeXlm} XLM
                                                </dd>
                                            {:else if deal.status === 'settled' && deal.settlement}
                                                <dt class="text-stone-500">
                                                    {t(
                                                        'Refunded to you (buyer)',
                                                        'Devolvido a você (comprador)',
                                                    )}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.settlement.buyerShareXlm} XLM
                                                </dd>
                                                <dt class="text-stone-500">
                                                    {t('Paid to the store', 'Pago à loja')}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.settlement.storeShareXlm} XLM + {deal
                                                        .settlement.guaranteeXlm} XLM
                                                    {t(
                                                        'guarantee returned',
                                                        'de garantia devolvida',
                                                    )}
                                                </dd>
                                            {:else}
                                                <dt class="text-stone-500">
                                                    {t('You got back', 'Você recebeu de volta')}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {deal.priceXlm} XLM + {deal.guaranteeXlm} XLM
                                                    {t('guarantee', 'de garantia')}
                                                </dd>
                                            {/if}
                                            {#if deal.contestReason}
                                                <dt class="text-stone-500">
                                                    {t(
                                                        'Contest reason (off-chain)',
                                                        'Motivo da contestação (fora da cadeia)',
                                                    )}
                                                </dt>
                                                <dd class="text-right font-semibold text-stone-900">
                                                    {displayReason(deal.contestReason)}
                                                </dd>
                                                <dt class="text-stone-500">
                                                    {t(
                                                        'Reason hash (on-chain)',
                                                        'Hash do motivo (on-chain)',
                                                    )}
                                                </dt>
                                                <dd
                                                    class="break-all text-right font-mono text-[11px] text-stone-700"
                                                >
                                                    {deal.contestReasonHash}
                                                </dd>
                                            {/if}
                                            <dt class="text-stone-500">
                                                {t('Deal hash', 'Hash do acordo')}
                                            </dt>
                                            <dd
                                                class="break-all text-right font-mono text-[11px] text-stone-700"
                                            >
                                                {deal.dealHash}
                                            </dd>
                                            {#if deal.receiptHash}
                                                <dt class="text-stone-500">
                                                    {t('Receipt hash', 'Hash do recibo')}
                                                </dt>
                                                <dd
                                                    class="break-all text-right font-mono text-[11px] text-stone-700"
                                                >
                                                    {deal.receiptHash}
                                                </dd>
                                            {/if}
                                        </dl>

                                        <div class="mt-4 space-y-1.5">
                                            <p
                                                class="text-xs font-bold uppercase tracking-wide text-stone-500"
                                            >
                                                {t(
                                                    'Transactions on Stellar testnet',
                                                    'Transações na testnet Stellar',
                                                )}
                                            </p>
                                            {#each txLabels as item (item.key)}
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
                                            {t(
                                                'Start a new negotiation',
                                                'Iniciar nova negociação',
                                            )}
                                        </button>
                                    </div>
                                {/if}

                                <div
                                    class="rounded-2xl border border-stone-200 bg-white/70 p-4 text-xs text-stone-500"
                                >
                                    {t('Contract:', 'Contrato:')}
                                    <a
                                        href="{explorerContract}/{deal.contractId}"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="break-all font-mono text-stone-700 underline hover:text-[#B3141F]"
                                    >
                                        {deal.contractId}
                                    </a>
                                    {t(
                                        "— one DealBond contract holds both locks: DealEscrow (buyer's amount) and ResponseBond (store's 20% guarantee).",
                                        '— um contrato DealBond guarda as duas travas: DealEscrow (valor do comprador) e ResponseBond (garantia de 20% da loja).',
                                    )}
                                </div>
                            {/if}
                        </section>
                    </div>
                {:else if demoMode === 'real'}
                    <div
                        role="tablist"
                        aria-label={t('Real assistants', 'Assistentes reais')}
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
                            {t('Assistant keys', 'Chaves de assistentes')}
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
                            {t('Negotiation', 'Negociação')}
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
                {:else}
                    <PasskeyDealFlow />
                {/if}
            </div>
        {/if}

        <footer class="pt-4 text-center text-xs text-stone-400">
            {t(
                'DealBond · testnet only, no real funds, no real keys · disposable demo wallets generated on the spot',
                'DealBond · só testnet, sem fundos reais, sem chaves reais · carteiras descartáveis de demo geradas na hora',
            )}
        </footer>
    </main>
</div>
