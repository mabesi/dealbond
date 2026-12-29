/**
 * HTTP response helpers for the DealBond API routes: turn domain errors and
 * rate limits into plain JSON responses with the demo's status codes.
 * Stateless; called by route handlers under src/routes/api.
 */
import { json } from '@sveltejs/kit';

import { AssistantError } from './assistants.js';
import { ABUSE_LIMITS, type RateLimitResult } from './abuse.js';
import { humanMessage } from './errors.js';
import { ContractCallError } from './stellar.js';

const OPEN_NEGOTIATIONS_RETRY_AFTER_SECONDS = 120;

/** Maps assistant, contract and unknown errors to the demo's JSON error responses. */
export function apiError(err: unknown): Response {
    if (err instanceof AssistantError) {
        const headers =
            err.code === 'TOO_MANY_OPEN_NEGOTIATIONS'
                ? { 'Retry-After': String(OPEN_NEGOTIATIONS_RETRY_AFTER_SECONDS) }
                : undefined;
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
        return json({ ok: false, code: err.message, message: humanMessage(err) }, { status: 502 });
    }
    console.error('[dealbond] unexpected api error:', err);
    return json(
        {
            ok: false,
            code: 'INTERNAL_ERROR',
            message:
                'Something went wrong while talking to the test network. Nothing was lost — please try again.',
        },
        { status: 500 },
    );
}

/** Builds the 429 response for a rate-limit hit, including Retry-After. */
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

/** Builds the 429 response when the public demo has too many open negotiations. */
export function tooManyOpenNegotiationsError(): Response {
    const retryAfterSeconds = OPEN_NEGOTIATIONS_RETRY_AFTER_SECONDS;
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

/** Builds the 413 response for a request body over the demo limit. */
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
