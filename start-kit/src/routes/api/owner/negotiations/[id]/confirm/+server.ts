import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError, rateLimitError } from '#lib/server/dealbond/api.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import { ownerConfirm } from '#lib/server/dealbond/real-negotiations.js';

export const POST: RequestHandler = async (event) => {
    try {
        const limited = enforceLimits([
            { key: `ip:${clientIp(event)}:owner-action`, ...ABUSE_LIMITS.ownerActionPerIp },
        ]);
        if (limited) return rateLimitError(limited);
        const { params } = event;
        const negotiation = await ownerConfirm(params.id);
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
