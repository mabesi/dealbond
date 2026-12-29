/**
 * Simulated demo session store and deal orchestrator: holds disposable
 * wallets and session state in server memory, and runs demo actions against
 * the DealBond contract. Called by the demo API routes and maintenance.
 */
import { createHash, randomUUID } from 'node:crypto';
import { Address, Keypair, nativeToScVal, xdr } from '@stellar/stellar-sdk';

import {
    STORE_RULES,
    type BalanceView,
    type DealView,
    type NegotiationResponse,
    type Scenario,
} from '#lib/dealbond/rules.js';
import { formatXlm, getContractId, NATIVE_TOKEN_CONTRACT, xlmToStroops } from './config.js';
import {
    canonicalDeal,
    deadlineFor,
    inspectionWindowFor,
    negotiate,
    type NegotiationOutcome,
} from './negotiation.js';
import {
    CONTRACT_ERROR,
    ContractCallError,
    fundDisposableAccount,
    invokeContract,
    readTokenBalance,
    type SubmissionMode,
} from './stellar.js';

export type SessionDeal = {
    id: number;
    item: string;
    scenario: Scenario;
    priceXlm: number;
    guaranteeXlm: number;
    deadline: number;
    dealHash: string;
    status: 'open' | 'released' | 'refunded' | 'settled';
    inspectionWindowSeconds: number;
    receiptAt: number | null;
    inspectionEndsAt: number | null;
    buyerReceived: boolean;
    receiptHash: string | null;
    receiptSignature: string | null;
    receiptText: string | null;
    receiptSubmitted: boolean;
    contestReason: string | null;
    contestReasonHash: string | null;
    contestedAt: number | null;
    splitBps: number | null;
    splitProposedBy: 'buyer' | 'store' | null;
    settlement: {
        outcome: 'split' | 'contest_accepted' | 'withdrawn';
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
};

export type DemoSession = {
    id: string;
    createdAt: number;
    buyer: Keypair;
    store: Keypair;
    funded: boolean;
    negotiation: {
        capXlm: number;
        scenario: Scenario;
        outcome: NegotiationOutcome;
    } | null;
    deal: SessionDeal | null;
};

const globalStore = globalThis as unknown as {
    __dealbondSessions?: Map<string, DemoSession>;
};

function sessionMap(): Map<string, DemoSession> {
    if (!globalStore.__dealbondSessions) {
        globalStore.__dealbondSessions = new Map();
    }
    return globalStore.__dealbondSessions;
}

/** Returns the demo session for an id, or undefined when missing. */
export function getSession(id: string | undefined): DemoSession | undefined {
    if (!id) return undefined;
    return sessionMap().get(id);
}

function saveSession(session: DemoSession): void {
    const map = sessionMap();
    map.set(session.id, session);
    if (map.size > 40) {
        const oldest = map.keys().next().value;
        if (oldest) map.delete(oldest);
    }
}

/** @throws {ContractCallError} INVALID_CAP when the spending cap is not a valid positive amount. */
export function validateCap(capXlm: unknown): number {
    if (typeof capXlm !== 'number' || !Number.isFinite(capXlm)) {
        throw new ContractCallError('INVALID_CAP');
    }
    if (capXlm <= 0 || capXlm > 10_000) {
        throw new ContractCallError('INVALID_CAP');
    }
    return Math.round(capXlm * 100) / 100;
}

/** @throws {ContractCallError} INVALID_SCENARIO when the scenario is not one of the demo scenes. */
export function validateScenario(scenario: unknown): Scenario {
    if (
        scenario !== 'delivered' &&
        scenario !== 'missed' &&
        scenario !== 'silence' &&
        scenario !== 'contest'
    ) {
        throw new ContractCallError('INVALID_SCENARIO');
    }
    return scenario;
}

function inspectionWindowPhrase(seconds: number): string {
    if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} minutes`;
    return `${seconds} seconds`;
}

export type StartNegotiationResult = {
    sessionId: string;
    response: NegotiationResponse & {
        addresses: { buyer: string; store: string };
        approval: {
            amountXlm: string;
            guaranteeXlm: string;
            destinationLabel: string;
            destinationAddress: string;
            deadlineLabel: string;
            inspectionWindowSeconds: number;
            inspectionWindowLabel: string;
            plainLines: string[];
        } | null;
    };
};

/** Creates a demo session with disposable wallets; @throws {ContractCallError} on invalid input. */
export function startNegotiation(capRaw: unknown, scenarioRaw: unknown): StartNegotiationResult {
    const capXlm = validateCap(capRaw);
    const scenario = validateScenario(scenarioRaw);
    const outcome = negotiate(capXlm, scenario);

    const session: DemoSession = {
        id: randomUUID(),
        createdAt: Date.now(),
        buyer: Keypair.random(),
        store: Keypair.random(),
        funded: false,
        negotiation: { capXlm, scenario, outcome },
        deal: null,
    };
    saveSession(session);

    const price = formatXlm(xlmToStroops(outcome.priceXlm));
    const guarantee = formatXlm(xlmToStroops(outcome.guaranteeXlm));
    const buyerAddress = session.buyer.publicKey();
    const storeAddress = session.store.publicKey();

    const approval = outcome.agreed
        ? {
              amountXlm: price,
              guaranteeXlm: guarantee,
              destinationLabel: "the store assistant's wallet",
              destinationAddress: storeAddress,
              deadlineLabel: outcome.deadlineLabel,
              inspectionWindowSeconds: outcome.inspectionWindowSeconds,
              inspectionWindowLabel: outcome.inspectionWindowLabel,
              plainLines: [
                  `You are approving a payment of ${price} XLM for the ${STORE_RULES.item}.`,
                  `The money goes to the store assistant's wallet (${storeAddress.slice(0, 6)}…${storeAddress.slice(-4)}).`,
                  `The store assistant locks ${guarantee} XLM (${STORE_RULES.guaranteePercent}%) as a guarantee in the same escrow.`,
                  `Delivery deadline: ${outcome.deadlineLabel}.`,
                  `Inspection window: ${outcome.inspectionWindowLabel}. If the store records delivery on time, you have ${inspectionWindowPhrase(outcome.inspectionWindowSeconds)} to confirm or contest the delivery; silence after that releases the payment and the guarantee to the store.`,
                  `When delivery is confirmed with the store's signed receipt and your "received" confirmation inside the window, the store receives ${price} XLM and gets its ${guarantee} XLM guarantee back.`,
                  `If the store does not record a receipt by the delivery deadline, you get ${price} XLM plus the store's ${guarantee} XLM guarantee back.`,
              ],
          }
        : null;

    return {
        sessionId: session.id,
        response: {
            ok: true,
            outcome: {
                capXlm: outcome.capXlm,
                scenario: outcome.scenario,
                messages: outcome.messages,
                agreed: outcome.agreed,
                needsCapApproval: outcome.needsCapApproval,
                priceXlm: outcome.priceXlm,
                guaranteeXlm: outcome.guaranteeXlm,
                deadlineSeconds: outcome.deadlineSeconds,
                deadlineLabel: outcome.deadlineLabel,
                inspectionWindowSeconds: outcome.inspectionWindowSeconds,
                inspectionWindowLabel: outcome.inspectionWindowLabel,
            },
            addresses: { buyer: buyerAddress, store: storeAddress },
            approval,
        },
    };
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

