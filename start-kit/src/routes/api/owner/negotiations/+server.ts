import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { listAllNegotiations } from '#lib/server/dealbond/real.js';
import { rateLimitError } from '#lib/server/dealbond/api.js';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';

export const GET: RequestHandler = async (event) => {
    const ip = clientIp(event);
    const limited = enforceLimits([
        { key: `ip:${ip}:owner-list`, ...ABUSE_LIMITS.ownerListPerIp },
    ]);
    if (limited) return rateLimitError(limited);
    return json({ ok: true, negotiations: listAllNegotiations() });
};
