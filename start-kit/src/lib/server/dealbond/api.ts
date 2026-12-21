import { json } from '@sveltejs/kit';

import { AssistantError } from './assistants.js';
import { ABUSE_LIMITS, type RateLimitResult } from './abuse.js';
import { humanMessage } from './errors.js';
import { ContractCallError } from './stellar.js';

export function apiError(err: unknown): Response {
    if (err instanceof AssistantError) {
        const headers =
            err.code === 'TOO_MANY_OPEN_NEGOTIATIONS' ? { 'Retry-After': '120' } : undefined;
        return json(
            { ok: false, code: err.code, message: err.message },
            { status: err.httpStatus, headers },
        );
    }
    if (err instanceof ContractCallError) {
        if (err.contractCode !== null) {
            return json(
                {
                    ok: false,
                    code: `CONTRACT_ERROR_${err.contractCode}`,
                    message: humanMessage(err),
                },
                { status: 409 },
            );
        }
        if (err.message === 'FRIENDBOT_BUSY') {
            return json(
                {
                    ok: false,
                    code: 'FRIENDBOT_BUSY',
                    message: humanMessage(err),
                },
                { status: 503 },
            );
        }
        return json(
            { ok: false, code: err.message, message: humanMessage(err) },
            { status: 502 },
        );
    }
    console.error('[dealbond] unexpected api error:', err);
    return json(
        {
            ok: false,
            code: 'INTERNAL_ERROR',
            message: 'Something went wrong while talking to the test network. Nothing was lost — please try again.',
        },
        { status: 500 },
    );
}

export function rateLimitError(result: RateLimitResult): Response {
    return json(
        {
            ok: false,
            code: 'RATE_LIMITED',
            message: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
            retryAfterSeconds: result.retryAfterSeconds,
        },
        {
            status: 429,
            headers: { 'Retry-After': String(result.retryAfterSeconds) },
        },
    );
}

export function tooManyOpenNegotiationsError(): Response {
    const retryAfterSeconds = 120;
    return json(
        {
            ok: false,
            code: 'TOO_MANY_OPEN_NEGOTIATIONS',
            message: `The public demo has reached its limit of ${ABUSE_LIMITS.maxOpenNegotiations} open negotiations. Please wait ${retryAfterSeconds} seconds and try again.`,
            retryAfterSeconds,
        },
        {
            status: 429,
            headers: { 'Retry-After': String(retryAfterSeconds) },
        },
    );
}

export function payloadTooLargeError(): Response {
    return json(
        {
            ok: false,
            code: 'PAYLOAD_TOO_LARGE',
            message: `The request body is too large. Keep API requests under ${ABUSE_LIMITS.maxBodyBytes} bytes.`,
        },
        { status: 413 },
    );
}
