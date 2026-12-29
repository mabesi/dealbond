import { describe, expect, it } from 'vitest';

import type { AssistantRole } from '#lib/dealbond/real.js';
import {
    acceptProposal,
    createNegotiation,
    getRealNegotiationView,
    joinNegotiation,
    postProposal,
} from '#lib/server/dealbond/real-negotiations.js';

describe('full negotiation conversation', () => {
    it('records opening, rules, refusals, proposals and acceptance in order', () => {
        const buyer: { id: string; name: string; role: AssistantRole } = {
            id: 'buyer-conversation-test',
            name: 'Mia',
            role: 'buyer',
        };
        const store: { id: string; name: string; role: AssistantRole } = {
            id: 'store-conversation-test',
            name: 'Jimmy',
            role: 'store',
        };

        const opened = createNegotiation(buyer, {
            item: 'Tactile mechanical keyboard',
            spendingCapXlm: 10,
        });
        joinNegotiation(store, opened.id, {
            rules: {
                listPriceXlm: 12,
                floorPriceXlm: 9,
                deliveryDeadlineSeconds: 120,
                guaranteePercent: 20,
            },
        });

        expect(() =>
            postProposal(buyer, opened.id, { priceXlm: 8, deadlineSeconds: 120 }),
        ).toThrowError(expect.objectContaining({ code: 'BELOW_STORE_MINIMUM' }));
        expect(() =>
            postProposal(store, opened.id, { priceXlm: 11, deadlineSeconds: 120 }),
        ).toThrowError(expect.objectContaining({ code: 'ABOVE_SPENDING_CAP' }));

        const proposed = postProposal(store, opened.id, {
            priceXlm: 10,
            deadlineSeconds: 120,
        });
        const proposalId = proposed.proposals[0].id;
        expect(() => acceptProposal(store, opened.id, { proposalId })).toThrowError(
            expect.objectContaining({ code: 'CANNOT_ACCEPT_OWN_PROPOSAL' }),
        );
        acceptProposal(buyer, opened.id, { proposalId });

        const view = getRealNegotiationView(opened.id);
        expect(view.conversation.map((event) => event.kind)).toEqual([
            'opened',
            'store_joined',
            'proposal_refused',
            'proposal_refused',
            'proposal',
            'accept_refused',
            'accepted',
        ]);
        expect(view.conversation[2].code).toBe('BELOW_STORE_MINIMUM');
        expect(view.conversation[3].code).toBe('ABOVE_SPENDING_CAP');
        expect(view.proposals).toHaveLength(1);
    });
});
