import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { revokeAssistant } from '#lib/server/dealbond/assistants.js';
import { apiError } from '#lib/server/dealbond/api.js';

export const POST: RequestHandler = async ({ params }) => {
    try {
        const assistant = revokeAssistant(params.id);
        return json({ ok: true, assistant });
    } catch (err) {
        return apiError(err);
    }
};
