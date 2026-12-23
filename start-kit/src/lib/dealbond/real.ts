/** Shared, client-safe types for real-assistant negotiations. */

export type AssistantRole = 'buyer' | 'store';

export type RealNegotiationStatus =
    | 'negotiating'
    | 'awaiting_approval'
    | 'locked'
    | 'receipt_recorded'
    | 'inspection_ended'
    | 'contested'
    | 'settled'
    | 'released'
    | 'refunded'
    | 'declined'
    | 'expired';

export type RealStoreRules = {
    listPriceXlm: number;
    floorPriceXlm: number;
    deliveryDeadlineSeconds: number;
    guaranteePercent: 20;
    /** Inspection window agreed as a deal term; starts on a timely receipt. */
    inspectionWindowSeconds: number;
};

export type RealProposal = {
    id: string;
    by: AssistantRole;
    assistantName: string;
    priceXlm: number;
    deadlineSeconds: number;
    createdAt: number;
};

export type RealConversationEventKind =
    | 'opened'
    | 'store_joined'
    | 'proposal'
    | 'proposal_refused'
    | 'accepted'
    | 'accept_refused'
    | 'owner_approved'
    | 'owner_declined'
    | 'receipt'
    | 'owner_confirmed'
    | 'inspection_release'
    | 'contested'
    | 'split_proposed'
    | 'split_accepted'
    | 'contest_accepted'
    | 'contest_withdrawn'
    | 'refund';

/**
 * One line of the full negotiation conversation shown on the live page.
 * Every step is recorded in order: opening, store rules, each proposal,
 * each refusal by rule, acceptance, owner approval/decline, signed
 * receipt, owner confirmation and refund.
 */
export type RealConversationEvent = {
    id: string;
    kind: RealConversationEventKind;
    by: AssistantRole | 'owner' | 'system';
    assistantName: string | null;
    priceXlm: number | null;
    deadlineSeconds: number | null;
    code: string | null;
    message: string | null;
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
    links: {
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
    txMode: 'sponsored' | 'direct' | 'mixed' | null;
    balances: {
        buyerXlm: string;
        storeXlm: string;
        lockedXlm: string;
    } | null;
    declinedAt: number | null;
    refundAvailable: boolean;
    inspectionReleaseAvailable: boolean;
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
    conversation: RealConversationEvent[];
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
