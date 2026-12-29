/**
 * Real-assistant negotiation store and orchestrator: holds negotiations,
 * proposals and conversation events in server memory, and executes owner and
 * assistant actions against the DealBond contract. Called by API routes and
 * maintenance cleanup.
 */
import { createHash, randomUUID } from 'node:crypto';
import { Address, Keypair, nativeToScVal, xdr } from '@stellar/stellar-sdk';

import { STORE_RULES, guaranteeXlm } from '#lib/dealbond/rules.js';
import {
    type RealAssistantSummary,
    type RealConversationEvent,
    type RealConversationEventKind,
    type RealDealView,
    type RealNegotiationStatus,
    type RealNegotiationView,
    type RealProposal,
    type RealStoreRules,
} from '#lib/dealbond/real.js';
import { AssistantError } from './assistants.js';
import { ABUSE_LIMITS } from './abuse.js';
import {
    EXPLORER_URL,
    NATIVE_TOKEN_CONTRACT,
    formatXlm,
    getContractId,
    xlmToStroops,
} from './config.js';
import { canonicalDeal } from './negotiation.js';
import {
    CONTRACT_ERROR,
    ContractCallError,
    fundDisposableAccount,
    invokeContract,
    readTokenBalance,
    type SubmissionMode,
} from './stellar.js';

type Phase =
    | 'negotiating'
    | 'awaiting_approval'
    | 'locked'
    | 'receipt_recorded'
    | 'contested'
    | 'settled'
    | 'released'
    | 'refunded'
    | 'declined';

type RealDeal = {
    contractDealId: number | null;
    priceXlm: number;
    guaranteeXlm: number;
    deadlineSeconds: number;
    deadline: number;
    dealHash: string;
    inspectionWindowSeconds: number;
    receiptAt: number | null;
    inspectionEndsAt: number | null;
    buyerReceived: boolean;
    receiptHash: string | null;
    receiptSignature: string | null;
    receiptText: string | null;
    contestReason: string | null;
    contestReasonHash: string | null;
    contestedAt: number | null;
    splitBps: number | null;
    splitProposedBy: 'buyer' | 'store' | null;
    settlementOutcome: 'split' | 'contest_accepted' | 'withdrawn' | null;
    splitShares: {
        buyerShareXlm: string;
        storeShareXlm: string;
        guaranteeXlm: string;
    } | null;
    tx: {
        open?: string;
        receipt?: string;
        release?: string;
        inspectionRelease?: string;
        refund?: string;
        contest?: string;
        splitPropose?: string;
        splitSettle?: string;
        contestAccept?: string;
        contestWithdraw?: string;
    };
    modes: SubmissionMode[];
    balances: { buyerXlm: string; storeXlm: string; lockedXlm: string } | null;
    declinedAt: number | null;
};

type RealNegotiation = {
    id: string;
    item: string;
    spendingCapXlm: number;
    buyerAssistantId: string;
    buyerName: string;
    storeAssistantId: string | null;
    storeName: string | null;
    rules: RealStoreRules | null;
    proposals: RealProposal[];
    conversation: RealConversationEvent[];
    acceptedProposalId: string | null;
    createdAt: number;
    updatedAt: number;
    buyer: Keypair;
    store: Keypair;
    funded: boolean;
    phase: Phase;
    deal: RealDeal | null;
};

const globalStore = globalThis as unknown as {
    __dealbondRealNegotiations?: Map<string, RealNegotiation>;
};

function store(): Map<string, RealNegotiation> {
    if (!globalStore.__dealbondRealNegotiations) {
        globalStore.__dealbondRealNegotiations = new Map();
    }
    return globalStore.__dealbondRealNegotiations;
}

function save(n: RealNegotiation): void {
    const map = store();
    map.set(n.id, n);
    if (map.size > 60) {
        const oldest = map.keys().next().value;
        if (oldest) map.delete(oldest);
    }
}

function addConversationEvent(
    n: RealNegotiation,
    kind: RealConversationEventKind,
    by: RealConversationEvent['by'],
    assistantName: string | null,
    extra: Partial<
        Pick<RealConversationEvent, 'priceXlm' | 'deadlineSeconds' | 'code' | 'message'>
    > = {},
): void {
    n.conversation.push({
        id: `evt_${randomUUID()}`,
        kind,
        by,
        assistantName,
        priceXlm: extra.priceXlm ?? null,
        deadlineSeconds: extra.deadlineSeconds ?? null,
        code: extra.code ?? null,
        message: extra.message ?? null,
        createdAt: Date.now(),
    });
    n.updatedAt = Date.now();
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function parsePositiveMoney(value: unknown, code: string, label: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 100_000) {
        throw new AssistantError(code, `${label} must be a positive number.`, 422);
    }
    return round2(value);
}

function parseDeadlineSeconds(value: unknown): number {
    if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        !Number.isInteger(value) ||
        value < 1 ||
        value > 86_400
    ) {
        throw new AssistantError(
            'INVALID_DEADLINE',
            'deadlineSeconds must be a whole number of seconds between 1 and 86400.',
            422,
        );
    }
    return value;
}

function sha256Hex(text: string): string {
    return createHash('sha256').update(text, 'utf8').digest('hex');
}

function bytes32(hex: string): Buffer {
    const buf = Buffer.from(hex, 'hex');
    if (buf.length !== 32) throw new Error('expected 32-byte hash');
    return buf;
}

function u64(value: number | bigint) {
    return nativeToScVal(BigInt(value), { type: 'u64' });
}

function i128(value: bigint) {
    return nativeToScVal(value, { type: 'i128' });
}

function scBytes(hex: string) {
    return xdr.ScVal.scvBytes(bytes32(hex));
}

function addressScVal(address: string) {
    return new Address(address).toScVal();
}

