<!-- @component
     Owner panel for real-assistant negotiations: owns the polling state,
     conversation history, readable approval and owner settlement actions.
-->
<script lang="ts">
    import { isPt, t } from '#lib/i18n/lang.svelte.js';
    import { itemLabel, translateRealError } from '#lib/i18n/translate.js';
    import { onMount } from 'svelte';
    import { SvelteSet } from 'svelte/reactivity';
    import PackageCheck from '@lucide/svelte/icons/package-check';
    import Clock from '@lucide/svelte/icons/clock';
    import Radio from '@lucide/svelte/icons/radio';
    import Wallet from '@lucide/svelte/icons/wallet';
    import ShieldCheck from '@lucide/svelte/icons/shield-check';

    import { STORE_RULES } from '#lib/dealbond/rules.js';
    import type {
        RealConversationEvent,
        RealNegotiationStatus,
        RealNegotiationView,
        RealStoreRules,
    } from '#lib/dealbond/real.js';

    type OwnerAction =
        | 'approve'
        | 'decline'
        | 'confirm'
        | 'refund'
        | 'inspection-release'
        | 'contest'
        | 'accept-contest'
        | 'withdraw-contest';

    const REAL_POLL_MS = 1200;

    let negotiations = $state<RealNegotiationView[]>([]);
    let selectedId = $state<string | null>(null);
    let error = $state<{ code: string | null; message: string } | null>(null);
    let busy = $state<OwnerAction | null>(null);
    let now = $state<number>(Math.floor(Date.now() / 1000));
    let pollCount = $state(0);
    let contestReasonInput = $state<string>(STORE_RULES.contestDemoReason);

    let lastTopId: string | null = null;
    const autoRefundTried = new SvelteSet<string>();
    const autoInspectionTried = new SvelteSet<string>();

    const selected = $derived(
        negotiations.find((n) => n.id === selectedId) ?? negotiations[0] ?? null,
    );

    const linkLabels = $derived<
        {
            key:
                | 'open'
                | 'receipt'
                | 'release'
                | 'inspectionRelease'
                | 'refund'
                | 'contest'
                | 'splitPropose'
                | 'splitSettle'
                | 'contestAccept'
                | 'contestWithdraw';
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
            key: 'contestAccept',
            label: t(
                'Store accepted the contest — buyer refunded',
                'Loja aceitou a contestação — comprador reembolsado',
            ),
        },
        {
            key: 'contestWithdraw',
            label: t(
                'Contest withdrawn — payment released to store',
                'Contestação retirada — pagamento liberado para a loja',
            ),
        },
        {
            key: 'refund',
            label: t(
                'Deadline missed — refund with guarantee',
                'Prazo vencido — reembolso com garantia',
            ),
        },
    ]);

    const statusLabels = $derived<Record<RealNegotiationStatus, string>>({
        negotiating: t('Negotiating', 'Negociando'),
        awaiting_approval: t('Awaiting your approval', 'Aguardando sua aprovação'),
        locked: t('Locked in escrow', 'Travado no escrow'),
        receipt_recorded: t('Inspection window open', 'Janela de inspeção aberta'),
        inspection_ended: t(
            'Inspection ended · release due',
            'Inspeção encerrada · liberação pendente',
        ),
        contested: t('Delivery contested', 'Entrega contestada'),
        settled: t('Contested · settled', 'Contestado · liquidado'),
        released: t('Delivered · released', 'Entregue · liberado'),
        refunded: t('Deadline missed · refunded', 'Prazo vencido · reembolsado'),
        declined: t('Declined', 'Recusado'),
        expired: t('Deadline passed', 'Prazo vencido'),
    });

    function rulesSummary(rules: RealStoreRules): string {
        const deadline = formatDuration(rules.deliveryDeadlineSeconds);
        if (isPt()) {
            return `Tabela ${rules.listPriceXlm.toFixed(2)} XLM · menor preço ${rules.floorPriceXlm.toFixed(2)} XLM · prazo máximo ${deadline} · garantia ${rules.guaranteePercent}%`;
        }
        return `List ${rules.listPriceXlm.toFixed(2)} XLM · lowest ${rules.floorPriceXlm.toFixed(2)} XLM · max deadline ${deadline} · guarantee ${rules.guaranteePercent}%`;
    }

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

    function statusClass(status: RealNegotiationStatus): string {
        if (status === 'awaiting_approval') return 'bg-[#B3141F]/10 text-[#B3141F]';
        if (status === 'locked' || status === 'receipt_recorded')
            return 'bg-amber-100 text-amber-900';
        if (status === 'inspection_ended') return 'bg-sky-100 text-sky-900';
        if (status === 'contested' || status === 'settled') return 'bg-violet-100 text-violet-900';
        if (status === 'released') return 'bg-emerald-100 text-emerald-900';
        if (status === 'refunded') return 'bg-sky-100 text-sky-900';
        if (status === 'declined') return 'bg-stone-200 text-stone-700';
        if (status === 'expired') return 'bg-orange-100 text-orange-900';
        return 'bg-stone-100 text-stone-700';
    }

    function shortAddress(address: string): string {
        return `${address.slice(0, 6)}…${address.slice(-4)}`;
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

    function formatDuration(seconds: number): string {
        if (seconds >= 60 && seconds % 60 === 0) {
            return isPt() ? `${seconds / 60} minutos` : `${seconds / 60} minutes`;
        }
        return isPt() ? `${seconds} segundos` : `${seconds} seconds`;
    }

    function formatClock(seconds: number): string {
        const s = Math.max(0, seconds);
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${r.toString().padStart(2, '0')}`;
    }

    function modeLabel(mode: string | null): string {
        if (mode === 'sponsored') {
            return t(
                'Fees sponsored by the OpenZeppelin relayer',
                'Taxas patrocinadas pelo relayer OpenZeppelin',
            );
        }
        if (mode === 'direct') {
            return t(
                'Submitted directly to Stellar testnet (relayer not used)',
                'Enviado direto para a testnet Stellar (relayer não usado)',
            );
        }
        if (mode === 'mixed') {
            return t(
                'Mixed: some transactions sponsored, some submitted directly',
                'Misto: algumas transações patrocinadas, outras enviadas direto',
            );
        }
        return '';
    }

    async function poll() {
        try {
            const res = await fetch('/api/owner/negotiations');
            const body = await res.json();
            if (!body?.ok) return;
            const list = body.negotiations as RealNegotiationView[];
            negotiations = list;
            pollCount += 1;
            if (list.length > 0) {
                if (list[0].id !== lastTopId) {
                    lastTopId = list[0].id;
                    selectedId = list[0].id;
                } else if (!selectedId || !list.some((n) => n.id === selectedId)) {
                    selectedId = list[0].id;
                }
            }
            const current = list.find((n) => n.id === selectedId) ?? list[0] ?? null;
            if (
                current &&
                current.status === 'expired' &&
                current.deal?.refundAvailable &&
                !busy &&
                !autoRefundTried.has(current.id)
            ) {
                autoRefundTried.add(current.id);
                void act(current.id, 'refund');
            }
            if (
                current &&
                current.status === 'inspection_ended' &&
                current.deal?.inspectionReleaseAvailable &&
                !busy &&
                !autoInspectionTried.has(current.id)
            ) {
                autoInspectionTried.add(current.id);
                void act(current.id, 'inspection-release');
            }
        } catch {
            // keep the last state; next poll retries
        }
    }

    onMount(() => {
        if (isPt() && contestReasonInput === STORE_RULES.contestDemoReason) {
            contestReasonInput = 'O teclado chegou com a carcaça rachada.';
        }
        void poll();
        const timer = setInterval(() => {
            now = Math.floor(Date.now() / 1000);
            void poll();
        }, REAL_POLL_MS);
        return () => clearInterval(timer);
    });

    function applyNegotiation(view: RealNegotiationView) {
        const idx = negotiations.findIndex((n) => n.id === view.id);
        if (idx >= 0) {
            negotiations = negotiations.map((n) => (n.id === view.id ? view : n));
        } else {
            negotiations = [view, ...negotiations];
        }
        selectedId = view.id;
    }

    async function act(id: string, action: OwnerAction) {
        if (busy) return;
        error = null;
        busy = action;
        try {
            const negotiation = negotiations.find((n) => n.id === id);
            const body: Record<string, unknown> = {};
            if (action === 'approve') {
                body.approved = true;
                body.dealHash = negotiation?.deal?.dealHash;
            }
            if (action === 'contest') {
                body.reason = contestReasonInput;
            }
            const res = await fetch(`/api/owner/negotiations/${id}/${action}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const payload = await res.json();
            if (!payload?.ok || !payload.negotiation) {
                error = {
                    code: payload?.code ?? null,
                    message:
                        payload?.message ??
                        'That action could not be completed. Nothing was lost — please try again.',
                };
                return;
            }
            applyNegotiation(payload.negotiation);
        } catch {
            error = {
                code: null,
                message:
                    'Something went wrong while talking to the test network. Nothing was lost — please try again.',
            };
        } finally {
            busy = null;
        }
    }

    function eventActor(event: RealConversationEvent): string {
        if (event.by === 'buyer') {
            return `${t('Buyer assistant', 'Assistente do comprador')} · ${event.assistantName ?? ''}`;
        }
        if (event.by === 'store') {
            return `${t('Store assistant', 'Assistente da loja')} · ${event.assistantName ?? ''}`;
        }
        if (event.by === 'owner') return t('Owner', 'Dono');
        return 'DealBond';
    }

    function eventText(event: RealConversationEvent, n?: RealNegotiationView | null): string {
        const price = event.priceXlm !== null ? `${event.priceXlm.toFixed(2)} XLM` : '';
        if (!isPt()) {
            const deadline =
                event.deadlineSeconds !== null
                    ? ` with a delivery deadline of ${formatDuration(event.deadlineSeconds)}`
                    : '';
            switch (event.kind) {
                case 'proposal':
                    return `Proposes ${price}${deadline}.`;
                case 'proposal_refused':
                    return `Proposed ${price}${deadline} — refused by rule${event.code ? ` (${event.code})` : ''}. ${event.message ?? ''}`;
                case 'accepted':
                    return `Accepted ${price}${deadline}. Deal agreed — waiting for the owner to approve.`;
                case 'accept_refused':
                    return `Tried to accept ${price}${deadline} — refused${event.code ? ` (${event.code})` : ''}. ${event.message ?? ''}`;
                default:
                    return event.message ?? '';
            }
        }

        const deadline =
            event.deadlineSeconds !== null
                ? ` com prazo de entrega de ${formatDuration(event.deadlineSeconds)}`
                : '';
        const deal = n?.deal;
        const reason = displayReason(deal?.contestReason ?? null);
        const refusalReason = (): string => {
            if (event.code === 'ABOVE_SPENDING_CAP' && n) {
                return `O preço proposto de ${event.priceXlm} XLM está acima do teto de gasto do comprador de ${n.spendingCapXlm} XLM.`;
            }
            if (event.code === 'BELOW_STORE_MINIMUM' && n?.rules) {
                return `O preço proposto de ${event.priceXlm} XLM está abaixo do menor preço da loja de ${n.rules.floorPriceXlm} XLM.`;
            }
            if (event.code === 'DEADLINE_OUT_OF_RULES' && n?.rules) {
                return `O prazo proposto de ${event.deadlineSeconds} segundos está acima do máximo da loja de ${n.rules.deliveryDeadlineSeconds} segundos.`;
            }
            if (event.code === 'CANNOT_ACCEPT_OWN_PROPOSAL') {
                return 'Um assistente não pode aceitar a própria proposta; o outro lado precisa aceitá-la.';
            }
            if (event.code === 'PROPOSAL_NOT_FOUND')
                return 'Proposta não encontrada nesta negociação.';
            return '';
        };
        switch (event.kind) {
            case 'opened':
                return `Abertura da negociação de ${displayItem(n?.item ?? '')} com teto de gasto de ${price}.`;
            case 'store_joined':
                if (n?.rules) {
                    return `Entrou com as regras da loja: tabela ${n.rules.listPriceXlm.toFixed(2)} XLM, menor preço ${n.rules.floorPriceXlm.toFixed(2)} XLM, prazo máximo de entrega de ${formatDuration(n.rules.deliveryDeadlineSeconds)}, janela de inspeção de ${formatDuration(n.rules.inspectionWindowSeconds)} e garantia de 20%.`;
                }
                return 'Entrou com as regras da loja.';
            case 'proposal':
                return `Propõe ${price}${deadline}.`;
            case 'proposal_refused':
                return `Propôs ${price}${deadline} — recusado pela regra${event.code ? ` (${event.code})` : ''}. ${refusalReason()}`.trim();
            case 'accepted':
                return `Aceitou ${price}${deadline}. Acordo fechado — aguardando a aprovação do dono.`;
            case 'accept_refused':
                return `Tentou aceitar ${price}${deadline} — recusado${event.code ? ` (${event.code})` : ''}. ${refusalReason()}`.trim();
            case 'owner_approved':
                return `O dono aprovou o acordo e travou ${deal?.priceXlm ?? event.priceXlm ?? ''} XLM mais a garantia da loja de ${deal?.guaranteeXlm ?? ''} XLM no escrow, com janela de inspeção de ${formatDuration(deal?.inspectionWindowSeconds ?? 0)}.`;
            case 'owner_declined':
                return 'O dono recusou o acordo. Nada foi travado.';
            case 'receipt': {
                const onTime =
                    deal?.receiptAt !== null &&
                    deal?.receiptAt !== undefined &&
                    deal.deadline !== null &&
                    deal.receiptAt <= deal.deadline;
                if (onTime) {
                    return `Registrou o recibo assinado de entrega no prazo. A janela de inspeção de ${formatDuration(deal?.inspectionWindowSeconds ?? 0)} começou.`;
                }
                return 'Registrou o recibo assinado de entrega após o prazo; nenhuma janela de inspeção começou.';
            }
            case 'owner_confirmed':
                return 'O dono confirmou "recebi" dentro da janela de inspeção e liberou o pagamento; a garantia retornou à loja.';
            case 'inspection_release':
                return `A janela de inspeção terminou sem confirmação do comprador: ${deal?.priceXlm ?? event.priceXlm ?? ''} XLM mais a garantia de ${deal?.guaranteeXlm ?? ''} XLM foram liberados para a loja.`;
            case 'contested':
                return `O comprador contestou a entrega: "${reason}" (só o hash do motivo fica on-chain). Os desfechos automáticos ficam congelados até a contestação ser resolvida.`;
            case 'split_proposed': {
                const role = event.by === 'buyer' ? 'comprador' : 'loja';
                const pct = deal?.splitBps != null ? deal.splitBps / 100 : null;
                return `Assistente do ${role} propôs uma divisão${pct !== null ? `: ${pct}% do valor para o comprador` : ''}, restante mais a garantia para a loja.`;
            }
            case 'split_accepted': {
                const pct = deal?.splitBps != null ? `${deal.splitBps / 100}%` : '';
                const shares = deal?.splitShares;
                if (shares) {
                    return `Divisão aceita em ${pct} para o comprador: ${shares.buyerShareXlm} XLM para o comprador, ${shares.storeShareXlm} XLM mais a garantia de ${shares.guaranteeXlm} XLM para a loja.`;
                }
                return `Divisão aceita em ${pct} para o comprador.`;
            }
            case 'contest_accepted':
                return `A loja aceitou a contestação: ${deal?.priceXlm ?? event.priceXlm ?? ''} XLM devolvidos ao comprador e a garantia de ${deal?.guaranteeXlm ?? ''} XLM devolvida à loja.`;
            case 'contest_withdrawn':
                return `O comprador desistiu da contestação: o acordo foi liquidado como liberado, pagando ${deal?.priceXlm ?? event.priceXlm ?? ''} XLM mais a garantia de ${deal?.guaranteeXlm ?? ''} XLM à loja.`;
            case 'refund':
                return `Prazo vencido: ${deal?.priceXlm ?? event.priceXlm ?? ''} XLM mais a garantia de ${deal?.guaranteeXlm ?? ''} XLM devolvidos ao comprador.`;
            default:
                return '';
        }
    }

    function eventLine(n: RealNegotiationView): string | null {
        if (n.status === 'negotiating') {
            if (!n.storeName) {
                return t(
                    'Waiting for the store assistant to join with its rules…',
                    'Aguardando o assistente da loja entrar com as regras…',
                );
            }
            if (n.proposals.length === 0) {
                return t(
                    'Store assistant joined. Waiting for the first proposal…',
                    'Assistente da loja entrou. Aguardando a primeira proposta…',
                );
            }
            return t(
                'Waiting for the other assistant to accept or counter the latest proposal…',
                'Aguardando o outro assistente aceitar ou contrapropor a última proposta…',
            );
        }
        if (n.status === 'awaiting_approval') {
            return t(
                'Deal agreed — waiting for the owner to approve. Nothing is locked yet.',
                'Acordo fechado — aguardando a aprovação do dono. Nada foi travado ainda.',
            );
        }
        if (n.status === 'expired' && !n.deal?.tx.open) {
            return t(
                'Deadline passed before approval. Nothing was locked.',
                'O prazo venceu antes da aprovação. Nada foi travado.',
            );
        }
        if (n.status === 'declined') {
            return t(
                'Owner declined — nothing was locked and no money moved.',
                'O dono recusou — nada foi travado e nenhum dinheiro se moveu.',
            );
        }
        if (n.status === 'locked') {
            return t(
                'Owner approved — escrow locked with both locks. Waiting for the store assistant to record the signed receipt.',
                'O dono aprovou — escrow travado com as duas travas. Aguardando o assistente da loja registrar o recibo assinado.',
            );
        }
        if (n.status === 'receipt_recorded') {
            return t(
                'Store assistant recorded the signed receipt on time. The inspection window is open: the owner can confirm "received" inside the window; silence releases the payment to the store when it ends.',
                'O assistente da loja registrou o recibo assinado no prazo. A janela de inspeção está aberta: o dono pode confirmar "recebi" dentro da janela; o silêncio libera o pagamento para a loja quando ela termina.',
            );
        }
        if (n.status === 'inspection_ended') {
            return t(
                'Inspection window ended with no buyer confirmation. The payment plus the guarantee are released to the store.',
                'A janela de inspeção terminou sem confirmação do comprador. O pagamento mais a garantia são liberados para a loja.',
            );
        }
        if (n.status === 'contested') {
            return t(
                'Buyer contested the delivery inside the inspection window. Automatic outcomes are frozen until the contest is settled.',
                'O comprador contestou a entrega dentro da janela de inspeção. Os desfechos automáticos ficam congelados até a contestação ser resolvida.',
            );
        }
        if (n.status === 'settled') {
            return (
                t('Contest settled: ', 'Contestação resolvida: ') +
                (n.deal?.settlementOutcome === 'split'
                    ? t(
                          'mutual split paid the buyer and the store exactly once.',
                          'divisão mútua pagou o comprador e a loja exatamente uma vez.',
                      )
                    : t(
                          'store accepted the contest — buyer refunded and guarantee returned to the store.',
                          'loja aceitou a contestação — comprador reembolsado e garantia devolvida à loja.',
                      ))
            );
        }
        if (n.status === 'expired' && n.deal?.tx.open) {
            return t(
                'Deadline passed without a timely receipt. The refund returns the amount plus the guarantee.',
                'Prazo vencido sem recibo no prazo. O reembolso devolve o valor mais a garantia.',
            );
        }
        if (n.status === 'released') {
            if (n.deal?.settlementOutcome === 'withdrawn') {
                return t(
                    'Buyer withdrew the contest — payment released to the store and guarantee returned.',
                    'O comprador desistiu da contestação — pagamento liberado para a loja e garantia devolvida.',
                );
            }
            return n.deal?.buyerReceived === false
                ? t(
                      'Inspection window ended with buyer silence — payment released to the store and guarantee returned.',
                      'A janela de inspeção terminou com silêncio do comprador — pagamento liberado para a loja e garantia devolvida.',
                  )
                : t(
                      'Owner confirmed "received" — payment released and guarantee returned to the store.',
                      'O dono confirmou "recebi" — pagamento liberado e garantia devolvida à loja.',
                  );
        }
        if (n.status === 'refunded') {
            return t(
                'Deadline passed — refund claimed: amount plus guarantee returned to the buyer.',
                'Prazo vencido — reembolso pedido: valor mais garantia devolvidos ao comprador.',
            );
        }
        return null;
    }
