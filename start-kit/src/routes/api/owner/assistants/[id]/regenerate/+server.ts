import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { regenerateAssistantKey } from '#lib/server/dealbond/assistants.js';
import { apiError } from '#lib/server/dealbond/api.js';

export const POST: RequestHandler = async ({ params }) => {
    try {
        const { assistant, key } = regenerateAssistantKey(params.id);
        return json({ ok: true, assistant, key });
    } catch (err) {
        return apiError(err);
    }
};