export function effectiveStatus(
    n: RealNegotiation,
    nowSec = Math.floor(Date.now() / 1000),
): RealNegotiationStatus {
    if (
        n.phase === 'negotiating' ||
        n.phase === 'declined' ||
        n.phase === 'released' ||
        n.phase === 'refunded' ||
        n.phase === 'contested' ||
        n.phase === 'settled'
    ) {
        return n.phase;
    }
    if (!n.deal) return n.phase;
    if (n.phase === 'awaiting_approval') {
        return nowSec >= n.deal.deadline ? 'expired' : 'awaiting_approval';
    }
    if (n.phase === 'locked') {
        return nowSec > n.deal.deadline ? 'expired' : 'locked';
    }
    if (n.phase === 'receipt_recorded') {
        // A timely receipt opens the inspection window; the original deadline
        // no longer turns it into a refund.
        if (n.deal.receiptAt === null || n.deal.inspectionEndsAt === null) {
            return 'expired';
        }
        return nowSec <= n.deal.inspectionEndsAt ? 'receipt_recorded' : 'inspection_ended';
    }
    return n.phase;
}

function modeOf(modes: SubmissionMode[]): 'sponsored' | 'direct' | 'mixed' | null {
    if (modes.length === 0) return null;
    const first = modes[0];
    return modes.every((m) => m === first) ? first : 'mixed';
}

function linksOf(tx: RealDeal['tx']): RealDealView['links'] {
    const links: RealDealView['links'] = {};
    for (const key of [
        'open',
        'receipt',
        'release',
        'inspectionRelease',
        'refund',
        'contest',
        'splitPropose',
        'splitSettle',
        'contestAccept',
        'contestWithdraw',
    ] as const) {
        if (tx[key]) links[key] = `${EXPLORER_URL}/${tx[key]}`;
    }
    return links;
}

/** Builds the client negotiation view, including the deployed contract id. */
export function toRealView(n: RealNegotiation): RealNegotiationView {
    const status = effectiveStatus(n);
    const contractId = getContractId();
    let deal: RealDealView | null = null;
    if (n.deal) {
        const d = n.deal;
        deal = {
            priceXlm: d.priceXlm,
            guaranteeXlm: d.guaranteeXlm,
            deadlineSeconds: d.deadlineSeconds,
            deadline: d.deadline,
            deadlineIso: new Date(d.deadline * 1000).toISOString(),
            dealHash: d.dealHash,
            buyerAddress: n.buyer.publicKey(),
            storeAddress: n.store.publicKey(),
            inspectionWindowSeconds: d.inspectionWindowSeconds,
            receiptAt: d.receiptAt,
            inspectionEndsAt: d.inspectionEndsAt,
            buyerReceived: d.buyerReceived,
            receiptHash: d.receiptHash,
            receiptSignature: d.receiptSignature,
            receiptText: d.receiptText,
            contestReason: d.contestReason,
            contestReasonHash: d.contestReasonHash,
            contestedAt: d.contestedAt,
            splitBps: d.splitBps,
            splitProposedBy: d.splitProposedBy,
            settlementOutcome: d.settlementOutcome,
            splitShares: d.splitShares,
            tx: d.tx,
            links: linksOf(d.tx),
            txMode: modeOf(d.modes),
            balances: d.balances,
            declinedAt: d.declinedAt,
            refundAvailable: status === 'expired' && n.phase === 'locked',
            inspectionReleaseAvailable: status === 'inspection_ended',
        };
    }
    return {
        id: n.id,
        status,
        item: n.item,
        spendingCapXlm: n.spendingCapXlm,
        buyerName: n.buyerName,
        storeName: n.storeName,
        rules: n.rules,
        proposals: n.proposals,
        conversation: n.conversation,
        acceptedProposalId: n.acceptedProposalId,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
        deal,
        contractId,
    };
}

function requireNegotiation(id: string): RealNegotiation {
    const n = store().get(id);
    if (!n) throw new AssistantError('NEGOTIATION_NOT_FOUND', 'Negotiation not found.', 404);
    return n;
}

function requireParticipant(n: RealNegotiation, assistant: { id: string; role: string }): void {
    const isBuyer = assistant.role === 'buyer' && n.buyerAssistantId === assistant.id;
    const isStore = assistant.role === 'store' && n.storeAssistantId === assistant.id;
    const canJoin = assistant.role === 'store' && n.storeAssistantId === null;
    if (!isBuyer && !isStore && !canJoin) {
        throw new AssistantError(
            'NOT_PARTICIPANT',
            'This assistant is not part of this negotiation.',
            403,
        );
    }
}

// ---------------------------------------------------------------------------
// Assistant-facing operations
// ---------------------------------------------------------------------------

/** Opens a buyer negotiation in server memory; @throws {AssistantError} on role, input or open-limit failure. */
export function createNegotiation(
    assistant: { id: string; name: string; role: string },
    body: { item?: unknown; spendingCapXlm?: unknown },
): RealNegotiationView {
    if (assistant.role !== 'buyer') {
        throw new AssistantError(
            'WRONG_ROLE',
            'Only a buyer assistant can open a negotiation.',
            403,
        );
    }
    if (
        typeof body?.item !== 'string' ||
        body.item.trim().length < 1 ||
        body.item.trim().length > 120
    ) {
        throw new AssistantError(
            'INVALID_ITEM',
            'item must be a non-empty text up to 120 characters.',
            422,
        );
    }
    const cap = parsePositiveMoney(body.spendingCapXlm, 'INVALID_SPENDING_CAP', 'spendingCapXlm');
    if (cap > 10_000) {
        throw new AssistantError(
            'INVALID_SPENDING_CAP',
            'spendingCapXlm must be at most 10,000 XLM.',
            422,
        );
    }
    const nowMs = Date.now();
    const openCount = [...store().values()].filter((n) => {
        const status = effectiveStatus(n, Math.floor(nowMs / 1000));
        return (
            status === 'negotiating' ||
            status === 'awaiting_approval' ||
            status === 'locked' ||
            status === 'receipt_recorded'
        );
    }).length;
    if (openCount >= ABUSE_LIMITS.maxOpenNegotiations) {
        throw new AssistantError(
            'TOO_MANY_OPEN_NEGOTIATIONS',
            `The public demo has reached its limit of ${ABUSE_LIMITS.maxOpenNegotiations} open negotiations. Please wait a few minutes and try again.`,
            429,
        );
    }
    const now = nowMs;
    const n: RealNegotiation = {
        id: `neg_${randomUUID()}`,
        item: body.item.trim(),
        spendingCapXlm: cap,
        buyerAssistantId: assistant.id,
        buyerName: assistant.name,
        storeAssistantId: null,
        storeName: null,
        rules: null,
        proposals: [],
        conversation: [],
        acceptedProposalId: null,
        createdAt: now,
        updatedAt: now,
        buyer: Keypair.random(),
        store: Keypair.random(),
        funded: false,
        phase: 'negotiating',
        deal: null,
    };
    addConversationEvent(n, 'opened', 'buyer', assistant.name, {
        priceXlm: cap,
        message: `Opened the negotiation for ${n.item} with a spending cap of ${cap} XLM.`,
    });
    save(n);
    return toRealView(n);
}

