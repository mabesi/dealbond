import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { postProposal } from '#lib/server/dealbond/real.js';

export const POST: RequestHandler = async ({ request, params }) => {
    try {
        const assistant = authenticateAssistant(request.headers.get('authorization'));
        const body = await request.json().catch(() => ({}));
        const negotiation = postProposal(assistant, params.id, {
            priceXlm: body?.priceXlm,
            deadlineSeconds: body?.deadlineSeconds,
        });
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
