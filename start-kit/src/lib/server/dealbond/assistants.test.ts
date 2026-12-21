import { describe, expect, it } from 'vitest';

import {
    AssistantError,
    authenticateAssistant,
    createAssistant,
    pruneAssistants,
    regenerateAssistantKey,
    revokeAssistant,
} from '#lib/server/dealbond/assistants.js';

function expectRefused(authorization: string | null, code: string) {
    try {
        authenticateAssistant(authorization);
        throw new Error('expected authentication to fail');
    } catch (err) {
        expect(err).toBeInstanceOf(AssistantError);
        expect((err as AssistantError).code).toBe(code);
    }
}

describe('assistant connection keys and scheduled cleanup', () => {
    it('authenticates a valid key, replaces it on regeneration and revokes immediately', () => {
        const { assistant, key } = createAssistant('Buyer cleanup test', 'buyer');
        const authed = authenticateAssistant(`Bearer ${key}`);
        expect(authed.id).toBe(assistant.id);
        expect(authed.role).toBe('buyer');

        const regenerated = regenerateAssistantKey(assistant.id);
        expect(regenerated.key).not.toBe(key);
        expectRefused(`Bearer ${key}`, 'INVALID_KEY');
        expect(authenticateAssistant(`Bearer ${regenerated.key}`).id).toBe(assistant.id);

        revokeAssistant(assistant.id);
        expectRefused(`Bearer ${regenerated.key}`, 'INVALID_KEY');

        // Revoked keys are cleaned up after one hour.
        const removed = pruneAssistants(Date.now() + 2 * 60 * 60 * 1000);
        expect(removed).toBeGreaterThanOrEqual(1);
        expectRefused(`Bearer ${regenerated.key}`, 'INVALID_KEY');
    });

    it('cleans up never-used active keys after 24 hours', () => {
        // A freshly created unused key survives a 2-hour cleanup.
        const fresh = createAssistant('Fresh unused test', 'store');
        pruneAssistants(Date.now() + 2 * 60 * 60 * 1000);
        expect(authenticateAssistant(`Bearer ${fresh.key}`).id).toBe(fresh.assistant.id);

        // A key that was never used is removed after 24 hours.
        const neverUsed = createAssistant('Never used test', 'store');
        pruneAssistants(Date.now() + 25 * 60 * 60 * 1000);
        expectRefused(`Bearer ${neverUsed.key}`, 'INVALID_KEY');
    });

    it('refuses missing and unknown keys with clear errors', () => {
        expectRefused(null, 'MISSING_KEY');
        expectRefused('Basic abc', 'INVALID_KEY');
        expectRefused('Bearer dbk_not-a-real-key', 'INVALID_KEY');
    });
});
