import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { createNegotiation, listNegotiationsForAssistant } from '#lib/server/dealbond/real.js';

export const GET: RequestHandler = async ({ request }) => {
    try {
        const assistant = authenticateAssistant(request.headers.get('authorization'));
        return json({ ok: true, negotiations: listNegotiationsForAssistant(assistant) });
    } catch (err) {
        return apiError(err);
    }
};

export const POST: RequestHandler = async ({ request }) => {
    try {
        const assistant = authenticateAssistant(request.headers.get('authorization'));
        const body = await request.json().catch(() => ({}));
        const negotiation = createNegotiation(assistant, {
            item: body?.item,
            spendingCapXlm: body?.spendingCapXlm,
        });
        return json({ ok: true, negotiation }, { status: 201 });
    } catch (err) {
        return apiError(err);
    }
};
