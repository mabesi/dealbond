import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { createAssistant, listAssistants } from '#lib/server/dealbond/assistants.js';
import { apiError } from '#lib/server/dealbond/api.js';

export const GET: RequestHandler = async () => {
    return json({ ok: true, assistants: listAssistants() });
};

export const POST: RequestHandler = async ({ request }) => {
    try {
        const body = await request.json().catch(() => ({}));
        const { assistant, key } = createAssistant(body?.name, body?.role);
        // The raw key is returned exactly once; it is never stored in clear.
        return json({ ok: true, assistant, key });
    } catch (err) {
        return apiError(err);
    }
};
