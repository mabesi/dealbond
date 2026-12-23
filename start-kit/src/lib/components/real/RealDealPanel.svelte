<script lang="ts">
    import { onMount } from 'svelte';
    import FileCheck from '@lucide/svelte/icons/file-check';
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
    } from '#lib/dealbond/real.js';

    let negotiations = $state<RealNegotiationView[]>([]);
    let selectedId = $state<string | null>(null);
    let error = $state<string | null>(null);
    let busy = $state<string | null>(null);
    let now = $state<number>(Math.floor(Date.now() / 1000));
    let pollCount = $state(0);
    let contestReasonInput = $state(STORE_RULES.contestDemoReason);

    let lastTopId: string | null = null;
    const autoRefundTried = new Set<string>();
    const autoInspectionTried = new Set<string>();

    const selected = $derived(
        negotiations.find((n) => n.id === selectedId) ?? negotiations[0] ?? null,
    );

    const linkLabels: {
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
        { key: 'contestAccept', label: 'Store accepted the contest — buyer refunded' },
        { key: 'contestWithdraw', label: 'Contest withdrawn — payment released to store' },
        { key: 'refund', label: 'Deadline missed — refund with guarantee' },
    ];

    const statusLabels: Record<RealNegotiationStatus, string> = {
        negotiating: 'Negotiating',
        awaiting_approval: 'Awaiting your approval',
        locked: 'Locked in escrow',
        receipt_recorded: 'Inspection window open',
        inspection_ended: 'Inspection ended · release due',
        contested: 'Delivery contested',
        settled: 'Contested · settled',
        released: 'Delivered · released',
        refunded: 'Deadline missed · refunded',
        declined: 'Declined',
        expired: 'Deadline passed',
    };

    function statusClass(status: RealNegotiationStatus): string {
        if (status === 'awaiting_approval') return 'bg-[#B3141F]/10 text-[#B3141F]';
        if (status === 'locked' || status === 'receipt_recorded') return 'bg-amber-100 text-amber-900';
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
        return new Date(unix * 1000).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    }

    function formatDuration(seconds: number): string {
        if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} minutes`;
        return `${seconds} seconds`;
    }

    function formatClock(seconds: number): string {
        const s = Math.max(0, seconds);
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${r.toString().padStart(2, '0')}`;
    }

    function modeLabel(mode: string | null): string {
        if (mode === 'sponsored') return 'Fees sponsored by the OpenZeppelin relayer';
        if (mode === 'direct') return 'Submitted directly to Stellar testnet (relayer not used)';
        if (mode === 'mixed') return 'Mixed: some transactions sponsored, some submitted directly';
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
            const current =
                list.find((n) => n.id === selectedId) ?? list[0] ?? null;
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
        void poll();
        const timer = setInterval(() => {
            now = Math.floor(Date.now() / 1000);
            void poll();
        }, 1200);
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

    async function act(
        id: string,
        action:
            | 'approve'
            | 'decline'
            | 'confirm'
            | 'refund'
            | 'inspection-release'
            | 'contest'
            | 'accept-contest'
            | 'withdraw-contest',
    ) {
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
                error = payload?.message ?? 'That action could not be completed. Nothing was lost — please try again.';
                return;
            }
            applyNegotiation(payload.negotiation);
        } catch {
            error = 'Something went wrong while talking to the test network. Nothing was lost — please try again.';
        } finally {
            busy = null;
        }
    }

    function eventActor(event: RealConversationEvent): string {
        if (event.by === 'buyer') return `Buyer assistant · ${event.assistantName ?? ''}`;
        if (event.by === 'store') return `Store assistant · ${event.assistantName ?? ''}`;
        if (event.by === 'owner') return 'Owner';
        return 'DealBond';
    }

    function eventText(event: RealConversationEvent): string {
        const price = event.priceXlm !== null ? `${event.priceXlm.toFixed(2)} XLM` : '';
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

    function eventLine(n: RealNegotiationView): string | null {
        if (n.status === 'negotiating') {
            if (!n.storeName) return 'Waiting for the store assistant to join with its rules…';
            if (n.proposals.length === 0) return 'Store assistant joined. Waiting for the first proposal…';
            return 'Waiting for the other assistant to accept or counter the latest proposal…';
        }
        if (n.status === 'awaiting_approval') return 'Deal agreed — waiting for the owner to approve. Nothing is locked yet.';
        if (n.status === 'expired' && !n.deal?.tx.open) return 'Deadline passed before approval. Nothing was locked.';
        if (n.status === 'declined') return 'Owner declined — nothing was locked and no money moved.';
        if (n.status === 'locked') return 'Owner approved — escrow locked with both locks. Waiting for the store assistant to record the signed receipt.';
        if (n.status === 'receipt_recorded') return 'Store assistant recorded the signed receipt on time. The inspection window is open: the owner can confirm "received" inside the window; silence releases the payment to the store when it ends.';
        if (n.status === 'inspection_ended') return 'Inspection window ended with no buyer confirmation. The payment plus the guarantee are released to the store.';
        if (n.status === 'contested') return 'Buyer contested the delivery inside the inspection window. Automatic outcomes are frozen until the contest is settled.';
        if (n.status === 'settled') return 'Contest settled: ' + (n.deal?.settlementOutcome === 'split' ? 'mutual split paid the buyer and the store exactly once.' : 'store accepted the contest — buyer refunded and guarantee returned to the store.');
        if (n.status === 'expired' && n.deal?.tx.open) return 'Deadline passed without a timely receipt. The refund returns the amount plus the guarantee.';
        if (n.status === 'released') {
            if (n.deal?.settlementOutcome === 'withdrawn') return 'Buyer withdrew the contest — payment released to the store and guarantee returned.';
            return n.deal?.buyerReceived === false ? 'Inspection window ended with buyer silence — payment released to the store and guarantee returned.' : 'Owner confirmed "received" — payment released and guarantee returned to the store.';
        }
        if (n.status === 'refunded') return 'Deadline passed — refund claimed: amount plus guarantee returned to the buyer.';
        return null;
    }
</script>

<section class="space-y-6">
    {#if error}
        <div role="alert" class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-900 shadow-sm">
            {error}
        </div>
    {/if}

    {#if !selected}
        <div class="rounded-3xl border border-dashed border-stone-300 bg-white/70 p-8 text-center">
            <Radio size={26} class="mx-auto text-[#B3141F]" />
            <p class="mt-3 text-sm font-semibold text-stone-800">
                Waiting for real assistants to start a negotiation…
            </p>
            <p class="mx-auto mt-2 max-w-xl text-sm text-stone-500">
                Generate one buyer key and one store key in the Assistant keys tab, deliver each key through the
                assistant's secure path, and have the buyer assistant open a negotiation through
                the assistant API. This page polls the API and shows the conversation live.
            </p>
            <p class="mt-2 text-xs text-stone-400">
                API base: <code class="font-mono">/api/assistant</code> · auth header:
                <code class="font-mono">Authorization: Bearer &lt;key&gt;</code>
            </p>
        </div>
    {:else}
        {@const n = selected}
        <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p class="text-xs font-bold uppercase tracking-wide text-[#B3141F]">
                        Live negotiation · real assistants
                    </p>
                    <h2 class="mt-1 text-xl font-bold text-stone-900">{n.item}</h2>
                    <p class="mt-1 text-xs text-stone-500">
                        Buyer assistant: <strong class="text-stone-700">{n.buyerName}</strong> ·
                        Store assistant:
                        <strong class="text-stone-700">{n.storeName ?? 'not joined yet'}</strong>
                    </p>
                </div>
                <span data-testid="real-status" class="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide {statusClass(n.status)}">
                    {statusLabels[n.status]}
                </span>
            </div>

            <div class="mt-4 grid gap-3 sm:grid-cols-3">
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">Owner's spending cap</p>
                    <p class="mt-1 text-sm font-bold text-stone-900">{n.spendingCapXlm.toFixed(2)} XLM</p>
                </div>
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">Store rules</p>
                    {#if n.rules}
                        <p class="mt-1 text-xs leading-relaxed text-stone-700">
                            List {n.rules.listPriceXlm.toFixed(2)} XLM · lowest {n.rules.floorPriceXlm.toFixed(2)} XLM ·
                            max deadline {formatDuration(n.rules.deliveryDeadlineSeconds)} · guarantee {n.rules.guaranteePercent}%
                        </p>
                    {:else}
                        <p class="mt-1 text-xs text-stone-500">Waiting for store rules…</p>
                    {/if}
                </div>
                <div class="rounded-2xl bg-[#FAF7F2] p-3">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-stone-500">Owner approval</p>
                    <p class="mt-1 text-xs leading-relaxed text-stone-700">
                        Required before anything locks. Assistants can never move funds alone.
                    </p>
                </div>
            </div>
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <!-- Conversation -->
            <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                <div class="flex items-center justify-between">
                    <h3 class="text-sm font-bold uppercase tracking-wide text-stone-500">
                        Live conversation
                    </h3>
                    <span class="text-xs text-stone-400">via assistant API</span>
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
                                {eventText(event)}
                            </div>
                        </div>
                    {/each}

                    {#if eventLine(n)}
                        <div class="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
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
                        <span class="rounded-full bg-[#B3141F]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#B3141F]">
                            Owner approval required
                        </span>
                        <h2 class="mt-3 text-xl font-bold text-stone-900">Readable agreement</h2>
                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-[#FAF7F2] p-4 text-sm">
                            <dt class="text-stone-500">Item</dt>
                            <dd class="text-right font-bold text-stone-900">{n.item}</dd>
                            <dt class="text-stone-500">Price</dt>
                            <dd class="text-right font-bold text-stone-900">{d.priceXlm.toFixed(2)} XLM</dd>
                            <dt class="text-stone-500">Delivery deadline</dt>
                            <dd class="text-right font-bold text-stone-900">
                                {formatDeadline(d.deadline)}
                                <span class="block text-xs font-semibold text-[#B3141F]">
                                    {formatClock(remaining)} left to approve
                                </span>
                            </dd>
                            <dt class="text-stone-500">Inspection window</dt>
                            <dd class="text-right font-bold text-stone-900">
                                {formatDuration(d.inspectionWindowSeconds)} after a timely receipt
                            </dd>
                            <dt class="text-stone-500">Store guarantee (20%)</dt>
                            <dd class="text-right font-bold text-stone-900">{d.guaranteeXlm.toFixed(2)} XLM</dd>
                            <dt class="text-stone-500">Paid to</dt>
                            <dd class="min-w-0 break-all text-right font-semibold text-stone-900">
                                Store assistant's wallet<br />
                                <span class="font-mono text-xs font-normal text-stone-500">{d.storeAddress}</span>
                            </dd>
                            <dt class="text-stone-500">Deal hash</dt>
                            <dd class="break-all text-right font-mono text-[11px] font-normal text-stone-600">{d.dealHash}</dd>
                        </dl>
                        <div class="mt-4 space-y-2 text-sm leading-relaxed text-stone-700">
                            <p>You are approving a payment of {d.priceXlm.toFixed(2)} XLM for the {n.item}.</p>
                            <p>The money goes to the store assistant's wallet ({shortAddress(d.storeAddress)}).</p>
                            <p>The store assistant locks {d.guaranteeXlm.toFixed(2)} XLM (20%) as a guarantee in the same escrow.</p>
                            <p>If the store records delivery on time, you have {formatDuration(d.inspectionWindowSeconds)} to confirm; silence after that releases the payment and the guarantee to the store.</p>
                            <p>When delivery is confirmed with the store's signed receipt and your "received" confirmation inside the window, the store receives {d.priceXlm.toFixed(2)} XLM and gets its {d.guaranteeXlm.toFixed(2)} XLM guarantee back.</p>
                            <p>If the store does not record a receipt by the delivery deadline, you get {d.priceXlm.toFixed(2)} XLM plus the store's {d.guaranteeXlm.toFixed(2)} XLM guarantee back.</p>
                        </div>
                        <div class="mt-5 flex flex-wrap gap-3">
                            <button
                                type="button"
                                onclick={() => act(n.id, 'approve')}
                                disabled={busy !== null}
                                class="rounded-xl bg-[#B3141F] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#8F0F18] disabled:opacity-60"
                            >
                                {busy === 'approve'
                                    ? 'Locking both sides on Stellar testnet…'
                                    : `Approve and lock ${d.priceXlm.toFixed(2)} XLM`}
                            </button>
                            <button
                                type="button"
                                onclick={() => act(n.id, 'decline')}
                                disabled={busy !== null}
                                class="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                            >
                                {busy === 'decline' ? 'Declining…' : 'Decline'}
                            </button>
                        </div>
                        <p class="mt-3 text-xs text-stone-500">
                            Nothing moves until you approve. The assistants never hold your key.
                        </p>
                    </div>
                {/if}

                {#if n.status === 'expired' && !n.deal?.tx.open}
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <h2 class="text-lg font-bold text-stone-900">Deadline passed before approval</h2>
                        <p class="mt-2 text-sm text-stone-600">
                            Nothing was locked and no money moved. Ask the assistants to open a new
                            negotiation.
                        </p>
                    </div>
                {/if}

                {#if n.deal && n.deal.tx.open}
                    {@const d = n.deal}
                    {@const remaining = Math.max(0, d.deadline - now)}
                    <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h2 class="text-xl font-bold text-stone-900">The deal on Stellar testnet</h2>
                            <span class="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide {statusClass(n.status)}">
                                {statusLabels[n.status]}
                            </span>
                        </div>
                        <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <dt class="text-stone-500">Item</dt>
                            <dd class="text-right font-semibold text-stone-900">{n.item}</dd>
                            <dt class="text-stone-500">Price locked by buyer (DealEscrow)</dt>
                            <dd class="text-right font-semibold text-stone-900">{d.priceXlm.toFixed(2)} XLM</dd>
                            <dt class="text-stone-500">Store guarantee locked (ResponseBond)</dt>
                            <dd class="text-right font-semibold text-stone-900">{d.guaranteeXlm.toFixed(2)} XLM (20%)</dd>
                            <dt class="text-stone-500">Deadline</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {formatDeadline(d.deadline)}
                                {#if n.status === 'locked'}
                                    <span class="block text-xs font-semibold text-amber-800">{formatClock(remaining)} left</span>
                                {/if}
                            </dd>
                            <dt class="text-stone-500">Inspection window (deal term)</dt>
                            <dd class="text-right font-semibold text-stone-900">
                                {formatDuration(d.inspectionWindowSeconds)} after a timely receipt
                                {#if d.inspectionEndsAt}
                                    <span class="block text-xs font-semibold {n.status === 'inspection_ended' ? 'text-sky-800' : 'text-amber-800'}">
                                        {#if n.status === 'inspection_ended'}
                                            ended {formatDeadline(d.inspectionEndsAt)}
                                        {:else}
                                            {formatClock(Math.max(0, d.inspectionEndsAt - now))} left
                                        {/if}
                                    </span>
                                {/if}
                            </dd>
                            {#if d.contestedAt}
                                <dt class="text-stone-500">Contest opened</dt>
                                <dd class="text-right font-semibold text-stone-900">{formatDeadline(d.contestedAt)}</dd>
                                <dt class="text-stone-500">Reason (off-chain)</dt>
                                <dd class="text-right font-semibold text-stone-900">{d.contestReason}</dd>
                                <dt class="text-stone-500">Reason hash (on-chain)</dt>
                                <dd class="break-all text-right font-mono text-[11px] text-stone-700">{d.contestReasonHash}</dd>
                                {#if d.splitBps !== null}
                                    <dt class="text-stone-500">Mutual split proposal</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.splitBps / 100}% buyer · {100 - d.splitBps / 100}% store + guarantee
                                        {#if d.splitProposedBy}({d.splitProposedBy} assistant){/if}
                                    </dd>
                                {/if}
                            {/if}
                            <dt class="text-stone-500">Deal hash (recorded on-chain)</dt>
                            <dd class="break-all text-right font-mono text-[11px] text-stone-700">{d.dealHash}</dd>
                        </dl>

                        {#if d.balances}
                            <div class="mt-4 rounded-2xl bg-[#FAF7F2] p-4 text-xs text-stone-600">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="font-semibold text-stone-700">Escrow holding for this deal</span>
                                    <span class="font-mono font-bold text-stone-900">{d.balances.lockedXlm} XLM</span>
                                </div>
                                <div class="mt-2 grid gap-1 font-mono text-[11px]">
                                    <div class="flex justify-between gap-2">
                                        <span>Buyer wallet {shortAddress(d.buyerAddress)}</span>
                                        <span>{d.balances.buyerXlm} XLM</span>
                                    </div>
                                    <div class="flex justify-between gap-2">
                                        <span>Store wallet {shortAddress(d.storeAddress)}</span>
                                        <span>{d.balances.storeXlm} XLM</span>
                                    </div>
                                </div>
                                <div class="mt-2 text-[11px] text-stone-500">
                                    Disposable demo wallets, generated for this negotiation. No personal data on-chain — only hashes and amounts.
                                </div>
                            </div>
                        {/if}

                        <div class="mt-4 space-y-1.5 rounded-2xl border border-stone-200 bg-white p-4">
                            <p class="text-xs font-bold uppercase tracking-wide text-stone-500">
                                On Stellar testnet — live transaction links
                            </p>
                            {#each linkLabels as item}
                                {#if d.links[item.key]}
                                    <a
                                        href={d.links[item.key]}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="block break-all text-sm font-medium text-[#B3141F] underline decoration-[#B3141F]/30 underline-offset-2 hover:decoration-[#B3141F]"
                                    >
                                        {item.label} ↗
                                    </a>
                                {/if}
                            {/each}
                        </div>

                        {#if n.status === 'locked'}
                            <div class="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                                <p class="font-bold">Escrow locked with both locks.</p>
                                <p class="mt-1">
                                    Waiting for the store assistant to record the signed delivery receipt through the API.
                                </p>
                            </div>
                        {/if}

                        {#if n.status === 'receipt_recorded' && d.receiptHash}
                            <div class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <p class="text-sm font-bold text-emerald-950">Store delivered a signed receipt on time — inspection window open</p>
                                <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">Receipt hash: {d.receiptHash}</p>
                                {#if d.receiptSignature}
                                    <p class="mt-1 break-all font-mono text-[11px] text-emerald-900">Store signature: {d.receiptSignature.slice(0, 64)}…</p>
                                {/if}
                                <p class="mt-2 text-sm text-emerald-900">
                                    Your turn: confirm you received the item inside the inspection window
                                    (even after the original deadline). Silence until the window ends
                                    releases the payment and guarantee to the store.
                                </p>
                                <button
                                    type="button"
                                    onclick={() => act(n.id, 'confirm')}
                                    disabled={busy !== null}
                                    class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                >
                                    {busy === 'confirm' ? 'Releasing the payment…' : 'Confirm "received" and release payment'}
                                </button>
                                <div class="mt-4 rounded-xl border border-violet-200 bg-white/70 p-3">
                                    <p class="text-xs font-bold uppercase tracking-wide text-violet-900">
                                        Buyer contests the delivery (owner action)
                                    </p>
                                    <p class="mt-1 text-xs text-stone-600">
                                        The reason text stays off-chain; only its hash is recorded on
                                        Stellar testnet. Contesting freezes confirm, refund and inspection
                                        release until the contest is settled.
                                    </p>
                                    <textarea
                                        rows="2"
                                        maxlength="300"
                                        bind:value={contestReasonInput}
                                        class="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#B3141F] focus:ring-[#B3141F]"
                                        placeholder="Describe the delivery problem in one short sentence"
                                    ></textarea>
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'contest')}
                                        disabled={busy !== null || contestReasonInput.trim().length === 0}
                                        class="mt-2 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-bold text-violet-950 transition hover:bg-violet-100 disabled:opacity-60"
                                    >
                                        {busy === 'contest' ? 'Recording the contest on Stellar testnet…' : 'Contest delivery'}
                                    </button>
                                </div>
                            </div>
                        {/if}

                        {#if n.status === 'contested' && d.contestedAt}
                            <div class="mt-4 rounded-2xl border border-violet-300 bg-violet-50 p-4 text-sm text-violet-950">
                                <p class="font-bold">Delivery contested — automatic outcomes frozen</p>
                                <p class="mt-1">Reason (off-chain): “{d.contestReason}”</p>
                                <p class="mt-1 break-all font-mono text-[11px]">Reason hash (on-chain) · {d.contestReasonHash}</p>
                                {#if d.splitBps === null}
                                    <p class="mt-2">
                                        No split proposed yet. The buyer and store assistants may negotiate
                                        a mutual split through the API (<code class="font-mono text-xs">split-propose</code> / <code class="font-mono text-xs">split-accept</code>).
                                    </p>
                                {:else}
                                    <p class="mt-2">
                                        Proposed split: <strong>{d.splitBps / 100}% to the buyer</strong>,{' '}
                                        <strong>{100 - d.splitBps / 100}% to the store</strong> plus the{' '}
                                        {d.guaranteeXlm.toFixed(2)} XLM guarantee returned. Proposed by the{' '}
                                        {d.splitProposedBy} assistant.
                                    </p>
                                    <p class="mt-1 text-xs text-violet-800">
                                        Waiting for the {d.splitProposedBy === 'buyer' ? 'store' : 'buyer'} assistant to accept the current proposal through the API. A new proposal replaces this one.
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
                                            ? 'Settling on Stellar testnet…'
                                            : 'Store accepts the contest (refund buyer)'}
                                    </button>
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'withdraw-contest')}
                                        disabled={busy !== null}
                                        class="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                                    >
                                        {busy === 'withdraw-contest'
                                            ? 'Settling on Stellar testnet…'
                                            : 'Buyer withdraws the contest (release to store)'}
                                    </button>
                                </div>
                                <p class="mt-2 text-xs text-violet-800">
                                    With no agreement the funds stay locked; there is no external
                                    arbitrator in this prototype (arbitration is roadmap).
                                </p>
                            </div>
                        {/if}

                        {#if n.status === 'inspection_ended'}
                            <div class="mt-4 rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950">
                                <p class="font-bold">Inspection window ended with no buyer confirmation</p>
                                <p class="mt-1">
                                    {busy === 'inspection-release'
                                        ? 'Releasing the payment and guarantee to the store…'
                                        : `Silence releases ${d.priceXlm.toFixed(2)} XLM plus the ${d.guaranteeXlm.toFixed(2)} XLM guarantee to the store.`}
                                </p>
                                {#if busy !== 'inspection-release'}
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'inspection-release')}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        Release payment to the store
                                    </button>
                                {/if}
                            </div>
                        {/if}

                        {#if n.status === 'expired' && d.refundAvailable}
                            <div class="mt-4 rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950">
                                <p class="font-bold">Deadline passed without a timely receipt</p>
                                <p class="mt-1">
                                    {busy === 'refund'
                                        ? 'Claiming the refund with the guarantee…'
                                        : `The refund returns ${d.priceXlm.toFixed(2)} XLM plus the store's ${d.guaranteeXlm.toFixed(2)} XLM guarantee to the buyer.`}
                                </p>
                                {#if busy !== 'refund'}
                                    <button
                                        type="button"
                                        onclick={() => act(n.id, 'refund')}
                                        disabled={busy !== null}
                                        class="mt-3 rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
                                    >
                                        Claim refund with guarantee
                                    </button>
                                {/if}
                            </div>
                        {/if}

                        {#if n.status === 'declined'}
                            <div class="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-700">
                                <p class="font-bold">Owner declined the readable agreement.</p>
                                <p class="mt-1">Nothing was locked and no money moved.</p>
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
                                        ? 'Withdrawn contest receipt'
                                        : 'Receipt'
                                    : n.status === 'settled'
                                      ? d.settlementOutcome === 'split'
                                          ? 'Split settlement receipt'
                                          : 'Contest settlement receipt'
                                      : 'Refund receipt'}
                            </span>
                            <h2 class="mt-3 flex items-center gap-2 text-xl font-bold text-stone-900">
                                {#if n.status === 'released'}
                                    <PackageCheck size={22} class="text-emerald-700" />
                                    {d.settlementOutcome === 'withdrawn'
                                        ? 'Contest withdrawn — released to store'
                                        : d.buyerReceived
                                          ? 'Delivered and paid'
                                          : 'Inspection window ended — store paid'}
                                {:else if n.status === 'settled'}
                                    <ShieldCheck size={22} class="text-violet-700" />
                                    {d.settlementOutcome === 'split'
                                        ? 'Contested delivery settled by mutual split'
                                        : 'Contest accepted — buyer refunded'}
                                {:else}
                                    <Clock size={22} class="text-sky-700" />
                                    Deadline missed — refunded with guarantee
                                {/if}
                            </h2>
                            {#if n.status === 'released' && d.settlementOutcome === 'withdrawn'}
                                <p class="mt-1 text-sm text-stone-600">
                                    The buyer withdrew the contest; the deal settled as released, paying
                                    the store the amount plus its returned guarantee.
                                </p>
                            {:else if n.status === 'released' && !d.buyerReceived}
                                <p class="mt-1 text-sm text-stone-600">
                                    The store delivered on time and the buyer stayed silent; the
                                    inspection window ended and the payment plus the guarantee were
                                    released to the store.
                                </p>
                            {:else if n.status === 'settled' && d.settlementOutcome === 'split'}
                                <p class="mt-1 text-sm text-stone-600">
                                    The buyer contested the delivery inside the inspection window and
                                    both sides accepted the same split proposal. The amount was divided
                                    exactly; the rounding remainder and the guarantee went to the store.
                                </p>
                            {:else if n.status === 'settled'}
                                <p class="mt-1 text-sm text-stone-600">
                                    The buyer contested the delivery; the store accepted the contest.
                                    The deal amount was refunded to the buyer and the guarantee returned
                                    to the store.
                                </p>
                            {/if}
                            <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                <dt class="text-stone-500">What you bought</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    {n.status === 'refunded' ? 'Nothing — no delivery' : n.item}
                                </dd>
                                <dt class="text-stone-500">From</dt>
                                <dd class="text-right font-semibold text-stone-900">
                                    Store assistant ({n.storeName ?? 'store'}) · {shortAddress(d.storeAddress)}
                                </dd>
                                {#if n.status === 'released'}
                                    <dt class="text-stone-500">You paid</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.priceXlm.toFixed(2)} XLM</dd>
                                    <dt class="text-stone-500">Store guarantee returned</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.guaranteeXlm.toFixed(2)} XLM</dd>
                                {:else if n.status === 'settled' && d.settlementOutcome === 'split' && d.splitShares}
                                    <dt class="text-stone-500">Refunded to you (buyer)</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.splitShares.buyerShareXlm} XLM</dd>
                                    <dt class="text-stone-500">Paid to the store</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.splitShares.storeShareXlm} XLM + {d.splitShares.guaranteeXlm} XLM guarantee returned
                                    </dd>
                                {:else if n.status === 'settled'}
                                    <dt class="text-stone-500">Refunded to you (buyer)</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.priceXlm.toFixed(2)} XLM</dd>
                                    <dt class="text-stone-500">Store guarantee returned</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.guaranteeXlm.toFixed(2)} XLM</dd>
                                {:else}
                                    <dt class="text-stone-500">You got back</dt>
                                    <dd class="text-right font-semibold text-stone-900">
                                        {d.priceXlm.toFixed(2)} XLM + {d.guaranteeXlm.toFixed(2)} XLM guarantee
                                    </dd>
                                {/if}
                                {#if d.contestReason}
                                    <dt class="text-stone-500">Contest reason (off-chain)</dt>
                                    <dd class="text-right font-semibold text-stone-900">{d.contestReason}</dd>
                                    <dt class="text-stone-500">Reason hash (on-chain)</dt>
                                    <dd class="break-all text-right font-mono text-[11px] text-stone-700">{d.contestReasonHash}</dd>
                                {/if}
                                <dt class="text-stone-500">Deal hash</dt>
                                <dd class="break-all text-right font-mono text-[11px] text-stone-700">{d.dealHash}</dd>
                                {#if d.receiptHash}
                                    <dt class="text-stone-500">Receipt hash</dt>
                                    <dd class="break-all text-right font-mono text-[11px] text-stone-700">{d.receiptHash}</dd>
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
            <span>Live state polled from the assistant API · contract {shortAddress(n.contractId)}</span>
            <span class="ml-auto inline-flex items-center gap-1"><Radio size={12} /> poll #{pollCount}</span>
        </div>
    {/if}
</section>