/** Locks both sides after explicit owner approval; @throws {ContractCallError} when preconditions fail. */
export async function approveDeal(
    session: DemoSession,
    approval: { approved?: unknown; scenario?: unknown; capXlm?: unknown } = {},
): Promise<DealView> {
    const negotiation = session.negotiation;
    if (!negotiation) throw new ContractCallError('NO_NEGOTIATION');
    if (session.deal) throw new ContractCallError('ALREADY_OPENED');

    // Nothing locks without an explicit owner approval of the exact terms
    // shown on screen (scenario and spending cap included).
    if (approval.approved !== true) throw new ContractCallError('OWNER_APPROVAL_REQUIRED');
    if (approval.scenario !== negotiation.scenario || approval.capXlm !== negotiation.capXlm) {
        throw new ContractCallError('APPROVAL_MISMATCH');
    }

    // Re-derive the agreement from the owner's cap and store rules; never
    // trust a price coming from the browser.
    const outcome = negotiate(negotiation.capXlm, negotiation.scenario);
    if (!outcome.agreed) throw new ContractCallError('CAP_BLOCKED');

    if (!session.funded) {
        try {
            await Promise.all([
                fundDisposableAccount(session.buyer.publicKey()),
                fundDisposableAccount(session.store.publicKey()),
            ]);
        } catch (err) {
            console.error('[dealbond] funding demo wallets failed:', err);
            throw new ContractCallError('FRIENDBOT_BUSY');
        }
        session.funded = true;
    }

    const deadlineInfo = deadlineFor(negotiation.scenario);
    const deadline = Math.floor(Date.now() / 1000) + deadlineInfo.seconds;
    const inspectionWindowSeconds = inspectionWindowFor(negotiation.scenario).seconds;
    const priceStroops = xlmToStroops(outcome.priceXlm);
    const guaranteeStroops = xlmToStroops(outcome.guaranteeXlm);
    const buyerAddress = session.buyer.publicKey();
    const storeAddress = session.store.publicKey();

    const canonical = canonicalDeal({
        item: STORE_RULES.item,
        priceStroops: priceStroops.toString(),
        guaranteeStroops: guaranteeStroops.toString(),
        buyer: buyerAddress,
        store: storeAddress,
        deadline,
        inspectionWindowSeconds,
        token: NATIVE_TOKEN_CONTRACT,
    });
    const dealHash = sha256Hex(canonical);

    const result = await invokeContract({
        method: 'open_deal',
        args: [
            addressScVal(buyerAddress),
            addressScVal(storeAddress),
            addressScVal(NATIVE_TOKEN_CONTRACT),
            i128(priceStroops),
            u64(deadline),
            u64(inspectionWindowSeconds),
            scBytes(dealHash),
        ],
        source: session.buyer,
        signers: [session.store],
    });

    const dealId = Number(result.retval);
    if (!Number.isInteger(dealId) || dealId <= 0) {
        throw new ContractCallError('Could not read the opened deal id');
    }

    session.deal = {
        id: dealId,
        item: STORE_RULES.item,
        scenario: negotiation.scenario,
        priceXlm: outcome.priceXlm,
        guaranteeXlm: outcome.guaranteeXlm,
        deadline,
        dealHash,
        status: 'open',
        inspectionWindowSeconds,
        receiptAt: null,
        inspectionEndsAt: null,
        buyerReceived: false,
        receiptHash: null,
        receiptSignature: null,
        receiptText: null,
        receiptSubmitted: false,
        contestReason: null,
        contestReasonHash: null,
        contestedAt: null,
        splitBps: null,
        splitProposedBy: null,
        settlement: null,
        tx: { open: result.hash },
        modes: [result.mode],
    };

    return buildDealView(session);
}

