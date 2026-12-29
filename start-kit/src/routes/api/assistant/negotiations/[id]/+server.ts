import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import { getNegotiationForAssistant } from '#lib/server/dealbond/real-negotiations.js';

export const GET: RequestHandler = async (event) => {
    try {
        const limited = enforceLimits([
            {
                key: `ip:${clientIp(event)}:assistant-read`,
                ...ABUSE_LIMITS.assistantReadPerIp,
            },
        ]);
        if (limited) return rateLimitError(limited);
        const assistant = authenticateAssistant(event.request.headers.get('authorization'));
        const negotiation = getNegotiationForAssistant(assistant, event.params.id);
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