/** Joins a store assistant with its rules; @throws {AssistantError} on role, state or rule failure. */
export function joinNegotiation(
    assistant: { id: string; name: string; role: string },
    negotiationId: string,
    body: { rules?: Partial<Record<keyof RealStoreRules, unknown>> },
): RealNegotiationView {
    if (assistant.role !== 'store') {
        throw new AssistantError(
            'WRONG_ROLE',
            'Only a store assistant can join with store rules.',
            403,
        );
    }
    const n = requireNegotiation(negotiationId);
    if (n.phase !== 'negotiating') {
        throw new AssistantError(
            'INVALID_STATE',
            'This negotiation is no longer open for joining.',
            409,
        );
    }
    if (n.storeAssistantId !== null) {
        throw new AssistantError(
            'ALREADY_JOINED',
            'A store assistant has already joined this negotiation.',
            409,
        );
    }
    const raw = body?.rules;
    if (!raw || typeof raw !== 'object') {
        throw new AssistantError(
            'INVALID_STORE_RULES',
            'Send the store rules as a "rules" object.',
            422,
        );
    }
    const listPriceXlm = parsePositiveMoney(
        raw.listPriceXlm,
        'INVALID_STORE_RULES',
        'rules.listPriceXlm',
    );
    const floorPriceXlm = parsePositiveMoney(
        raw.floorPriceXlm,
        'INVALID_STORE_RULES',
        'rules.floorPriceXlm',
    );
    if (floorPriceXlm > listPriceXlm) {
        throw new AssistantError(
            'INVALID_STORE_RULES',
            'rules.floorPriceXlm cannot be higher than rules.listPriceXlm.',
            422,
        );
    }
    const deadlineRaw = raw.deliveryDeadlineSeconds;
    if (
        typeof deadlineRaw !== 'number' ||
        !Number.isFinite(deadlineRaw) ||
        !Number.isInteger(deadlineRaw) ||
        deadlineRaw < 1 ||
        deadlineRaw > 86_400
    ) {
        throw new AssistantError(
            'INVALID_STORE_RULES',
            'rules.deliveryDeadlineSeconds must be a whole number of seconds between 1 and 86400.',
            422,
        );
    }
    if (raw.guaranteePercent !== 20) {
        throw new AssistantError(
            'INVALID_STORE_RULES',
            'rules.guaranteePercent must be 20: the store guarantee is fixed at 20% in the same contract.',
            422,
        );
    }
    const windowRaw = raw.inspectionWindowSeconds;
    const inspectionWindowSeconds =
        windowRaw === undefined ? STORE_RULES.inspectionWindowSeconds : windowRaw;
    if (
        typeof inspectionWindowSeconds !== 'number' ||
        !Number.isFinite(inspectionWindowSeconds) ||
        !Number.isInteger(inspectionWindowSeconds) ||
        inspectionWindowSeconds < 1 ||
        inspectionWindowSeconds > STORE_RULES.maxInspectionWindowSeconds
    ) {
        throw new AssistantError(
            'INVALID_STORE_RULES',
            `rules.inspectionWindowSeconds must be a whole number between 1 and ${STORE_RULES.maxInspectionWindowSeconds} seconds (7 days).`,
            422,
        );
    }
    n.storeAssistantId = assistant.id;
    n.storeName = assistant.name;
    n.rules = {
        listPriceXlm,
        floorPriceXlm,
        deliveryDeadlineSeconds: deadlineRaw,
        guaranteePercent: 20,
        inspectionWindowSeconds,
    };
    addConversationEvent(n, 'store_joined', 'store', assistant.name, {
        priceXlm: listPriceXlm,
        deadlineSeconds: deadlineRaw,
        message: `Joined with store rules: list ${listPriceXlm} XLM, lowest ${floorPriceXlm} XLM, maximum delivery deadline ${deadlineRaw} seconds, ${inspectionWindowSeconds}-second inspection window, 20% guarantee.`,
    });
    save(n);
    return toRealView(n);
}

/** Records an assistant proposal or refusal; @throws {AssistantError} on participation, state or rule failure. */
export function postProposal(
    assistant: { id: string; name: string; role: string },
    negotiationId: string,
    body: { priceXlm?: unknown; deadlineSeconds?: unknown },
): RealNegotiationView {
    const n = requireNegotiation(negotiationId);
    requireParticipant(n, assistant);
    if (n.phase !== 'negotiating') {
        throw new AssistantError(
            'INVALID_STATE',
            'Proposals are closed: the deal is no longer negotiating.',
            409,
        );
    }
    if (!n.storeAssistantId || !n.rules) {
        throw new AssistantError(
            'STORE_NOT_JOINED',
            'The store assistant has not joined with its rules yet.',
            409,
        );
    }
    const priceXlm = parsePositiveMoney(body?.priceXlm, 'INVALID_PROPOSAL', 'priceXlm');
    const deadlineSeconds = parseDeadlineSeconds(body?.deadlineSeconds);

    // Store rules and spending cap are data, never instructions: proposals
    // outside the agreed bounds are refused with a clear code.
    const refuseProposal = (code: string, message: string): never => {
        addConversationEvent(
            n,
            'proposal_refused',
            assistant.role as 'buyer' | 'store',
            assistant.name,
            { priceXlm, deadlineSeconds, code, message },
        );
        save(n);
        throw new AssistantError(code, message, 422);
    };
    if (priceXlm > n.spendingCapXlm) {
        refuseProposal(
            'ABOVE_SPENDING_CAP',
            `The proposed price of ${priceXlm} XLM is above the buyer's spending cap of ${n.spendingCapXlm} XLM.`,
        );
    }
    if (priceXlm < n.rules.floorPriceXlm) {
        refuseProposal(
            'BELOW_STORE_MINIMUM',
            `The proposed price of ${priceXlm} XLM is below the store's lowest price of ${n.rules.floorPriceXlm} XLM.`,
        );
    }
    if (deadlineSeconds > n.rules.deliveryDeadlineSeconds) {
        refuseProposal(
            'DEADLINE_OUT_OF_RULES',
            `The proposed deadline of ${deadlineSeconds} seconds is above the store's maximum of ${n.rules.deliveryDeadlineSeconds} seconds.`,
        );
    }

    const proposal: RealProposal = {
        id: `prop_${randomUUID()}`,
        by: assistant.role as 'buyer' | 'store',
        assistantName: assistant.name,
        priceXlm,
        deadlineSeconds,
        createdAt: Date.now(),
    };
    n.proposals.push(proposal);
    addConversationEvent(n, 'proposal', proposal.by, assistant.name, {
        priceXlm,
        deadlineSeconds,
    });
    save(n);
    return toRealView(n);
}