/** Records the store's signed receipt; @throws {ContractCallError} when the deal cannot deliver. */
export async function deliverReceipt(session: DemoSession): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (deal.scenario === 'missed') throw new ContractCallError('DELIVERY_NOT_SIMULATED');
    if (deal.receiptSubmitted) throw new ContractCallError('RECEIPT_ALREADY_SUBMITTED');

    const receipt = {
        receipt: 'DealBond delivery receipt',
        version: 1,
        dealId: deal.id,
        dealHash: deal.dealHash,
        item: deal.item,
        priceStroops: xlmToStroops(deal.priceXlm).toString(),
        guaranteeStroops: xlmToStroops(deal.guaranteeXlm).toString(),
        buyer: session.buyer.publicKey(),
        store: session.store.publicKey(),
        deliveredAt: Math.floor(Date.now() / 1000),
    };
    const receiptText = JSON.stringify(receipt);
    const receiptHash = sha256Hex(receiptText);
    const signature = Buffer.from(session.store.sign(Buffer.from(receiptText, 'utf8'))).toString(
        'hex',
    );

    const result = await invokeContract({
        method: 'submit_receipt',
        args: [u64(deal.id), scBytes(receiptHash)],
        source: session.store,
    });

    deal.receiptHash = receiptHash;
    deal.receiptSignature = signature;
    deal.receiptText = receiptText;
    deal.receiptSubmitted = true;
    const receiptAt = Math.floor(Date.now() / 1000);
    if (receiptAt <= deal.deadline) {
        deal.receiptAt = receiptAt;
        deal.inspectionEndsAt = receiptAt + deal.inspectionWindowSeconds;
    }
    deal.tx.receipt = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Confirms buyer receipt and releases the locks; @throws {ContractCallError} when not open. */
