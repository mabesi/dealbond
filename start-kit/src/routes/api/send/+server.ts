import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';

import { PRIVATE_RELAYER_BASE_URL, PRIVATE_RELAYER_API_KEY } from '$app/env/private';
import { ABUSE_LIMITS, clientIp, enforceLimits } from '#lib/server/dealbond/abuse.js';
import { rateLimitError } from '#lib/server/dealbond/api.js';
import {
    relayerConfiguredValue,
    relayerUpstreamFailure,
    validateRelayerPayload,
} from '#lib/server/dealbond/relayer.js';

/**
 * Protected relayer proxy for the passkey approval flow (DB-014).
 *
 * GET reports whether the relayer key is configured on this server.
 * POST accepts only the demo's own signed DealBond open_deal approval
 * payload (`{ func, auth }`), with same-origin, rate limit, size and XDR
 * checks. The OpenZeppelin Channels API key stays in the server environment.
 */
function isConfigured(): boolean {
    return relayerConfiguredValue(PRIVATE_RELAYER_API_KEY, PRIVATE_RELAYER_BASE_URL);
}

export const GET: RequestHandler = async () => {
    return json({ ok: true, configured: isConfigured() });
};

export const POST: RequestHandler = async ({ url, request, fetch, getClientAddress }) => {
    if (request.headers.get('origin') !== url.origin) {
        return json(
            {
                ok: false,
                code: 'FORBIDDEN_ORIGIN',
                message: 'This route only accepts requests from the DealBond page.',
            },
            { status: 403 },
        );
    }

    const limited = enforceLimits([
        {
            key: `ip:${clientIp({ getClientAddress })}:relayer-send`,
            ...ABUSE_LIMITS.relayerSendPerIp,
        },
    ]);
    if (limited) return rateLimitError(limited);

    const raw = await request.text();
    if (raw.length > ABUSE_LIMITS.maxRelayerBodyBytes) {
        return json(
            {
                ok: false,
                code: 'PAYLOAD_TOO_LARGE',
                message: `The approval payload is too large. Keep it under ${ABUSE_LIMITS.maxRelayerBodyBytes} bytes.`,
            },
            { status: 413 },
        );
    }

    let body: unknown;
    try {
        body = JSON.parse(raw);
    } catch {
        return json(
            {
                ok: false,
                code: 'INVALID_PAYLOAD_SHAPE',
                message: 'Send the approval payload as a JSON object.',
            },
            { status: 400 },
        );
    }

    const validation = validateRelayerPayload(body);
    if (!validation.ok) {
        return json(
            { ok: false, code: validation.code, message: validation.message },
            { status: validation.status },
        );
    }

    if (!isConfigured()) {
        return json(
            {
                ok: false,
                code: 'RELAYER_NOT_CONFIGURED',
                message: 'The relayer is not configured on this server, so nothing was submitted.',
            },
            { status: 503 },
        );
    }

    let res: Response;
    try {
        res = await fetch(`${PRIVATE_RELAYER_BASE_URL.trim().replace(/\/+$/, '')}/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${PRIVATE_RELAYER_API_KEY}`,
            },
            body: JSON.stringify({
                params: { func: validation.func, auth: validation.auth },
            }),
            signal: AbortSignal.timeout(45_000),
        });
    } catch (err) {
        console.warn(
            '[send] relayer request failed:',
            err instanceof Error ? err.name : 'unknown error',
        );
        return json(
            {
                ok: false,
                code: 'RELAYER_UNAVAILABLE',
                message:
                    'Could not reach the OpenZeppelin relayer. Nothing was submitted; check the connection and try again.',
            },
            { status: 502 },
        );
    }

    const upstreamText = await res.text().catch(() => '');
    let upstreamBody: unknown;
    try {
        upstreamBody = upstreamText ? JSON.parse(upstreamText) : null;
    } catch {
        upstreamBody = null;
    }
    const upstreamRecord =
        upstreamBody && typeof upstreamBody === 'object'
            ? (upstreamBody as Record<string, unknown>)
            : null;
    if (res.ok && upstreamRecord?.success === true) {
        const data =
            upstreamRecord.data && typeof upstreamRecord.data === 'object'
                ? (upstreamRecord.data as Record<string, unknown>)
                : null;
        const hash =
            (typeof data?.hash === 'string' && data.hash) ||
            (typeof upstreamRecord.hash === 'string' && upstreamRecord.hash) ||
            '';
        if (!/^[0-9a-f]{64}$/i.test(hash)) {
            return json(
                {
                    ok: false,
                    code: 'RELAYER_REJECTED',
                    message:
                        'The OpenZeppelin relayer answered without a valid transaction hash. Nothing was submitted.',
                },
                { status: 502 },
            );
        }
        return json({
            ok: true,
            success: true,
            data: { ...(data ?? {}), hash },
        });
    }

    let failure = relayerUpstreamFailure(res.status, upstreamBody);
    if (res.ok) {
        failure = {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer answered with an unexpected response. Nothing was submitted.',
        };
    }
    console.warn('[send] relayer rejected:', res.status, failure.code);
    return json(
        { ok: false, success: false, code: failure.code, message: failure.message },
        { status: failure.status },
    );
};
