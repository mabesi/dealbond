import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { revokeAssistant } from '#lib/server/dealbond/assistants.js';
import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';

export const POST: RequestHandler = async (event) => {
    try {
        const ip = clientIp(event);
        const limited = enforceLimits([
            { key: `ip:${ip}:owner-action`, ...ABUSE_LIMITS.ownerActionPerIp },
        ]);
        if (limited) return rateLimitError(limited);
        const assistant = revokeAssistant(event.params.id);
        return json({ ok: true, assistant });
    } catch (err) {
        return apiError(err);
    }
};
