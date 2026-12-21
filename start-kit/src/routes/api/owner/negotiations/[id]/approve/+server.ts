import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError } from '#lib/server/dealbond/api.js';
import { ownerApprove } from '#lib/server/dealbond/real.js';

export const POST: RequestHandler = async ({ params, request }) => {
    try {
        const body = await request.json().catch(() => ({}));
        const negotiation = await ownerApprove(params.id, {
            approved: body?.approved,
            dealHash: body?.dealHash,
        });
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
