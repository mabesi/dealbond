import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { regenerateAssistantKey } from '#lib/server/dealbond/assistants.js';
import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';

export const POST: RequestHandler = async (event) => {
    try {
        const ip = clientIp(event);
        const limited = enforceLimits([
            { key: `ip:${ip}:keygen`, ...ABUSE_LIMITS.keyGeneration },
        ]);
        if (limited) return rateLimitError(limited);
        const { assistant, key } = regenerateAssistantKey(event.params.id);
        return json({ ok: true, assistant, key });
    } catch (err) {
        return apiError(err);
    }
};