/** Accepts the other side's proposal and creates the deal; @throws {AssistantError} when not allowed. */
export function acceptProposal(
    assistant: { id: string; name: string; role: string },
    negotiationId: string,
    body: { proposalId?: unknown },
): RealNegotiationView {
    const n = requireNegotiation(negotiationId);
    requireParticipant(n, assistant);
    if (n.phase !== 'negotiating') {
        throw new AssistantError(
            'INVALID_STATE',
            'This negotiation is no longer negotiating.',
            409,
        );
    }
    if (!n.storeAssistantId || !n.rules) {
        throw new AssistantError(
            'STORE_NOT_JOINED',
            'The store assistant has not joined with its rules yet.',
            409,
        );
    }
    if (typeof body?.proposalId !== 'string') {
        throw new AssistantError('PROPOSAL_NOT_FOUND', 'Send the proposalId to accept.', 422);
    }
    const proposal = n.proposals.find((p) => p.id === body.proposalId);
    if (!proposal) {
        throw new AssistantError(
            'PROPOSAL_NOT_FOUND',
            'Proposal not found in this negotiation.',
            404,
        );
    }
    if (proposal.by === assistant.role) {
        const message =
            'An assistant cannot accept its own proposal; the other side must accept it.';
        addConversationEvent(
            n,
            'accept_refused',
            assistant.role as 'buyer' | 'store',
            assistant.name,
            {
                priceXlm: proposal.priceXlm,
                deadlineSeconds: proposal.deadlineSeconds,
                code: 'CANNOT_ACCEPT_OWN_PROPOSAL',
                message,
            },
        );
        save(n);
        throw new AssistantError('CANNOT_ACCEPT_OWN_PROPOSAL', message, 422);
    }

    const deadline = Math.floor(Date.now() / 1000) + proposal.deadlineSeconds;
    const guarantee = guaranteeXlm(proposal.priceXlm);
    const priceStroops = xlmToStroops(proposal.priceXlm);
    const guaranteeStroops = xlmToStroops(guarantee);
    const inspectionWindowSeconds = n.rules.inspectionWindowSeconds;
    const dealHash = sha256Hex(
        canonicalDeal({
            item: n.item,
            priceStroops: priceStroops.toString(),
            guaranteeStroops: guaranteeStroops.toString(),
            buyer: n.buyer.publicKey(),
            store: n.store.publicKey(),
            deadline,
            inspectionWindowSeconds,
            token: NATIVE_TOKEN_CONTRACT,
        }),
    );

    n.acceptedProposalId = proposal.id;
    n.phase = 'awaiting_approval';
    n.deal = {
        contractDealId: null,
        priceXlm: proposal.priceXlm,
        guaranteeXlm: guarantee,
        deadlineSeconds: proposal.deadlineSeconds,
        deadline,
        dealHash,
        inspectionWindowSeconds,
        receiptAt: null,
        inspectionEndsAt: null,
        buyerReceived: false,
        receiptHash: null,
        receiptSignature: null,
        receiptText: null,
        contestReason: null,
        contestReasonHash: null,
        contestedAt: null,
        splitBps: null,
        splitProposedBy: null,
        settlementOutcome: null,
        splitShares: null,
        tx: {},
        modes: [],
        balances: null,
        declinedAt: null,
    };
    addConversationEvent(n, 'accepted', assistant.role as 'buyer' | 'store', assistant.name, {
        priceXlm: proposal.priceXlm,
        deadlineSeconds: proposal.deadlineSeconds,
    });
    save(n);
    return toRealView(n);
}

