import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { apiError } from '#lib/server/dealbond/api.js';
import { authenticateAssistant } from '#lib/server/dealbond/assistants.js';

export const GET: RequestHandler = async ({ request }) => {
    try {
        const assistant = authenticateAssistant(request.headers.get('authorization'));
        return json({
            ok: true,
            assistant: { id: assistant.id, name: assistant.name, role: assistant.role },
        });
    } catch (err) {
        return apiError(err);
    }
};
