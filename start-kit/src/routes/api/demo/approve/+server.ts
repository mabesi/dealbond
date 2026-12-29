import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { approveDeal, getSession } from '#lib/server/dealbond/demo-negotiations.js';
import { humanMessage } from '#lib/server/dealbond/errors.js';
import { ContractCallError } from '#lib/server/dealbond/stellar.js';

export const POST: RequestHandler = async ({ cookies, request }) => {
    try {
        const session = getSession(cookies.get('dealbond_sid'));
        if (!session) throw new ContractCallError('SESSION_EXPIRED');
        const body = await request.json().catch(() => ({}));
        const deal = await approveDeal(session, {
            approved: body?.approved,
            scenario: body?.scenario,
            capXlm: body?.capXlm,
        });
        return json({ ok: true, deal });
    } catch (err) {
        console.error('[dealbond] approve failed:', err);
        return json({ ok: false, message: humanMessage(err) });
    }
};
