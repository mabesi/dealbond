import { describe, expect, it } from 'vitest';

import { STORE_RULES, guaranteeXlm } from '#lib/dealbond/rules.js';
import { canonicalDeal, deadlineFor, negotiate } from '#lib/server/dealbond/negotiation.js';

describe('store rules and guarantee', () => {
    it('computes the 20% guarantee', () => {
        expect(STORE_RULES.guaranteePercent).toBe(20);
        expect(guaranteeXlm(10)).toBe(2);
        expect(guaranteeXlm(100)).toBe(20);
        expect(guaranteeXlm(9)).toBe(1.8);
    });
});

describe('assistant negotiation and spending cap', () => {
    it('agrees at 10 XLM when the cap allows it', () => {
        const outcome = negotiate(10, 'delivered');
        expect(outcome.agreed).toBe(true);
        expect(outcome.needsCapApproval).toBe(false);
        expect(outcome.priceXlm).toBe(10);
        expect(outcome.guaranteeXlm).toBe(2);
        expect(outcome.messages.at(-1)?.from).toBe('buyer');
        expect(outcome.messages.at(-1)?.text).toContain('Deal agreed');
    });

    it('stops and asks the owner when the price is above the cap', () => {
        const outcome = negotiate(9, 'delivered');
        expect(outcome.agreed).toBe(false);
        expect(outcome.needsCapApproval).toBe(true);
        expect(outcome.messages.at(-1)?.text).toMatch(/above my owner's 9 XLM cap/);
        expect(outcome.messages.at(-1)?.text).toContain('never executes on its own');
    });

    it('does not even open below the store floor', () => {
        const outcome = negotiate(5, 'delivered');
        expect(outcome.agreed).toBe(false);
        expect(outcome.needsCapApproval).toBe(true);
        // First offer is never above the owner's cap.
        const buyerOffer = outcome.messages.find((m) => m.from === 'buyer');
        expect(buyerOffer?.text).not.toContain('Would you take 8');
    });

    it('uses a short demo deadline for the missed-deadline scene', () => {
        expect(deadlineFor('missed').seconds).toBe(STORE_RULES.missedDeadlineSeconds);
        expect(deadlineFor('missed').seconds).toBeLessThan(60);
        expect(deadlineFor('delivered').seconds).toBe(STORE_RULES.deliveryDeadlineSeconds);
        expect(negotiate(10, 'missed').deadlineSeconds).toBe(
            STORE_RULES.missedDeadlineSeconds,
        );
    });
});

describe('canonical deal hash input', () => {
    const base = {
        item: STORE_RULES.item,
        priceStroops: '100000000',
        guaranteeStroops: '20000000',
        buyer: 'GBUYER',
        store: 'GSTORE',
        deadline: 1_800_000_000,
        inspectionWindowSeconds: 120,
        token: 'CTOKEN',
    };

    it('is deterministic and changes when any term changes', () => {
        expect(canonicalDeal(base)).toBe(canonicalDeal({ ...base }));
        expect(canonicalDeal(base)).not.toBe(canonicalDeal({ ...base, deadline: base.deadline + 1 }));
        expect(canonicalDeal(base)).not.toBe(
            canonicalDeal({ ...base, priceStroops: '110000000' }),
        );
        expect(canonicalDeal(base)).not.toBe(canonicalDeal({ ...base, store: 'GOTHER' }));
        expect(canonicalDeal(base)).not.toBe(
            canonicalDeal({ ...base, inspectionWindowSeconds: 121 }),
        );
    });

    it('contains only agreement terms, no personal data fields', () => {
        const text = canonicalDeal(base);
        expect(text).toContain('Tactile mechanical keyboard');
        expect(text).toContain('testnet');
        expect(text.toLowerCase()).not.toMatch(/email|name|address|phone/);
    });
});