export async function confirmReceived(session: DemoSession): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (!deal.receiptSubmitted) throw new ContractCallError('RECEIPT_MISSING');

    const result = await invokeContract({
        method: 'confirm_received',
        args: [u64(deal.id)],
        source: session.buyer,
    });

    deal.status = 'released';
    deal.buyerReceived = true;
    deal.tx.release = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Opens a delivery contest with a reason hash; @throws {ContractCallError} when not allowed. */
export async function contestDelivery(session: DemoSession, reasonRaw: unknown): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (!deal.receiptSubmitted || deal.inspectionEndsAt === null) {
        throw new ContractCallError('INSPECTION_NOT_STARTED');
    }
    if (typeof reasonRaw !== 'string') throw new ContractCallError('INVALID_REASON');
    const reason = reasonRaw.trim();
    if (reason.length < 1 || reason.length > 300) throw new ContractCallError('INVALID_REASON');

    const reasonHash = sha256Hex(reason);
    const result = await invokeContract({
        method: 'contest_delivery',
        args: [u64(deal.id), scBytes(reasonHash)],
        source: session.buyer,
    });
    deal.contestReason = reason;
    deal.contestReasonHash = reasonHash;
    deal.contestedAt = Math.floor(Date.now() / 1000);
    deal.tx.contest = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Proposes a mutual split while contested; @throws {ContractCallError} on invalid state or split. */
export async function proposeSplit(
    session: DemoSession,
    buyerShareBpsRaw: unknown,
): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (deal.contestedAt === null) throw new ContractCallError('CONTEST_NOT_OPEN');
    if (
        typeof buyerShareBpsRaw !== 'number' ||
        !Number.isInteger(buyerShareBpsRaw) ||
        buyerShareBpsRaw < 0 ||
        buyerShareBpsRaw > 10_000
    ) {
        throw new ContractCallError('INVALID_SPLIT');
    }
    const result = await invokeContract({
        method: 'propose_split',
        args: [
            u64(deal.id),
            addressScVal(session.buyer.publicKey()),
            nativeToScVal(buyerShareBpsRaw, { type: 'u32' }),
        ],
        source: session.buyer,
    });
    deal.splitBps = buyerShareBpsRaw;
    deal.splitProposedBy = 'buyer';
    deal.tx.splitPropose = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Accepts the current split proposal; @throws {ContractCallError} on invalid state or split. */
export async function acceptSplit(
    session: DemoSession,
    buyerShareBpsRaw: unknown,
): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (deal.contestedAt === null) throw new ContractCallError('CONTEST_NOT_OPEN');
    if (
        typeof buyerShareBpsRaw !== 'number' ||
        !Number.isInteger(buyerShareBpsRaw) ||
        buyerShareBpsRaw < 0 ||
        buyerShareBpsRaw > 10_000
    ) {
        throw new ContractCallError('INVALID_SPLIT');
    }
    if (deal.splitBps === null) throw new ContractCallError('SPLIT_PROPOSAL_MISSING');
    if (deal.splitProposedBy === 'store') throw new ContractCallError('CANNOT_ACCEPT_OWN_SPLIT');
    if (deal.splitBps !== buyerShareBpsRaw) throw new ContractCallError('STALE_SPLIT_PROPOSAL');

    const result = await invokeContract({
        method: 'accept_split',
        args: [
            u64(deal.id),
            addressScVal(session.store.publicKey()),
            nativeToScVal(buyerShareBpsRaw, { type: 'u32' }),
        ],
        source: session.store,
    });

    const priceStroops = xlmToStroops(deal.priceXlm);
    const buyerShare = (priceStroops * BigInt(buyerShareBpsRaw)) / 10_000n;
    const storeShare = priceStroops - buyerShare;
    deal.status = 'settled';
    deal.settlement = {
        outcome: 'split',
        buyerShareXlm: formatXlm(buyerShare),
        storeShareXlm: formatXlm(storeShare),
        guaranteeXlm: formatXlm(xlmToStroops(deal.guaranteeXlm)),
    };
    deal.tx.splitSettle = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Claims the silence release after inspection; @throws {ContractCallError} when unavailable. */
