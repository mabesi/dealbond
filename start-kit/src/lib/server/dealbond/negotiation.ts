import { STORE_RULES, guaranteeXlm, type Scenario } from '#lib/dealbond/rules.js';

export type ChatMessage = { from: 'buyer' | 'store'; text: string };

export type NegotiationOutcome = {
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

/** Formats a XLM number without trailing zeros (10.00 -> 10, 9.50 -> 9.5). */
export function xlm(value: number): string {
    return value.toFixed(2).replace(/\.?0+$/, '');
}

function formatDuration(seconds: number): string {
    if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} minutes`;
    return `${seconds} seconds`;
}

export function deadlineFor(scenario: Scenario): { seconds: number; label: string } {
    if (scenario === 'missed') {
        return {
            seconds: STORE_RULES.missedDeadlineSeconds,
            label: `${STORE_RULES.missedDeadlineSeconds} seconds after you approve (short demo deadline)`,
        };
    }
    return {
        seconds: STORE_RULES.deliveryDeadlineSeconds,
        label: `${Math.round(STORE_RULES.deliveryDeadlineSeconds / 60)} minutes after you approve`,
    };
}

export function inspectionWindowFor(scenario: Scenario): { seconds: number; label: string } {
    if (scenario === 'silence') {
        return {
            seconds: STORE_RULES.silenceInspectionWindowSeconds,
            label: `${STORE_RULES.silenceInspectionWindowSeconds} seconds after a timely receipt (short demo window)`,
        };
    }
    return {
        seconds: STORE_RULES.inspectionWindowSeconds,
        label: `${formatDuration(STORE_RULES.inspectionWindowSeconds)} after a timely receipt`,
    };
}

/**
 * Deterministic simulation of the buyer and store assistants negotiating one
 * purchase. The store's rules are plain data; the buyer assistant never offers
 * or accepts above the owner's spending cap.
 */
export function negotiate(capXlm: number, scenario: Scenario): NegotiationOutcome {
    const priceXlm = STORE_RULES.agreedPriceXlm;
    const guarantee = guaranteeXlm(priceXlm);
    const deadline = deadlineFor(scenario);
    const inspection = inspectionWindowFor(scenario);
    const messages: ChatMessage[] = [];

    // 1. Store declares its rules as data.
    messages.push({
        from: 'store',
        text: `Store assistant: "We sell the ${STORE_RULES.item}. List price is ${xlm(STORE_RULES.listPriceXlm)} XLM; my lowest price is ${xlm(STORE_RULES.floorPriceXlm)} XLM. Every deal carries a ${STORE_RULES.guaranteePercent}% store guarantee."`,
    });

    // 2. Buyer opens below list, never above the owner's cap.
    if (capXlm < STORE_RULES.floorPriceXlm) {
        messages.push({
            from: 'buyer',
            text: `Buyer assistant: "My owner's spending cap for this purchase is ${xlm(capXlm)} XLM, below the store's lowest price of ${xlm(STORE_RULES.floorPriceXlm)} XLM. I will not offer above the cap — stopping to ask my owner."`,
        });
        return {
            capXlm,
            scenario,
            messages,
            agreed: false,
            needsCapApproval: true,
            priceXlm,
            guaranteeXlm: guarantee,
            deadlineSeconds: deadline.seconds,
            deadlineLabel: deadline.label,
            inspectionWindowSeconds: inspection.seconds,
            inspectionWindowLabel: inspection.label,
        };
    }

    const openingOffer = Math.min(STORE_RULES.openingOfferXlm, capXlm);
    messages.push({
        from: 'buyer',
        text: `Buyer assistant: "I'm authorized up to ${xlm(capXlm)} XLM for this purchase. Would you take ${xlm(openingOffer)} XLM for the ${STORE_RULES.item}?"`,
    });

    // 3. Store counters inside its declared floor.
    messages.push({
        from: 'store',
        text: `Store assistant: "${xlm(openingOffer)} XLM is below my lowest price of ${xlm(STORE_RULES.floorPriceXlm)} XLM. I can do ${xlm(priceXlm)} XLM, delivered within the agreed deadline, with the ${STORE_RULES.guaranteePercent}% guarantee locked at opening."`,
    });

    // 4. Buyer either accepts inside the cap or stops and asks the owner.
    if (priceXlm > capXlm) {
        messages.push({
            from: 'buyer',
            text: `Buyer assistant: "The store's best price is ${xlm(priceXlm)} XLM, above my owner's ${xlm(capXlm)} XLM cap. A price above the cap never executes on its own — I'm stopping here and asking my owner."`,
        });
        return {
            capXlm,
            scenario,
            messages,
            agreed: false,
            needsCapApproval: true,
            priceXlm,
            guaranteeXlm: guarantee,
            deadlineSeconds: deadline.seconds,
            deadlineLabel: deadline.label,
            inspectionWindowSeconds: inspection.seconds,
            inspectionWindowLabel: inspection.label,
        };
    }

    messages.push({
        from: 'buyer',
        text: `Buyer assistant: "${xlm(priceXlm)} XLM is within my owner's ${xlm(capXlm)} XLM cap. Deal agreed: ${STORE_RULES.item} for ${xlm(priceXlm)} XLM, with a ${xlm(guarantee)} XLM (${STORE_RULES.guaranteePercent}%) store guarantee and a ${formatDuration(inspection.seconds)} inspection window after a timely receipt. I'll prepare the readable summary for my owner to approve."`,
    });

    return {
        capXlm,
        scenario,
        messages,
        agreed: true,
        needsCapApproval: false,
        priceXlm,
        guaranteeXlm: guarantee,
        deadlineSeconds: deadline.seconds,
        deadlineLabel: deadline.label,
        inspectionWindowSeconds: inspection.seconds,
        inspectionWindowLabel: inspection.label,
    };
}

/** Canonical readable agreement used to compute the deal hash. */
export type DealTerms = {
    item: string;
    priceStroops: string;
    guaranteeStroops: string;
    buyer: string;
    store: string;
    deadline: number;
    inspectionWindowSeconds: number;
    token: string;
};

export function canonicalDeal(terms: DealTerms): string {
    return JSON.stringify({
        agreement: 'DealBond',
        version: 2,
        network: 'testnet',
        item: terms.item,
        priceStroops: terms.priceStroops,
        guaranteeStroops: terms.guaranteeStroops,
        buyer: terms.buyer,
        store: terms.store,
        deadline: terms.deadline,
        inspectionWindowSeconds: terms.inspectionWindowSeconds,
        token: terms.token,
    });
}