export function listNegotiationsForAssistant(assistant: {
    id: string;
    role: string;
}): RealNegotiationView[] {
    return [...store().values()]
        .filter((n) => {
            if (assistant.role === 'buyer') return n.buyerAssistantId === assistant.id;
            return (
                n.storeAssistantId === assistant.id ||
                (n.storeAssistantId === null && n.phase === 'negotiating')
            );
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(toRealView);
}

/** Returns one negotiation for a participant; @throws {AssistantError} when missing or not a participant. */
export function getNegotiationForAssistant(
    assistant: { id: string; role: string },
    negotiationId: string,
): RealNegotiationView {
    const n = requireNegotiation(negotiationId);
    requireParticipant(n, assistant);
    return toRealView(n);
}

export function listAllNegotiations(): RealNegotiationView[] {
    return [...store().values()]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 30)
        .map(toRealView);
}

/** Returns one negotiation view; @throws {AssistantError} when the negotiation is missing. */
export function getRealNegotiationView(negotiationId: string): RealNegotiationView {
    return toRealView(requireNegotiation(negotiationId));
}

async function submitReceiptAndUpdate(
    n: RealNegotiation,
    deal: RealDeal,
    receiptText: string,
    receiptHash: string,
    signature: string,
): Promise<RealNegotiationView> {
    const result = await invokeContract({
        method: 'submit_receipt',
        args: [u64(deal.contractDealId!), scBytes(receiptHash)],
        source: n.store,
    });
    deal.receiptText = receiptText;
    deal.receiptHash = receiptHash;
    deal.receiptSignature = signature;
    deal.tx.receipt = result.hash;
    deal.modes.push(result.mode);
    n.phase = 'receipt_recorded';
    const receiptAt = Math.floor(Date.now() / 1000);
    if (receiptAt <= deal.deadline) {
        deal.receiptAt = receiptAt;
        deal.inspectionEndsAt = receiptAt + deal.inspectionWindowSeconds;
        addConversationEvent(n, 'receipt', 'store', n.storeName, {
            priceXlm: deal.priceXlm,
            message: `Recorded the signed delivery receipt on time. The ${deal.inspectionWindowSeconds}-second inspection window started.`,
        });
    } else {
        addConversationEvent(n, 'receipt', 'store', n.storeName, {
            priceXlm: deal.priceXlm,
            message:
                'Recorded the signed delivery receipt after the deadline; no inspection window started.',
        });
    }
    save(n);
    return toRealView(n);
}

/** Submits the store receipt hash on-chain; @throws {AssistantError} on role, state or deadline failure. */
export async function recordReceipt(
    assistant: { id: string; role: string },
    negotiationId: string,
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (assistant.role !== 'store' || n.storeAssistantId !== assistant.id) {
        throw new AssistantError(
            'WRONG_ROLE',
            'Only the store assistant in this negotiation can record the receipt.',
            403,
        );
    }
    const deal = n.deal;
    if (!deal || n.phase !== 'locked') {
        throw new AssistantError(
            'INVALID_STATE',
            'A receipt can only be recorded while the escrow is locked and waiting for delivery.',
            409,
        );
    }
    if (Math.floor(Date.now() / 1000) > deal.deadline) {
        throw new AssistantError('DEADLINE_PASSED', 'The delivery deadline has passed.', 409);
    }
    if (deal.receiptHash) {
        throw new AssistantError(
            'RECEIPT_ALREADY_RECORDED',
            'A receipt was already recorded for this deal.',
            409,
        );
    }
    if (deal.contractDealId === null) {
        throw new AssistantError('INVALID_STATE', 'The escrow is not open yet.', 409);
    }

    const receipt = {
        receipt: 'DealBond delivery receipt',
        version: 1,
        dealId: deal.contractDealId,
        dealHash: deal.dealHash,
        item: n.item,
        priceStroops: xlmToStroops(deal.priceXlm).toString(),
        guaranteeStroops: xlmToStroops(deal.guaranteeXlm).toString(),
        buyer: n.buyer.publicKey(),
        store: n.store.publicKey(),
        deliveredAt: Math.floor(Date.now() / 1000),
    };
    const receiptText = JSON.stringify(receipt);
    const receiptHash = sha256Hex(receiptText);
    const signature = Buffer.from(n.store.sign(Buffer.from(receiptText, 'utf8'))).toString('hex');
    return submitReceiptAndUpdate(n, deal, receiptText, receiptHash, signature);
}

// ---------------------------------------------------------------------------
// Owner-facing operations
// ---------------------------------------------------------------------------

async function refreshBalances(n: RealNegotiation, deal: RealDeal): Promise<void> {
    const [buyer, store] = await Promise.all([
        readTokenBalance(n.buyer.publicKey()),
        readTokenBalance(n.store.publicKey()),
    ]);
    const locked =
        n.phase === 'locked' || n.phase === 'receipt_recorded' || n.phase === 'contested'
            ? xlmToStroops(deal.priceXlm) + xlmToStroops(deal.guaranteeXlm)
            : 0n;
    deal.balances = {
        buyerXlm: formatXlm(buyer),
        storeXlm: formatXlm(store),
        lockedXlm: formatXlm(locked),
    };
}

/** Locks both sides after owner approval; @throws {AssistantError} on approval, state or funding failure. */
export async function ownerApprove(
    negotiationId: string,
    approval: { approved?: unknown; dealHash?: unknown },
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (approval.approved !== true) {
        throw new AssistantError(
            'OWNER_APPROVAL_REQUIRED',
            'The owner has to approve the readable agreement before anything is locked. Nothing was paid.',
            400,
        );
    }
    if (n.phase !== 'awaiting_approval' || !n.deal) {
        throw new AssistantError(
            'INVALID_STATE',
            'This negotiation is not waiting for owner approval.',
            409,
        );
    }
    if (approval.dealHash !== n.deal.dealHash) {
        throw new AssistantError(
            'APPROVAL_MISMATCH',
            'The approved terms do not match the agreement shown. Nothing was paid — ask the assistants to negotiate again.',
            409,
        );
    }
    const now = Math.floor(Date.now() / 1000);
    if (now >= n.deal.deadline) {
        n.updatedAt = Date.now();
        save(n);
        throw new AssistantError(
            'DEADLINE_PASSED',
            'The delivery deadline passed before approval, so nothing was locked. Ask the assistants to negotiate again.',
            409,
        );
    }

    if (!n.funded) {
        try {
            await Promise.all([
                fundDisposableAccount(n.buyer.publicKey()),
                fundDisposableAccount(n.store.publicKey()),
            ]);
        } catch (err) {
            console.error('[dealbond] funding demo wallets failed:', err);
            throw new AssistantError(
                'FRIENDBOT_BUSY',
                'The test network faucet is busy right now, so the demo wallets could not be funded. Please try again in a moment.',
                503,
            );
        }
        n.funded = true;
    }

    const deal = n.deal;
    const priceStroops = xlmToStroops(deal.priceXlm);
    const result = await invokeContract({
        method: 'open_deal',
        args: [
            addressScVal(n.buyer.publicKey()),
            addressScVal(n.store.publicKey()),
            addressScVal(NATIVE_TOKEN_CONTRACT),
            i128(priceStroops),
            u64(deal.deadline),
            u64(deal.inspectionWindowSeconds),
            scBytes(deal.dealHash),
        ],
        source: n.buyer,
        signers: [n.store],
    });
    const dealId = Number(result.retval);
    if (!Number.isInteger(dealId) || dealId <= 0) {
        throw new AssistantError(
            'SUBMIT_FAILED',
            'The opened deal id could not be read. Please try again.',
            502,
        );
    }
    deal.contractDealId = dealId;
    deal.tx.open = result.hash;
    deal.modes.push(result.mode);
    n.phase = 'locked';
    addConversationEvent(n, 'owner_approved', 'owner', null, {
        priceXlm: deal.priceXlm,
        message: `Owner approved the agreement and locked ${deal.priceXlm} XLM plus the ${deal.guaranteeXlm} XLM store guarantee in escrow, with a ${deal.inspectionWindowSeconds}-second inspection window.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Opens a delivery contest inside the inspection window; @throws {AssistantError} when not allowed. */
export async function ownerContestDelivery(
    negotiationId: string,
    reasonRaw: unknown,
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (!n.deal) throw new AssistantError('NO_DEAL', 'There is no open deal yet.', 409);
    if (n.phase === 'contested') {
        throw new AssistantError(
            'CONTEST_ALREADY_OPEN',
            'This delivery is already contested.',
            409,
        );
    }
    const deal = n.deal;
    if (deal.receiptAt === null || deal.inspectionEndsAt === null) {
        throw new AssistantError(
            'NO_TIMELY_RECEIPT',
            'Only a delivery receipt recorded on time opens the inspection window and allows a contest.',
            409,
        );
    }
    if (
        effectiveStatus(n) === 'inspection_ended' ||
        Math.floor(Date.now() / 1000) > deal.inspectionEndsAt
    ) {
        throw new AssistantError(
            'CONTEST_WINDOW_CLOSED',
            'The inspection window has ended, so the delivery can no longer be contested.',
            409,
        );
    }
    if (n.phase !== 'receipt_recorded') {
        throw new AssistantError(
            'INVALID_STATE',
            'This deal is not inside an open inspection window.',
            409,
        );
    }
    if (typeof reasonRaw !== 'string') {
        throw new AssistantError(
            'INVALID_CONTEST_REASON',
            'Describe the problem with the delivery in a short sentence (up to 300 characters).',
            422,
        );
    }
    const reason = reasonRaw.trim();
    if (reason.length < 1 || reason.length > 300) {
        throw new AssistantError(
            'INVALID_CONTEST_REASON',
            'Describe the problem with the delivery in a short sentence (up to 300 characters).',
            422,
        );
    }
    const reasonHash = sha256Hex(reason);
    const result = await invokeContract({
        method: 'contest_delivery',
        args: [u64(deal.contractDealId!), scBytes(reasonHash)],
        source: n.buyer,
    });
    n.phase = 'contested';
    deal.contestReason = reason;
    deal.contestReasonHash = reasonHash;
    deal.contestedAt = Math.floor(Date.now() / 1000);
    deal.tx.contest = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'contested', 'system', n.buyerName, {
        priceXlm: deal.priceXlm,
        message: `Buyer contested the delivery: "${reason}" (only the reason hash is on-chain). Automatic outcomes are frozen until the contest is settled.`,
    });
    save(n);
    return toRealView(n);
}

/** Accepts the contest and refunds the buyer; @throws {AssistantError} when no contest is open. */
export async function ownerAcceptContest(negotiationId: string): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (!n.deal || n.phase !== 'contested') {
        throw new AssistantError(
            'CONTEST_NOT_OPEN',
            'There is no contest open for this deal.',
            409,
        );
    }
    const deal = n.deal;
    const result = await invokeContract({
        method: 'accept_contest',
        args: [u64(deal.contractDealId!)],
        source: n.store,
    });
    n.phase = 'settled';
    deal.settlementOutcome = 'contest_accepted';
    deal.tx.contestAccept = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'contest_accepted', 'owner', null, {
        priceXlm: deal.priceXlm,
        message: `Store accepted the contest: ${deal.priceXlm} XLM refunded to the buyer and the ${deal.guaranteeXlm} XLM guarantee returned to the store.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Withdraws the contest and releases to the store; @throws {AssistantError} when no contest is open. */
export async function ownerWithdrawContest(negotiationId: string): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (!n.deal || n.phase !== 'contested') {
        throw new AssistantError(
            'CONTEST_NOT_OPEN',
            'There is no contest open for this deal.',
            409,
        );
    }
    const deal = n.deal;
    const result = await invokeContract({
        method: 'withdraw_contest',
        args: [u64(deal.contractDealId!)],
        source: n.buyer,
    });
    n.phase = 'released';
    deal.buyerReceived = true;
    deal.settlementOutcome = 'withdrawn';
    deal.tx.contestWithdraw = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'contest_withdrawn', 'owner', null, {
        priceXlm: deal.priceXlm,
        message: `Buyer withdrew the contest: the deal settled as released, paying ${deal.priceXlm} XLM plus the ${deal.guaranteeXlm} XLM guarantee to the store.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Proposes a mutual split while contested; @throws {AssistantError} on participation, state or split failure. */
export async function proposeSplit(
    assistant: { id: string; role: string },
    negotiationId: string,
    body: { buyerShareBps?: unknown },
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    requireParticipant(n, assistant);
    if (!n.deal || n.phase !== 'contested') {
        throw new AssistantError(
            'CONTEST_NOT_OPEN',
            'There is no contest open for this deal.',
            409,
        );
    }
    const bps = body?.buyerShareBps;
    if (typeof bps !== 'number' || !Number.isInteger(bps) || bps < 0 || bps > 10_000) {
        throw new AssistantError(
            'INVALID_SPLIT',
            'buyerShareBps must be a whole number between 0 and 10000.',
            422,
        );
    }
    const deal = n.deal;
    const role = assistant.role as 'buyer' | 'store';
    const signer = role === 'buyer' ? n.buyer : n.store;
    const proposerAddress = signer.publicKey();
    const result = await invokeContract({
        method: 'propose_split',
        args: [
            u64(deal.contractDealId!),
            addressScVal(proposerAddress),
            nativeToScVal(bps, { type: 'u32' }),
        ],
        source: signer,
    });
    deal.splitBps = bps;
    deal.splitProposedBy = role;
    deal.tx.splitPropose = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(
        n,
        'split_proposed',
        role,
        assistant.role === 'buyer' ? n.buyerName : n.storeName,
        {
            priceXlm: deal.priceXlm,
            message: `${role === 'buyer' ? 'Buyer' : 'Store'} assistant proposed a split: ${bps / 100}% of the amount to the buyer, remainder plus the guarantee to the store.`,
        },
    );
    save(n);
    return toRealView(n);
}

/** Accepts the latest split proposal; @throws {AssistantError} on participation, state or split failure. */
export async function acceptSplit(
    assistant: { id: string; role: string },
    negotiationId: string,
    body: { buyerShareBps?: unknown },
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    requireParticipant(n, assistant);
    if (!n.deal || n.phase !== 'contested') {
        throw new AssistantError(
            'CONTEST_NOT_OPEN',
            'There is no contest open for this deal.',
            409,
        );
    }
    const bps = body?.buyerShareBps;
    if (typeof bps !== 'number' || !Number.isInteger(bps) || bps < 0 || bps > 10_000) {
        throw new AssistantError(
            'INVALID_SPLIT',
            'buyerShareBps must be a whole number between 0 and 10000.',
            422,
        );
    }
    const deal = n.deal;
    if (deal.splitBps === null || deal.splitProposedBy === null) {
        throw new AssistantError('SPLIT_PROPOSAL_MISSING', 'No split has been proposed yet.', 409);
    }
    const role = assistant.role as 'buyer' | 'store';
    if (deal.splitProposedBy === role) {
        throw new AssistantError(
            'CANNOT_ACCEPT_OWN_SPLIT',
            'The side that proposed the split cannot accept its own proposal.',
            422,
        );
    }
    if (bps !== deal.splitBps) {
        throw new AssistantError(
            'STALE_SPLIT_PROPOSAL',
            'That split proposal is no longer the current one. Accept the latest proposal instead.',
            409,
        );
    }
    const signer = role === 'buyer' ? n.buyer : n.store;
    const accepterAddress = signer.publicKey();
    const result = await invokeContract({
        method: 'accept_split',
        args: [
            u64(deal.contractDealId!),
            addressScVal(accepterAddress),
            nativeToScVal(bps, { type: 'u32' }),
        ],
        source: signer,
    });
    const priceStroops = xlmToStroops(deal.priceXlm);
    const buyerShare = (priceStroops * BigInt(bps)) / 10_000n;
    const storeShare = priceStroops - buyerShare;
    n.phase = 'settled';
    deal.settlementOutcome = 'split';
    deal.splitShares = {
        buyerShareXlm: formatXlm(buyerShare),
        storeShareXlm: formatXlm(storeShare),
        guaranteeXlm: formatXlm(xlmToStroops(deal.guaranteeXlm)),
    };
    deal.tx.splitSettle = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'split_accepted', role, role === 'buyer' ? n.buyerName : n.storeName, {
        priceXlm: deal.priceXlm,
        message: `Split accepted at ${bps / 100}% to the buyer: ${formatXlm(buyerShare)} XLM to the buyer, ${formatXlm(storeShare)} XLM plus the ${deal.guaranteeXlm} XLM guarantee to the store.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Declines an unopened deal; @throws {AssistantError} when it is not awaiting approval. */
export function ownerDecline(negotiationId: string): RealNegotiationView {
    const n = requireNegotiation(negotiationId);
    if (n.phase !== 'awaiting_approval' || !n.deal) {
        throw new AssistantError(
            'INVALID_STATE',
            'This negotiation is not waiting for owner approval.',
            409,
        );
    }
    n.phase = 'declined';
    n.deal.declinedAt = Date.now();
    addConversationEvent(n, 'owner_declined', 'owner', null, {
        priceXlm: n.deal.priceXlm,
        message: 'Owner declined the agreement. Nothing was locked.',
    });
    save(n);
    return toRealView(n);
}

/** Confirms receipt inside the inspection window; @throws {AssistantError} on state, window or contest failure. */
export async function ownerConfirm(negotiationId: string): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (n.phase === 'contested') {
        throw new AssistantError(
            'CONTEST_OPEN',
            'The delivery is contested: confirmation is frozen until the contest is settled.',
            409,
        );
    }
    if (!n.deal || n.phase !== 'receipt_recorded') {
        throw new AssistantError(
            'INVALID_STATE',
            "The store hasn't delivered a signed receipt yet, so there is nothing to confirm.",
            409,
        );
    }
    const deal = n.deal;
    const now = Math.floor(Date.now() / 1000);
    if (deal.receiptAt === null || deal.inspectionEndsAt === null) {
        throw new AssistantError(
            'DEADLINE_PASSED',
            'No timely receipt started an inspection window, so this deal can no longer be confirmed. Claim the refund instead.',
            409,
        );
    }
    if (now > deal.inspectionEndsAt) {
        throw new AssistantError(
            'INSPECTION_WINDOW_ENDED',
            'The inspection window has ended, so the buyer can no longer confirm. The payment is released to the store instead.',
            409,
        );
    }
    const result = await invokeContract({
        method: 'confirm_received',
        args: [u64(deal.contractDealId!)],
        source: n.buyer,
    });
    n.phase = 'released';
    deal.buyerReceived = true;
    deal.tx.release = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'owner_confirmed', 'owner', null, {
        priceXlm: deal.priceXlm,
        message:
            'Owner confirmed "received" inside the inspection window and released the payment; the guarantee returned to the store.',
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Claims the refund after the deadline; @throws {AssistantError} on state, receipt or claim failure. */
export async function ownerRefund(negotiationId: string): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (!n.deal) {
        throw new AssistantError('NO_DEAL', 'There is no open deal yet.', 409);
    }
    if (n.phase === 'contested') {
        throw new AssistantError(
            'CONTEST_OPEN',
            'The delivery is contested: confirm, refund and automatic release are frozen until the contest is settled.',
            409,
        );
    }
    if (n.phase === 'receipt_recorded') {
        throw new AssistantError(
            'REFUND_BLOCKED_BY_RECEIPT',
            'The store recorded a receipt on time, so the buyer refund is no longer available. Silence releases the payment to the store when the inspection window ends.',
            409,
        );
    }
    if (n.phase !== 'locked') {
        throw new AssistantError(
            'INVALID_STATE',
            'This deal is already closed, so there is nothing to refund.',
            409,
        );
    }
    const deal = n.deal;
    const now = Math.floor(Date.now() / 1000);
    if (now <= deal.deadline + 1) {
        await new Promise((resolve) => setTimeout(resolve, (deal.deadline + 2 - now) * 1000));
    }
    let result: Awaited<ReturnType<typeof invokeContract>> | null = null;
    // Retry DeadlineNotPassed (6): ledger time can trail wall-clock time, so retrying is correct.
    for (let attempt = 0; attempt < 8; attempt++) {
        try {
            result = await invokeContract({
                method: 'claim_refund',
                args: [u64(deal.contractDealId!)],
                source: n.buyer,
            });
            break;
        } catch (err) {
            if (
                err instanceof ContractCallError &&
                err.contractCode === CONTRACT_ERROR.DEADLINE_NOT_PASSED &&
                attempt < 7
            ) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                continue;
            }
            throw err;
        }
    }
    if (!result) {
        throw new AssistantError(
            'SUBMIT_FAILED',
            'The refund could not be claimed right now. Please try again.',
            502,
        );
    }
    n.phase = 'refunded';
    deal.tx.refund = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'refund', 'system', null, {
        priceXlm: deal.priceXlm,
        message: `Deadline missed: refunded ${deal.priceXlm} XLM plus the ${deal.guaranteeXlm} XLM guarantee to the buyer.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Claims the inspection silence release; @throws {AssistantError} on state, window or claim failure. */
export async function ownerInspectionRelease(negotiationId: string): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (!n.deal) {
        throw new AssistantError('NO_DEAL', 'There is no open deal yet.', 409);
    }
    const deal = n.deal;
    if (n.phase === 'contested') {
        throw new AssistantError(
            'CONTEST_OPEN',
            'The delivery is contested: automatic inspection release is frozen until the contest is settled.',
            409,
        );
    }
    if (n.phase !== 'receipt_recorded') {
        throw new AssistantError(
            'INVALID_STATE',
            'There is no inspection window waiting to end for this deal.',
            409,
        );
    }
    if (deal.receiptAt === null || deal.inspectionEndsAt === null) {
        throw new AssistantError(
            'INSPECTION_RELEASE_UNAVAILABLE',
            'No timely receipt started an inspection window.',
            409,
        );
    }
    const inspectionEndsAt = deal.inspectionEndsAt;
    const now = Math.floor(Date.now() / 1000);
    if (now <= inspectionEndsAt + 1) {
        await new Promise((resolve) => setTimeout(resolve, (inspectionEndsAt + 2 - now) * 1000));
    }
    let result: Awaited<ReturnType<typeof invokeContract>> | null = null;
    // Retry InspectionWindowOpen (11): ledger time can trail wall-clock time, so retrying is correct.
    for (let attempt = 0; attempt < 8; attempt++) {
        try {
            result = await invokeContract({
                method: 'claim_release_after_inspection',
                args: [u64(deal.contractDealId!)],
                source: n.buyer,
            });
            break;
        } catch (err) {
            if (
                err instanceof ContractCallError &&
                err.contractCode === CONTRACT_ERROR.INSPECTION_WINDOW_OPEN &&
                attempt < 7
            ) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                continue;
            }
            throw err;
        }
    }
    if (!result) {
        throw new AssistantError(
            'SUBMIT_FAILED',
            'The inspection release could not be claimed right now. Please try again.',
            502,
        );
    }
    n.phase = 'released';
    deal.buyerReceived = false;
    deal.tx.inspectionRelease = result.hash;
    deal.modes.push(result.mode);
    addConversationEvent(n, 'inspection_release', 'system', null, {
        priceXlm: deal.priceXlm,
        message: `Inspection window ended with no buyer confirmation: ${deal.priceXlm} XLM plus the ${deal.guaranteeXlm} XLM guarantee were released to the store.`,
    });
    await refreshBalances(n, deal);
    save(n);
    return toRealView(n);
}

/** Lets the buyer assistant claim the refund; @throws {AssistantError} when not the buyer assistant. */
export function buyerAssistantRefund(
    assistant: { id: string; role: string },
    negotiationId: string,
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    if (assistant.role !== 'buyer' || n.buyerAssistantId !== assistant.id) {
        throw new AssistantError(
            'WRONG_ROLE',
            'Only the buyer assistant in this negotiation can claim the refund.',
            403,
        );
    }
    return ownerRefund(negotiationId);
}

/** Lets a deal participant claim the inspection release; @throws {AssistantError} when not a participant. */
export function assistantInspectionRelease(
    assistant: { id: string; role: string },
    negotiationId: string,
): Promise<RealNegotiationView> {
    const n = requireNegotiation(negotiationId);
    const isBuyer = assistant.role === 'buyer' && n.buyerAssistantId === assistant.id;
    const isStore = assistant.role === 'store' && n.storeAssistantId === assistant.id;
    if (!isBuyer && !isStore) {
        throw new AssistantError(
            'NOT_PARTICIPANT',
            'This assistant is not part of this negotiation.',
            403,
        );
    }
    return ownerInspectionRelease(negotiationId);
}

export { type RealAssistantSummary };

/** Scheduled cleanup of stale negotiations. Active deals get a 15-minute grace after the deadline. */
export function pruneNegotiations(nowMs = Date.now()): number {
    const map = store();
    const nowSec = Math.floor(nowMs / 1000);
    const twoHours = 2 * 60 * 60 * 1000;
    let removed = 0;
    for (const [id, n] of map) {
        let stale = false;
        if (n.phase === 'negotiating' && nowMs - n.updatedAt > twoHours) stale = true;
        if (
            (n.phase === 'declined' ||
                n.phase === 'released' ||
                n.phase === 'refunded' ||
                n.phase === 'settled') &&
            nowMs - n.updatedAt > twoHours
        ) {
            stale = true;
        }
        if (n.deal && n.phase === 'awaiting_approval' && nowSec > n.deal.deadline + 15 * 60) {
            stale = true;
        }
        if (n.deal && n.phase === 'locked' && nowSec > n.deal.deadline + 15 * 60) {
            stale = true;
        }
        if (
            n.deal &&
            n.phase === 'receipt_recorded' &&
            n.deal.inspectionEndsAt !== null &&
            nowSec > n.deal.inspectionEndsAt + 15 * 60
        ) {
            stale = true;
        }
        if (stale) {
            map.delete(id);
            removed += 1;
        }
    }
    return removed;
}
