import type { Handle } from '@sveltejs/kit/hooks';

import { ABUSE_LIMITS } from '#lib/server/dealbond/abuse.js';
import { payloadTooLargeError } from '#lib/server/dealbond/api.js';
import { ensureMaintenanceStarted } from '#lib/server/dealbond/maintenance.js';

export const handle: Handle = async ({ event, resolve }) => {
    ensureMaintenanceStarted();

    if (
        event.url.pathname.startsWith('/api/') &&
        ['POST', 'PUT', 'PATCH'].includes(event.request.method)
    ) {
        const lengthHeader = event.request.headers.get('content-length');
        const length = lengthHeader === null ? 0 : Number(lengthHeader);
        if (Number.isFinite(length) && length > ABUSE_LIMITS.maxBodyBytes) {
            return payloadTooLargeError();
        }
        if (lengthHeader === null) {
            const text = await event.request.clone().text();
            if (Buffer.byteLength(text, 'utf8') > ABUSE_LIMITS.maxBodyBytes) {
                return payloadTooLargeError();
            }
        }
    }

    const response = await resolve(event);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.headers.set('X-Frame-Options', 'DENY');
    return response;
};