export async function claimInspectionRelease(session: DemoSession): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');
    if (!deal.receiptSubmitted || deal.inspectionEndsAt === null) {
        throw new ContractCallError('INSPECTION_NOT_STARTED');
    }
    const inspectionEndsAt = deal.inspectionEndsAt;

    // Wait for the inspection window to end; ledger time can trail wall-clock
    // time by a few seconds, so retry while the contract still says the
    // window is open.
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
                args: [u64(deal.id)],
                source: session.buyer,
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
    if (!result) throw new ContractCallError('SUBMIT_FAILED');

    deal.status = 'released';
    deal.buyerReceived = false;
    deal.tx.inspectionRelease = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

/** Claims the missed-deadline refund with guarantee; @throws {ContractCallError} when unavailable. */
export async function claimRefund(session: DemoSession): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    if (deal.status !== 'open') throw new ContractCallError('DEAL_NOT_OPEN');

    // Ledger time advances with the network clock and can trail wall-clock
    // time by a few seconds. Wait out the deadline, then retry briefly if the
    // contract still says the deadline has not passed.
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
                args: [u64(deal.id)],
                source: session.buyer,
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
    if (!result) throw new ContractCallError('SUBMIT_FAILED');

    deal.status = 'refunded';
    deal.tx.refund = result.hash;
    deal.modes.push(result.mode);
    return buildDealView(session);
}

async function readBalances(session: DemoSession): Promise<BalanceView> {
    const deal = session.deal;
    const [buyer, store] = await Promise.all([
        readTokenBalance(session.buyer.publicKey()),
        readTokenBalance(session.store.publicKey()),
    ]);
    const locked =
        deal && deal.status === 'open'
            ? xlmToStroops(deal.priceXlm) + xlmToStroops(deal.guaranteeXlm)
            : 0n;
    return {
        buyerXlm: formatXlm(buyer),
        storeXlm: formatXlm(store),
        lockedXlm: formatXlm(locked),
    };
}

/** Builds the client deal view; @throws {ContractCallError} when the session has no deal. */
export async function buildDealView(session: DemoSession): Promise<DealView> {
    const deal = session.deal;
    if (!deal) throw new ContractCallError('NO_DEAL');
    const contractId = getContractId();
    const balances = await readBalances(session);
    const firstMode = deal.modes[0] ?? 'direct';
    const txMode = deal.modes.every((m) => m === firstMode) ? firstMode : 'mixed';

    return {
        id: deal.id,
        item: deal.item,
        priceXlm: formatXlm(xlmToStroops(deal.priceXlm)),
        guaranteeXlm: formatXlm(xlmToStroops(deal.guaranteeXlm)),
        deadline: deal.deadline,
        deadlineIso: new Date(deal.deadline * 1000).toISOString(),
        dealHash: deal.dealHash,
        status: deal.status,
        scenario: deal.scenario,
        buyerAddress: session.buyer.publicKey(),
        storeAddress: session.store.publicKey(),
        contractId,
        inspectionWindowSeconds: deal.inspectionWindowSeconds,
        receiptAt: deal.receiptAt,
        inspectionEndsAt: deal.inspectionEndsAt,
        buyerReceived: deal.buyerReceived,
        receiptHash: deal.receiptHash,
        receiptSignature: deal.receiptSignature,
        receiptText: deal.receiptText,
        contestReason: deal.contestReason,
        contestReasonHash: deal.contestReasonHash,
        contestedAt: deal.contestedAt,
        splitBps: deal.splitBps,
        splitProposedBy: deal.splitProposedBy,
        settlement: deal.settlement,
        tx: deal.tx,
        txMode,
        balances,
    };
}

/** Scheduled cleanup of old simulation sessions (kept for two hours). */
export function pruneSessions(now = Date.now()): number {
    const map = sessionMap();
    let removed = 0;
    for (const [id, session] of map) {
        if (now - session.createdAt > 2 * 60 * 60 * 1000) {
            map.delete(id);
            removed += 1;
        }
    }
    return removed;
}
