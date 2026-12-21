import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { createAssistant, listAssistants } from '#lib/server/dealbond/assistants.js';
import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';

export const GET: RequestHandler = async (event) => {
    const ip = clientIp(event);
    const limited = enforceLimits([
        {
            key: `ip:${ip}:owner-assistants-list`,
            ...ABUSE_LIMITS.ownerAssistantsListPerIp,
        },
    ]);
    if (limited) return rateLimitError(limited);
    return json({ ok: true, assistants: listAssistants() });
};

export const POST: RequestHandler = async (event) => {
    try {
        const ip = clientIp(event);
        const limited = enforceLimits([
            { key: `ip:${ip}:keygen`, ...ABUSE_LIMITS.keyGeneration },
        ]);
        if (limited) return rateLimitError(limited);
        const body = await event.request.json().catch(() => ({}));
        const { assistant, key } = createAssistant(body?.name, body?.role);
        // The raw key is returned exactly once; it is never stored in clear.
        return json({ ok: true, assistant, key });
    } catch (err) {
        return apiError(err);
    }
};
