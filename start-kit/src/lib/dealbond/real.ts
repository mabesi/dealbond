/** Shared, client-safe types for real-assistant negotiations. */

export type AssistantRole = 'buyer' | 'store';

export type RealNegotiationStatus =
    | 'negotiating'
    | 'awaiting_approval'
    | 'locked'
    | 'receipt_recorded'
    | 'released'
    | 'refunded'
    | 'declined'
    | 'expired';

export type RealStoreRules = {
    listPriceXlm: number;
    floorPriceXlm: number;
    deliveryDeadlineSeconds: number;
    guaranteePercent: 20;
};

export type RealProposal = {
    id: string;
    by: AssistantRole;
    assistantName: string;
    priceXlm: number;
    deadlineSeconds: number;
    createdAt: number;
};

export type RealDealView = {
    priceXlm: number;
    guaranteeXlm: number;
    deadlineSeconds: number;
    deadline: number;
    deadlineIso: string;
    dealHash: string;
    buyerAddress: string;
    storeAddress: string;
    receiptHash: string | null;
    receiptSignature: string | null;
    receiptText: string | null;
    tx: {
        open?: string;
        receipt?: string;
        release?: string;
        refund?: string;
    };
    links: {
        open?: string;
        receipt?: string;
        release?: string;
        refund?: string;
    };
    txMode: 'sponsored' | 'direct' | 'mixed' | null;
    balances: {
        buyerXlm: string;
        storeXlm: string;
        lockedXlm: string;
    } | null;
    declinedAt: number | null;
    refundAvailable: boolean;
};

export type RealNegotiationView = {
    id: string;
    status: RealNegotiationStatus;
    item: string;
    spendingCapXlm: number;
    buyerName: string;
    storeName: string | null;
    rules: RealStoreRules | null;
    proposals: RealProposal[];
    acceptedProposalId: string | null;
    createdAt: number;
    updatedAt: number;
    deal: RealDealView | null;
    contractId: string;
};

export type RealAssistantSummary = {
    id: string;
    name: string;
    role: AssistantRole;
    active: boolean;
    createdAt: number;
    lastUsedAt: number | null;
};
