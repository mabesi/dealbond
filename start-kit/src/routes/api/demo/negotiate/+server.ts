import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { startNegotiation } from '#lib/server/dealbond/demo-negotiations.js';
import { humanMessage } from '#lib/server/dealbond/errors.js';

export const POST: RequestHandler = async ({ request, cookies }) => {
    try {
        const body = await request.json().catch(() => ({}));
        const { sessionId, response } = startNegotiation(body.capXlm, body.scenario);
        cookies.set('dealbond_sid', sessionId, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            maxAge: 60 * 60,
        });
        return json(response);
    } catch (err) {
        console.error('[dealbond] negotiate failed:', err);
        return json({ ok: false, message: humanMessage(err) });
    }
};
