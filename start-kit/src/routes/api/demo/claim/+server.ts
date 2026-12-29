import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { claimRefund, getSession } from '#lib/server/dealbond/demo-negotiations.js';
import { humanMessage } from '#lib/server/dealbond/errors.js';
import { ContractCallError } from '#lib/server/dealbond/stellar.js';

export const POST: RequestHandler = async ({ cookies }) => {
    try {
        const session = getSession(cookies.get('dealbond_sid'));
        if (!session) throw new ContractCallError('SESSION_EXPIRED');
        const deal = await claimRefund(session);
        return json({ ok: true, deal });
    } catch (err) {
        console.error('[dealbond] claim failed:', err);
        return json({ ok: false, message: humanMessage(err) });
    }
};
