import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import {
    createNegotiation,
    listNegotiationsForAssistant,
} from '#lib/server/dealbond/real-negotiations.js';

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
        return json({ ok: true, negotiations: listNegotiationsForAssistant(assistant) });
    } catch (err) {
        return apiError(err);
    }
};

export const POST: RequestHandler = async (event) => {
    try {
        const assistant = authenticateAssistant(event.request.headers.get('authorization'));
        const limited = enforceLimits([
            { key: `key:${assistant.id}:open`, ...ABUSE_LIMITS.openPerKey },
            { key: `ip:${clientIp(event)}:open`, ...ABUSE_LIMITS.openPerIp },
        ]);
        if (limited) return rateLimitError(limited);
        const body = await event.request.json().catch(() => ({}));
        const negotiation = createNegotiation(assistant, {
            item: body?.item,
            spendingCapXlm: body?.spendingCapXlm,
        });
        return json({ ok: true, negotiation }, { status: 201 });
    } catch (err) {
        return apiError(err);
    }
};
