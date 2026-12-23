/** Shared, client-safe DealBond rules and types. */

export const STORE_RULES = {
    item: 'Tactile mechanical keyboard',
    currency: 'XLM',
    listPriceXlm: 12,
    floorPriceXlm: 9,
    openingOfferXlm: 8,
    agreedPriceXlm: 10,
    guaranteePercent: 20,
    deliveryDeadlineSeconds: 30 * 60,
    missedDeadlineSeconds: 20,
    inspectionWindowSeconds: 2 * 60,
    silenceInspectionWindowSeconds: 20,
    maxInspectionWindowSeconds: 7 * 24 * 60 * 60,
    contestDemoReason: 'The keyboard arrived with a cracked case.',
    contestDemoBuyerShareBps: 7_000,
} as const;

export type Scenario = 'delivered' | 'missed' | 'silence' | 'contest';

export function guaranteeXlm(priceXlm: number): number {
    return Math.round((priceXlm * STORE_RULES.guaranteePercent) / 100 * 100) / 100;
}

/** Backstop used by the UI when the server rejects an invalid cap. */
export const DEFAULT_SPEND_CAP_XLM = 10;

export type ChatMessage = { from: 'buyer' | 'store'; text: string };

export type BalanceView = {
    buyerXlm: string;
    storeXlm: string;
    lockedXlm: string;
};

export type DealView = {
    id: number;
    item: string;
    priceXlm: string;
    guaranteeXlm: string;
    deadline: number;
    deadlineIso: string;
    dealHash: string;
    status: 'open' | 'released' | 'refunded' | 'settled';
    scenario: Scenario;
    buyerAddress: string;
    storeAddress: string;
    contractId: string;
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
    txMode: 'sponsored' | 'direct' | 'mixed';
    balances: BalanceView;
};

export type ApprovalView = {
    amountXlm: string;
    guaranteeXlm: string;
    destinationLabel: string;
    destinationAddress: string;
    deadlineLabel: string;
    deadlineIsoHint: string;
    inspectionWindowSeconds: number;
    inspectionWindowLabel: string;
    plainLines: string[];
    totalFromOwnerXlm: string;
};

export type NegotiationResponse = {
    ok: true;
    outcome: {
        capXlm: number;
        scenario: Scenario;
        messages: ChatMessage[];
        agreed: boolean;
        needsCapApproval: boolean;
        priceXlm: number;
        guaranteeXlm: number;
        deadlineSeconds: number;
        deadlineLabel: string;
        inspectionWindowSeconds: number;
        inspectionWindowLabel: string;
    };
};
