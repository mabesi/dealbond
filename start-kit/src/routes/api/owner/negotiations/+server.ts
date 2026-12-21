import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { listAllNegotiations } from '#lib/server/dealbond/real.js';

export const GET: RequestHandler = async () => {
    return json({ ok: true, negotiations: listAllNegotiations() });
};
