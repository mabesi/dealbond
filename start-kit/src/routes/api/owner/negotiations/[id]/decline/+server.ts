import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError } from '#lib/server/dealbond/api.js';
import { ownerDecline } from '#lib/server/dealbond/real.js';

export const POST: RequestHandler = async ({ params }) => {
    try {
        const negotiation = ownerDecline(params.id);
        return json({ ok: true, negotiation });
    } catch (err) {
        return apiError(err);
    }
};
