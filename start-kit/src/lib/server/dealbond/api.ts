import { json } from '@sveltejs/kit';

import { AssistantError } from './assistants.js';
import { humanMessage } from './errors.js';
import { ContractCallError } from './stellar.js';

export function apiError(err: unknown): Response {
    if (err instanceof AssistantError) {
        return json({ ok: false, code: err.code, message: err.message }, { status: err.httpStatus });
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