</script>

<section class="space-y-6">
    {#if error}
        <div
            role="alert"
            class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm"
        >
            {isPt() ? translateRealError(error.code, error.message) : error.message}
        </div>
    {/if}

    {#if !selected}
        <div class="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-8 text-center">
            <Radio size={26} class="mx-auto text-[#B3141F]" />
            <p class="mt-3 text-sm font-semibold text-stone-800">
                {t(
                    'Waiting for real assistants to start a negotiation…',
                    'Aguardando assistentes reais iniciarem uma negociação…',
                )}
            </p>
            <p class="mx-auto mt-2 max-w-xl text-sm text-stone-500">
                {t(
                    "Generate one buyer key and one store key in the Assistant keys tab, deliver each key through the assistant's secure path, and have the buyer assistant open a negotiation through the assistant API. This page polls the API and shows the conversation live.",
                    'Gere uma chave de comprador e uma de loja na aba Chaves de assistentes, entregue cada chave pelo caminho seguro do assistente e peça ao assistente do comprador para abrir uma negociação pela API de assistentes. Esta página consulta a API e mostra a conversa ao vivo.',
                )}
            </p>
            <p class="mt-2 text-xs text-stone-400">
                {t('API base:', 'Base da API:')}
                <code class="font-mono">{t('/api/assistant', '/api/assistant')}</code>
                {t('· auth header:', '· cabeçalho de autenticação:')}
                <code class="font-mono">
                    {t('Authorization: Bearer <key>', 'Cabeçalho de autorização: Bearer <chave>')}
                </code>
            </p>
        </div>
    {:else}
        {@const n = selected}
        <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p class="text-xs font-bold uppercase tracking-wide text-[#B3141F]">
                        {t(
                            'Live negotiation · real assistants',
                            'Negociação ao vivo · assistentes reais',
                        )}
                    </p>
                    <h2 class="mt-1 text-xl font-bold text-stone-900">{displayItem(n.item)}</h2>
                    <p class="mt-1 text-xs text-stone-500">
                        {t('Buyer assistant:', 'Assistente do comprador:')}
                        <strong class="text-stone-700">{n.buyerName}</strong>
                        {t('· Store assistant:', '· Assistente da loja:')}
                        <strong class="text-stone-700">
                            {n.storeName ?? t('not joined yet', 'ainda não entrou')}
                        </strong>
                    </p>
                </div>
                <span
                    data-testid="real-status"
                    class="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide {statusClass(
                        n.status,
                    )}"
                >
                    {statusLabels[n.status]}
                </span>
            </div>

            <div class="mt-4 grid gap-3 sm:grid-cols-3">
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        {t("Owner's spending cap", 'Teto de gasto do dono')}
                    </p>
                    <p class="mt-1 text-sm font-bold text-stone-900">
                        {n.spendingCapXlm.toFixed(2)} XLM
                    </p>
                </div>
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        {t('Store rules', 'Regras da loja')}
                    </p>
                    {#if n.rules}
                        <p class="mt-1 text-xs leading-relaxed text-stone-700">
                            {rulesSummary(n.rules)}
                        </p>
                    {:else}
                        <p class="mt-1 text-xs text-stone-500">
                            {t('Waiting for store rules…', 'Aguardando regras da loja…')}
                        </p>
                    {/if}
                </div>
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        {t('Owner approval', 'Aprovação do dono')}
                    </p>
                    <p class="mt-1 text-xs leading-relaxed text-stone-700">
                        {t(
                            'Required before anything locks. Assistants can never move funds alone.',
                            'Necessária antes de qualquer trava. Os assistentes nunca movem fundos sozinhos.',
                        )}
                    </p>
                </div>
            </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <!-- Conversation -->
            <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                <div class="flex items-center justify-between">
                    <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                        {t('Live conversation', 'Conversa ao vivo')}
                    </h3>
                    <span class="text-xs text-stone-400">
                        {t('via assistant API', 'pela API de assistentes')}
                    </span>
                </div>

                <div class="mt-4 space-y-3">
                    {#each n.conversation as event (event.id)}
                        <div
                            class="flex {event.by === 'buyer'
                                ? 'justify-end'
                                : event.by === 'store'
                                  ? 'justify-start'
                                  : 'justify-center'}"
                        >
                            <div
                                class="max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed {event.by ===
                                'buyer'
                                    ? 'bg-[#1F1A17] text-stone-50'
                                    : event.by === 'store'
                                      ? 'bg-[#F7EEDC] text-stone-900'
                                      : 'border border-stone-200 bg-stone-50 text-stone-700'} {event.kind ===
                                    'proposal_refused' || event.kind === 'accept_refused'
                                    ? 'border border-red-300/60'
                                    : ''}"
                            >
                                <span
                                    class="mb-1 block text-[10px] font-bold uppercase tracking-wider {event.by ===
                                    'buyer'
                                        ? 'text-[#F2B84B]'
                                        : event.by === 'store'
                                          ? 'text-[#B3141F]'
                                          : 'text-stone-500'}"
                                >
                                    {eventActor(event)}
                                </span>
                                {eventText(event, n)}
                            </div>
                        </div>
                    {/each}

                    {#if eventLine(n)}
                        <div
                            class="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600"
                        >
                            {eventLine(n)}
                        </div>
                    {/if}
                </div>
            </div>

            <!-- Owner action / deal -->
            <div class="space-y-6">
                {#if n.status === 'awaiting_approval' && n.deal}
                    {@const d = n.deal}
                    {@const remaining = Math.max(0, d.deadline - now)}
                    <div class="rounded-3xl border-2 border-[#B3141F]/30 bg-white p-6 shadow-sm">
                        <span
                            class="rounded-full bg-[#B3141F]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#B3141F]"
                        >
                            {t('Owner approval required', 'Aprovação do dono necessária')}
                        </span>
                        <h2 class="mt-3 text-xl font-bold text-stone-900">
                            {t('Readable agreement', 'Acordo legível')}
                        </h2>
                        <dl
                            class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-[#FAF7F2] p-4 text-sm"
                        >
                            <dt class="text-stone-500">{t('Item', 'Item')}</dt>
                            <dd class="text-right font-bold text-stone-900">
                                {displayItem(n.item)}
                            </dd>
                            <dt class="text-stone-500">{t('Price', 'Preço')}</dt>
                            <dd class="text-right font-bold text-stone-900">
                                {d.priceXlm.toFixed(2)} XLM
                            </dd>
                            <dt class="text-stone-500">
                                {t('Delivery deadline', 'Prazo de entrega')}
                            </dt>
                            <dd class="text-right font-bold text-stone-900">
                                {formatDeadline(d.deadline)}
                                <span class="block text-xs font-semibold text-[#B3141F]">
                                    {formatClock(remaining)}
                                    {t('left to approve', 'restantes para aprovar')}
                                </span>
                            </dd>
                            <dt class="text-stone-500">
                                {t('Inspection window', 'Janela de inspeção')}
                            </dt>
                            <dd class="text-right font-bold text-stone-900">
                                {formatDuration(d.inspectionWindowSeconds)}
                                {t('after a timely receipt', 'após um recibo no prazo')}
                            </dd>
                            <dt class="text-stone-500">
                                {t('Store guarantee (20%)', 'Garantia da loja (20%)')}
                            </dt>
                            <dd class="text-right font-bold text-stone-900">
                                {d.guaranteeXlm.toFixed(2)} XLM
                            </dd>
                            <dt class="text-stone-500">{t('Paid to', 'Pago para')}</dt>
                            <dd class="min-w-0 break-all text-right font-semibold text-stone-900">
                                {t("Store assistant's wallet", 'Carteira do assistente da loja')}<br
                                />
                                <span class="font-mono text-xs font-normal text-stone-500">
                                    {d.storeAddress}
                                </span>
                            </dd>
                            <dt class="text-stone-500">{t('Deal hash', 'Hash do acordo')}</dt>
                            <dd
                                class="break-all text-right font-mono text-[11px] font-normal text-stone-600"
                            >
                                {d.dealHash}
                            </dd>
                        </dl>
                        <div class="mt-4 space-y-2 text-sm leading-relaxed text-stone-700">
                            {#if isPt()}
                                <p>
                                    Você está aprovando um pagamento de {d.priceXlm.toFixed(2)} XLM pelo
                                    {displayItem(n.item)}.
                                </p>
                                <p>
                                    O dinheiro vai para a carteira do assistente da loja ({shortAddress(
                                        d.storeAddress,
                                    )}).
                                </p>
                                <p>
                                    O assistente da loja trava {d.guaranteeXlm.toFixed(2)} XLM (20%) como
                                    garantia no mesmo escrow.
                                </p>
                                <p>
                                    Se a loja registrar a entrega no prazo, você tem {formatDuration(
                                        d.inspectionWindowSeconds,
                                    )} para confirmar; o silêncio depois disso libera o pagamento e a
                                    garantia para a loja.
                                </p>
                                <p>
                                    Quando a entrega é confirmada com o recibo assinado da loja e
                                    sua confirmação "recebi" dentro da janela, a loja recebe {d.priceXlm.toFixed(
                                        2,
                                    )} XLM e recupera sua garantia de {d.guaranteeXlm.toFixed(2)} XLM.
                                </p>
                                <p>
                                    Se a loja não registrar um recibo até o prazo de entrega, você
                                    recebe {d.priceXlm.toFixed(2)} XLM de volta mais a garantia de {d.guaranteeXlm.toFixed(
                                        2,
                                    )} XLM da loja.
                                </p>
                            {:else}
                                <p>
                                    You are approving a payment of {d.priceXlm.toFixed(2)} XLM for the
                                    {displayItem(n.item)}.
                                </p>
                                <p>
                                    The money goes to the store assistant's wallet ({shortAddress(
                                        d.storeAddress,
                                    )}).
                                </p>
                                <p>
                                    The store assistant locks {d.guaranteeXlm.toFixed(2)} XLM (20%) as
                                    a guarantee in the same escrow.
                                </p>
                                <p>
                                    If the store records delivery on time, you have {formatDuration(
                                        d.inspectionWindowSeconds,
                                    )} to confirm; silence after that releases the payment and the guarantee
                                    to the store.
                                </p>
                                <p>
                                    When delivery is confirmed with the store's signed receipt and
                                    your "received" confirmation inside the window, the store
                                    receives {d.priceXlm.toFixed(2)} XLM and gets its {d.guaranteeXlm.toFixed(
                                        2,
                                    )} XLM guarantee back.
                                </p>
                                <p>
                                    If the store does not record a receipt by the delivery deadline,
                                    you get {d.priceXlm.toFixed(2)} XLM plus the store's {d.guaranteeXlm.toFixed(
                                        2,
                                    )} XLM guarantee back.
                                </p>
                            {/if}
                        </div>
                        <div class="mt-5 flex flex-wrap gap-3">
                            <button
                                type="button"
                                onclick={() => act(n.id, 'approve')}
                                disabled={busy !== null}
                                class="rounded-xl bg-[#B3141F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18] disabled:opacity-60"
                            >
                                {busy === 'approve'
                                    ? t(
                                          'Locking both sides on Stellar testnet…',
                                          'Travando os dois lados na testnet Stellar…',
                                      )
                                    : isPt()
                                      ? `Aprovar e travar ${d.priceXlm.toFixed(2)} XLM`
                                      : `Approve and lock ${d.priceXlm.toFixed(2)} XLM`}
                            </button>
                            <button
                                type="button"
                                onclick={() => act(n.id, 'decline')}
                                disabled={busy !== null}
                                class="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                            >
                                {busy === 'decline'
                                    ? t('Declining…', 'Recusando…')
                                    : t('Decline', 'Recusar')}
                            </button>
                        </div>
                        <p class="mt-3 text-xs text-stone-500">
                            {t(
                                'Nothing moves until you approve. The assistants never hold your key.',
                                'Nada se move até você aprovar. Os assistentes nunca guardam sua chave.',
                            )}
                        </p>
                    </div>
                {/if}

                {#if n.status === 'expired' && !n.deal?.tx.open}
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <h2 class="text-lg font-bold text-stone-900">
                            {t(
                                'Deadline passed before approval',
                                'O prazo venceu antes da aprovação',
                            )}
                        </h2>
                        <p class="mt-2 text-sm text-stone-600">
                            {t(
                                'Nothing was locked and no money moved. Ask the assistants to open a new negotiation.',
                                'Nada foi travado e nenhum dinheiro se moveu. Peça aos assistentes para abrir uma nova negociação.',
                            )}
                        </p>
                    </div>
                {/if}

                {#if n.deal && n.deal.tx.open}
                    {@const d = n.deal}
                    {@const remaining = Math.max(0, d.deadline - now)}
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h2 class="text-xl font-bold text-stone-900">
                                {t('The deal on Stellar testnet', 'O acordo na testnet Stellar')}
                            </h2>
                            <span
                                class="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide {statusClass(
                                    n.status,
                                )}"
                            >
                                {statusLabels[n.status]}
                            </span>
                        </div>
                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <dt class="text-stone-500">{t('Item', 'Item')}</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {displayItem(n.item)}
                            </dd>
                            <dt class="text-stone-500">
                                {t(
                                    'Price locked by buyer (DealEscrow)',
                                    'Preço travado pelo comprador (DealEscrow)',
                                )}
                            </dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {d.priceXlm.toFixed(2)} XLM
                            </dd>
                            <dt class="text-stone-500">
                                {t(
                                    'Store guarantee locked (ResponseBond)',
                                    'Garantia da loja travada (ResponseBond)',
                                )}
                            </dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {d.guaranteeXlm.toFixed(2)} XLM (20%)
                            </dd>
                            <dt class="text-stone-500">{t('Deadline', 'Prazo')}</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {formatDeadline(d.deadline)}
                                {#if n.status === 'locked'}
                                    <span class="block text-xs font-semibold text-amber-800">
                                        {formatClock(remaining)}
                                        {t('left', 'restantes')}
                                    </span>
                                {/if}
                            </dd>
                            <dt class="text-stone-500">
                                {t(
                                    'Inspection window (deal term)',
                                    'Janela de inspeção (termo do acordo)',
                                )}
                            </dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {formatDuration(d.inspectionWindowSeconds)}
                                {t('after a timely receipt', 'após um recibo no prazo')}
                                {#if d.inspectionEndsAt}
                                    <span
                                        class="block text-xs font-semibold {n.status ===
                                        'inspection_ended'
                                            ? 'text-sky-800'
                                            : 'text-amber-800'}"
                                    >
                                        {#if n.status === 'inspection_ended'}
                                            {t('ended', 'encerrada em')}
                                            {formatDeadline(d.inspectionEndsAt)}
                                        {:else}
                                            {formatClock(Math.max(0, d.inspectionEndsAt - now))}
                                            {t('left', 'restantes')}
                                        {/if}
                                    </span>
                                {/if}
                            </dd>
                            {#if d.contestedAt}
                                <dt class="text-stone-500">
                                    {t('Contest opened', 'Contestação aberta')}
                                </dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {formatDeadline(d.contestedAt)}
                                </dd>
                                <dt class="text-stone-500">
                                    {t('Reason (off-chain)', 'Motivo (fora da cadeia)')}
                                </dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {displayReason(d.contestReason)}
                                </dd>
                                <dt class="text-stone-500">
                                    {t('Reason hash (on-chain)', 'Hash do motivo (on-chain)')}
                                </dt>
                                <dd
                                    class="break-all text-right font-mono text-[11px] text-stone-700"
                                >
                                    {d.contestReasonHash}
                                </dd>
                                {#if d.splitBps !== null}
                                    <dt class="text-stone-500">
                                        {t('Mutual split proposal', 'Proposta de divisão mútua')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.splitBps / 100}% {t('buyer', 'comprador')} ·
                                        {100 - d.splitBps / 100}% {t('store', 'loja')} + {t(
                                            'guarantee',
                                            'garantia',
                                        )}
                                        {#if d.splitProposedBy}({d.splitProposedBy === 'buyer'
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
                            <dd class="break-all text-right font-mono text-[11px] text-stone-700">
                                {d.dealHash}
                            </dd>
                        </dl>

                        {#if d.balances}
                            <div class="mt-4 rounded-2xl bg-[#FAF7F2] p-4 text-xs text-stone-600">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="font-semibold text-stone-700">
                                        {t(
                                            'Escrow holding for this deal',
                                            'Retido no escrow para este acordo',
                                        )}
                                    </span>
                                    <span class="font-mono font-bold text-stone-900">
                                        {d.balances.lockedXlm} XLM
                                    </span>
                                </div>
                                <div class="mt-2 grid gap-1 font-mono text-[11px]">
                                    <div class="flex justify-between gap-2">
                                        <span>
                                            {t('Buyer wallet', 'Carteira do comprador')}
                                            {shortAddress(d.buyerAddress)}
                                        </span>
                                        <span>{d.balances.buyerXlm} XLM</span>
                                    </div>
                                    <div class="flex justify-between gap-2">
                                        <span>
                                            {t('Store wallet', 'Carteira da loja')}
                                            {shortAddress(d.storeAddress)}
                                        </span>
                                        <span>{d.balances.storeXlm} XLM</span>
                                    </div>
                                </div>
                                <div class="mt-2 text-[11px] text-stone-500">
                                    {t(
                                        'Disposable demo wallets, generated for this negotiation. No personal data on-chain — only hashes and amounts.',
                                        'Carteiras demo descartáveis, geradas para esta negociação. Nenhum dado pessoal on-chain — só hashes e valores.',
                                    )}
                                </div>
                            </div>
                        {/if}

                        <div
                            class="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-white p-4"
                        >
                            <p class="text-xs font-bold uppercase tracking-wide text-stone-500">
                                {t(
                                    'On Stellar testnet — live transaction links',
                                    'Na testnet Stellar — links de transações ao vivo',
                                )}
                            </p>
                            {#each linkLabels as item (item.key)}
                                {#if d.links[item.key]}
                                    <!-- eslint-disable svelte/no-navigation-without-resolve -->
                                    <a
                                        href={d.links[item.key]}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="block break-all text-sm font-medium text-[#B3141F] underline decoration-[#B3141F]/30 underline-offset-2 hover:decoration-[#B3141F]"
                                    >
                                        {item.label} ↗
                                    </a>
                                    <!-- eslint-enable svelte/no-navigation-without-resolve -->
                                {/if}
                            {/each}
                        </div>

                        {#if n.status === 'locked'}
                            <div
                                class="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                            >
                                <p class="font-bold">
                                    {t(
                                        'Escrow locked with both locks.',
                                        'Escrow travado com as duas travas.',
                                    )}
                                </p>
                                <p class="mt-1">
                                    {t(
                                        'Waiting for the store assistant to record the signed delivery receipt through the API.',
                                        'Aguardando o assistente da loja registrar o recibo assinado de entrega pela API.',
                                    )}
                                </p>
                            </div>
                        {/if}

                        {#if n.status === 'receipt_recorded' && d.receiptHash}
                            <div
                                class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
                            >
                                <p class="text-sm font-bold text-emerald-950">
                                    {t(
                                        'Store delivered a signed receipt on time — inspection window open',
                                        'A loja entregou um recibo assinado no prazo — janela de inspeção aberta',
                                    )}
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">
                                    {t('Receipt hash:', 'Hash do recibo:')}
                                    {d.receiptHash}
                                </p>
                                {#if d.receiptSignature}
                                    <p
                                        class="mt-1 break-all font-mono text-[11px] text-emerald-900"
                                    >
                                        {t('Store signature:', 'Assinatura da loja:')}
                                        {d.receiptSignature.slice(0, 64)}…
                                    </p>
                                {/if}
                                <p class="mt-2 text-sm text-emerald-900">
                                    {t(
                                        'Your turn: confirm you received the item inside the inspection window (even after the original deadline). Silence until the window ends releases the payment and guarantee to the store.',
                                        'Sua vez: confirme que recebeu o item dentro da janela de inspeção (mesmo depois do prazo original). O silêncio até o fim da janela libera o pagamento e a garantia para a loja.',
                                    )}
                                </p>
                                <button
                                    type="button"
                                    onclick={() => act(n.id, 'confirm')}
                                    disabled={busy !== null}
                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                >
                                    {busy === 'confirm'
                                        ? t('Releasing the payment…', 'Liberando o pagamento…')
                                        : t(
                                              'Confirm "received" and release payment',
                                              'Confirmar "recebi" e liberar o pagamento',
                                          )}
                                </button>
                                <div
                                    class="mt-4 rounded-xl border border-violet-200 bg-white/70 p-3"
                                >
                                    <p
                                        class="text-xs font-bold uppercase tracking-wide text-violet-900"
                                    >
                                        {t(
                                            'Buyer contests the delivery (owner action)',
                                            'Comprador contesta a entrega (ação do dono)',
                                        )}
                                    </p>
                                    <p class="mt-1 text-xs text-stone-600">
                                        {t(
                                            'The reason text stays off-chain; only its hash is recorded on Stellar testnet. Contesting freezes confirm, refund and inspection release until the contest is settled.',
                                            'O texto do motivo fica fora da cadeia; só o hash é registrado na testnet Stellar. Contestar congela confirmação, reembolso e liberação por inspeção até a contestação ser resolvida.',
                                        )}
                                    </p>
                                    <textarea
                                        rows="2"
                                        maxlength="300"
                                        bind:value={contestReasonInput}
                                        class="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#B3141F] focus:ring-[#B3141F]"
                                        placeholder={t(
                                            'Describe the delivery problem in one short sentence',
                                            'Descreva o problema com a entrega em uma frase curta',
                                        )}></textarea>
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'contest')}
                                        disabled={busy !== null ||
                                            contestReasonInput.trim().length === 0}
                                        class="mt-2 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-bold text-violet-950 transition hover:bg-violet-100 disabled:opacity-60"
                                    >
                                        {busy === 'contest'
                                            ? t(
                                                  'Recording the contest on Stellar testnet…',
                                                  'Registrando a contestação na testnet Stellar…',
                                              )
                                            : t('Contest delivery', 'Contestar entrega')}
                                    </button>
                                </div>
                            </div>
                        {/if}

                        {#if n.status === 'contested' && d.contestedAt}
                            <div
                                class="mt-4 rounded-2xl border border-violet-300 bg-violet-50 p-4 text-sm text-violet-950"
                            >
                                <p class="font-bold">
                                    {t(
                                        'Delivery contested — automatic outcomes frozen',
                                        'Entrega contestada — desfechos automáticos congelados',
                                    )}
                                </p>
                                <p class="mt-1">
                                    {t('Reason (off-chain):', 'Motivo (fora da cadeia):')} “{displayReason(
                                        d.contestReason,
                                    )}”
                                </p>
                                <p class="mt-1 break-all font-mono text-[11px]">
                                    {t('Reason hash (on-chain) ·', 'Hash do motivo (on-chain) ·')}
                                    {d.contestReasonHash}
                                </p>
                                {#if d.splitBps === null}
                                    <p class="mt-2">
                                        {t(
                                            'No split proposed yet. The buyer and store assistants may negotiate a mutual split through the API (',
                                            'Nenhuma divisão proposta ainda. Os assistentes de comprador e loja podem negociar uma divisão mútua pela API (',
                                        )}<code class="font-mono text-xs">
                                            {t('split-propose', 'split-propose')}
                                        </code>
                                        /
                                        <code class="font-mono text-xs">
                                            {t('split-accept', 'split-accept')}
                                        </code>).
                                    </p>
                                {:else}
                                    <p class="mt-2">
                                        {t('Proposed split:', 'Divisão proposta:')}
                                        <strong>
                                            {d.splitBps / 100}% {t(
                                                'to the buyer',
                                                'para o comprador',
                                            )}
                                        </strong>,
                                        <strong>
                                            {100 - d.splitBps / 100}% {t(
                                                'to the store',
                                                'para a loja',
                                            )}
                                        </strong>
                                        {t('plus the', 'mais a')}
                                        {d.guaranteeXlm.toFixed(2)} XLM
                                        {t(
                                            'guarantee returned. Proposed by the',
                                            'de garantia devolvida. Proposta pelo assistente do',
                                        )}
                                        {d.splitProposedBy === 'buyer'
                                            ? t('buyer', 'comprador')
                                            : t('store', 'loja')}
                                        {t('assistant.', '')}
                                    </p>
                                    <p class="mt-1 text-xs text-violet-800">
                                        {t('Waiting for the', 'Aguardando o assistente da')}
                                        {d.splitProposedBy === 'buyer'
                                            ? t('store', 'loja')
                                            : t('buyer', 'comprador')}
                                        {t(
                                            'assistant to accept the current proposal through the API. A new proposal replaces this one.',
                                            'aceitar a proposta atual pela API. Uma nova proposta substitui esta.',
                                        )}
                                    </p>
                                {/if}
                                <div class="mt-3 flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'accept-contest')}
                                        disabled={busy !== null}
                                        class="rounded-xl bg-[#B3141F] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {busy === 'accept-contest'
                                            ? t(
                                                  'Settling on Stellar testnet…',
                                                  'Liquidando na testnet Stellar…',
                                              )
                                            : t(
                                                  'Store accepts the contest (refund buyer)',
                                                  'Loja aceita a contestação (reembolsar comprador)',
                                              )}
                                    </button>
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'withdraw-contest')}
                                        disabled={busy !== null}
                                        class="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                                    >
                                        {busy === 'withdraw-contest'
                                            ? t(
                                                  'Settling on Stellar testnet…',
                                                  'Liquidando na testnet Stellar…',
                                              )
                                            : t(
                                                  'Buyer withdraws the contest (release to store)',
                                                  'Comprador desiste da contestação (liberar para a loja)',
                                              )}
                                    </button>
                                </div>
                                <p class="mt-2 text-xs text-violet-800">
                                    {t(
                                        'With no agreement the funds stay locked; there is no external arbitrator in this prototype (arbitration is roadmap).',
                                        'Sem acordo, os fundos ficam travados; não há árbitro externo neste protótipo (arbitragem é roadmap).',
                                    )}
                                </p>
                            </div>
                        {/if}

                        {#if n.status === 'inspection_ended'}
                            <div
                                class="mt-4 rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950"
                            >
                                <p class="font-bold">
                                    {t(
                                        'Inspection window ended with no buyer confirmation',
                                        'Janela de inspeção terminou sem confirmação do comprador',
                                    )}
                                </p>
                                <p class="mt-1">
                                    {busy === 'inspection-release'
                                        ? t(
                                              'Releasing the payment and guarantee to the store…',
                                              'Liberando o pagamento e a garantia para a loja…',
                                          )
                                        : isPt()
                                          ? `O silêncio libera ${d.priceXlm.toFixed(2)} XLM mais a garantia de ${d.guaranteeXlm.toFixed(2)} XLM para a loja.`
                                          : `Silence releases ${d.priceXlm.toFixed(2)} XLM plus the ${d.guaranteeXlm.toFixed(2)} XLM guarantee to the store.`}
                                </p>
                                {#if busy !== 'inspection-release'}
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'inspection-release')}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {t(
                                            'Release payment to the store',
                                            'Liberar pagamento para a loja',
                                        )}
                                    </button>
                                {/if}
                            </div>
                        {/if}

                        {#if n.status === 'expired' && d.refundAvailable}
                            <div
                                class="mt-4 rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950"
                            >
                                <p class="font-bold">
                                    {t(
                                        'Deadline passed without a timely receipt',
                                        'Prazo vencido sem recibo no prazo',
                                    )}
                                </p>
                                <p class="mt-1">
                                    {busy === 'refund'
                                        ? t(
                                              'Claiming the refund with the guarantee…',
                                              'Pedindo o reembolso com a garantia…',
                                          )
                                        : isPt()
                                          ? `O reembolso devolve ${d.priceXlm.toFixed(2)} XLM mais a garantia de ${d.guaranteeXlm.toFixed(2)} XLM da loja para o comprador.`
                                          : `The refund returns ${d.priceXlm.toFixed(2)} XLM plus the store's ${d.guaranteeXlm.toFixed(2)} XLM guarantee to the buyer.`}
                                </p>
                                {#if busy !== 'refund'}
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'refund')}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        {t(
                                            'Claim refund with guarantee',
                                            'Pedir reembolso com garantia',
                                        )}
                                    </button>
                                {/if}
                            </div>
                        {/if}

                        {#if n.status === 'declined'}
                            <div
                                class="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-700"
                            >
                                <p class="font-bold">
                                    {t(
                                        'Owner declined the readable agreement.',
                                        'O dono recusou o acordo legível.',
                                    )}
                                </p>
                                <p class="mt-1">
                                    {t(
                                        'Nothing was locked and no money moved.',
                                        'Nada foi travado e nenhum dinheiro se moveu.',
                                    )}
                                </p>
                            </div>
                        {/if}
                    </div>

                    {#if n.status === 'released' || n.status === 'refunded' || n.status === 'settled'}
                        <div
                            class="rounded-3xl border-2 {n.status === 'released'
                                ? 'border-emerald-300'
                                : n.status === 'settled'
                                  ? 'border-violet-300'
                                  : 'border-sky-300'} bg-white p-6 shadow-sm"
                        >
                            <span
                                class="rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide {n.status ===
                                'released'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : n.status === 'settled'
                                      ? 'bg-violet-100 text-violet-900'
                                      : 'bg-sky-100 text-sky-900'}"
                            >
                                {n.status === 'released'
                                    ? d.settlementOutcome === 'withdrawn'
                                        ? t(
                                              'Withdrawn contest receipt',
                                              'Recibo de desistência da contestação',
                                          )
                                        : t('Receipt', 'Recibo')
                                    : n.status === 'settled'
                                      ? d.settlementOutcome === 'split'
                                          ? t(
                                                'Split settlement receipt',
                                                'Recibo de liquidação da divisão',
                                            )
                                          : t(
                                                'Contest settlement receipt',
                                                'Recibo de liquidação da contestação',
                                            )
                                      : t('Refund receipt', 'Recibo de reembolso')}
                            </span>
                            <h2
                                class="mt-3 flex items-center gap-2 text-xl font-bold text-stone-900"
                            >
                                {#if n.status === 'released'}
                                    <PackageCheck size={22} class="text-emerald-700" />
                                    {d.settlementOutcome === 'withdrawn'
                                        ? t(
                                              'Contest withdrawn — released to store',
                                              'Contestação retirada — liberado para a loja',
                                          )
                                        : d.buyerReceived
                                          ? t('Delivered and paid', 'Entregue e pago')
                                          : t(
                                                'Inspection window ended — store paid',
                                                'Janela de inspeção encerrada — loja paga',
                                            )}
                                {:else if n.status === 'settled'}
                                    <ShieldCheck size={22} class="text-violet-700" />
                                    {d.settlementOutcome === 'split'
                                        ? t(
                                              'Contested delivery settled by mutual split',
                                              'Entrega contestada liquidada por divisão mútua',
                                          )
                                        : t(
                                              'Contest accepted — buyer refunded',
                                              'Contestação aceita — comprador reembolsado',
                                          )}
                                {:else}
                                    <Clock size={22} class="text-sky-700" />
                                    {t(
                                        'Deadline missed — refunded with guarantee',
                                        'Prazo vencido — reembolsado com garantia',
                                    )}
                                {/if}
                            </h2>
                            {#if n.status === 'released' && d.settlementOutcome === 'withdrawn'}
                                <p class="mt-1 text-sm text-stone-600">
                                    {t(
                                        'The buyer withdrew the contest; the deal settled as released, paying the store the amount plus its returned guarantee.',
                                        'O comprador desistiu da contestação; o acordo foi liquidado como liberado, pagando à loja o valor mais sua garantia devolvida.',
                                    )}
                                </p>
                            {:else if n.status === 'released' && !d.buyerReceived}
                                <p class="mt-1 text-sm text-stone-600">
                                    {t(
                                        'The store delivered on time and the buyer stayed silent; the inspection window ended and the payment plus the guarantee were released to the store.',
                                        'A loja entregou no prazo e o comprador ficou em silêncio; a janela de inspeção terminou e o pagamento mais a garantia foram liberados para a loja.',
                                    )}
                                </p>
                            {:else if n.status === 'settled' && d.settlementOutcome === 'split'}
                                <p class="mt-1 text-sm text-stone-600">
                                    {t(
                                        'The buyer contested the delivery inside the inspection window and both sides accepted the same split proposal. The amount was divided exactly; the rounding remainder and the guarantee went to the store.',
                                        'O comprador contestou a entrega dentro da janela de inspeção e os dois lados aceitaram a mesma proposta de divisão. O valor foi dividido exatamente; o resto do arredondamento e a garantia foram para a loja.',
                                    )}
                                </p>
                            {:else if n.status === 'settled'}
                                <p class="mt-1 text-sm text-stone-600">
                                    {t(
                                        'The buyer contested the delivery; the store accepted the contest. The deal amount was refunded to the buyer and the guarantee returned to the store.',
                                        'O comprador contestou a entrega; a loja aceitou a contestação. O valor do acordo foi devolvido ao comprador e a garantia retornou à loja.',
                                    )}
                                </p>
                            {/if}
                            <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                <dt class="text-stone-500">
                                    {t('What you bought', 'O que você comprou')}
                                </dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {n.status === 'refunded'
                                        ? t('Nothing — no delivery', 'Nada — sem entrega')
                                        : displayItem(n.item)}
                                </dd>
                                <dt class="text-stone-500">{t('From', 'De')}</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {t('Store assistant', 'Assistente da loja')} ({n.storeName ??
                                        t('store', 'loja')}) ·
                                    {shortAddress(d.storeAddress)}
                                </dd>
                                {#if n.status === 'released'}
                                    <dt class="text-stone-500">{t('You paid', 'Você pagou')}</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.priceXlm.toFixed(2)} XLM
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Store guarantee returned',
                                            'Garantia da loja devolvida',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.guaranteeXlm.toFixed(2)} XLM
                                    </dd>
                                {:else if n.status === 'settled' && d.settlementOutcome === 'split' && d.splitShares}
                                    <dt class="text-stone-500">
                                        {t(
                                            'Refunded to you (buyer)',
                                            'Devolvido a você (comprador)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.splitShares.buyerShareXlm} XLM
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t('Paid to the store', 'Pago à loja')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.splitShares.storeShareXlm} XLM + {d.splitShares
                                            .guaranteeXlm} XLM
                                        {t('guarantee returned', 'de garantia devolvida')}
                                    </dd>
                                {:else if n.status === 'settled'}
                                    <dt class="text-stone-500">
                                        {t(
                                            'Refunded to you (buyer)',
                                            'Devolvido a você (comprador)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.priceXlm.toFixed(2)} XLM
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t(
                                            'Store guarantee returned',
                                            'Garantia da loja devolvida',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.guaranteeXlm.toFixed(2)} XLM
                                    </dd>
                                {:else}
                                    <dt class="text-stone-500">
                                        {t('You got back', 'Você recebeu de volta')}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.priceXlm.toFixed(2)} XLM + {d.guaranteeXlm.toFixed(2)} XLM
                                        {t('guarantee', 'de garantia')}
                                    </dd>
                                {/if}
                                {#if d.contestReason}
                                    <dt class="text-stone-500">
                                        {t(
                                            'Contest reason (off-chain)',
                                            'Motivo da contestação (fora da cadeia)',
                                        )}
                                    </dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {displayReason(d.contestReason)}
                                    </dd>
                                    <dt class="text-stone-500">
                                        {t('Reason hash (on-chain)', 'Hash do motivo (on-chain)')}
                                    </dt>
                                    <dd
                                        class="break-all text-right font-mono text-[11px] text-stone-700"
                                    >
                                        {d.contestReasonHash}
                                    </dd>
                                {/if}
                                <dt class="text-stone-500">{t('Deal hash', 'Hash do acordo')}</dt>
                                <dd
                                    class="break-all text-right font-mono text-[11px] text-stone-700"
                                >
                                    {d.dealHash}
                                </dd>
                                {#if d.receiptHash}
                                    <dt class="text-stone-500">
                                        {t('Receipt hash', 'Hash do recibo')}
                                    </dt>
                                    <dd
                                        class="break-all text-right font-mono text-[11px] text-stone-700"
                                    >
                                        {d.receiptHash}
                                    </dd>
                                {/if}
                            </dl>
                            <p class="mt-3 text-xs text-stone-500">{modeLabel(d.txMode)}</p>
                        </div>
                    {/if}
                {/if}
            </div>
        </div>

        <div class="flex items-center gap-2 text-xs text-stone-400">
            <Wallet size={13} />
            <span>
                {t(
                    'Live state polled from the assistant API · contract',
                    'Estado ao vivo consultado da API de assistentes · contrato',
                )}
                {shortAddress(n.contractId)}
            </span>
            <span class="ml-auto inline-flex items-center gap-1">
                <Radio size={12} />
                {t('poll', 'consulta')} #{pollCount}
            </span>
        </div>
    {/if}
</section>
