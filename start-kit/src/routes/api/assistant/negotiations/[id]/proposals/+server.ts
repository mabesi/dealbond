import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import { postProposal } from '#lib/server/dealbond/real-negotiations.js';

export const POST: RequestHandler = async (event) => {
    try {
        const assistant = authenticateAssistant(event.request.headers.get('authorization'));
        const limited = enforceLimits([
            { key: `key:${assistant.id}:proposals`, ...ABUSE_LIMITS.proposalsPerKey },
            { key: `ip:${clientIp(event)}:proposals`, ...ABUSE_LIMITS.proposalsPerIp },
        ]);
        if (limited) return rateLimitError(limited);
        const body = await event.request.json().catch(() => ({}));
        const negotiation = postProposal(assistant, event.params.id, {
            priceXlm: body?.priceXlm,
            deadlineSeconds: body?.deadlineSeconds,
        });
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
