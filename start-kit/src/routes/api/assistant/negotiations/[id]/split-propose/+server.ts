import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import { proposeSplit } from '#lib/server/dealbond/real-negotiations.js';

export const POST: RequestHandler = async (event) => {
    try {
        const assistant = authenticateAssistant(event.request.headers.get('authorization'));
        const limited = enforceLimits([
            { key: `key:${assistant.id}:write`, ...ABUSE_LIMITS.assistantWritePerKey },
            { key: `ip:${clientIp(event)}:write`, ...ABUSE_LIMITS.proposalsPerIp },
        ]);
        if (limited) return rateLimitError(limited);
        const body = await event.request.json().catch(() => ({}));
        const negotiation = await proposeSplit(assistant, event.params.id, {
            buyerShareBps: body?.buyerShareBps,
        });
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
