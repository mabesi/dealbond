import { describe, expect, it, beforeEach } from 'vitest';

import { checkRateLimit, enforceLimits, pruneRateLimits } from '#lib/server/dealbond/abuse.js';

describe('public demo abuse limits', () => {
    beforeEach(() => {
        pruneRateLimits(Date.now() + 24 * 60 * 60 * 1000);
    });

    it('allows up to the limit, then returns a 429 retry window', () => {
        const now = Date.now();
        for (let i = 0; i < 3; i++) {
            const r = checkRateLimit('test:a', 3, 60_000, now + i);
            expect(r.allowed).toBe(true);
            expect(r.remaining).toBe(2 - i);
        }
        const blocked = checkRateLimit('test:a', 3, 60_000, now + 10);
        expect(blocked.allowed).toBe(false);
        expect(blocked.remaining).toBe(0);
        expect(blocked.retryAfterSeconds).toBe(60);
    });

    it('resets the window after the window elapses', () => {
        const now = Date.now();
        expect(checkRateLimit('test:b', 1, 1000, now).allowed).toBe(true);
        expect(checkRateLimit('test:b', 1, 1000, now + 500).allowed).toBe(false);
        expect(checkRateLimit('test:b', 1, 1000, now + 1000).allowed).toBe(true);
    });

    it('isolates buckets by key and enforces multiple checks in order', () => {
        const now = Date.now();
        expect(checkRateLimit('test:key1', 1, 60_000, now).allowed).toBe(true);
        expect(checkRateLimit('test:key2', 1, 60_000, now).allowed).toBe(true);
        const blocked = enforceLimits([
            { key: 'test:key1', limit: 1, windowMs: 60_000 },
            { key: 'test:key2', limit: 1, windowMs: 60_000 },
        ]);
        expect(blocked).not.toBeNull();
        expect(blocked?.allowed).toBe(false);
    });

    it('prunes expired buckets', () => {
        const now = Date.now();
        expect(checkRateLimit('test:prune', 1, 1000, now).allowed).toBe(true);
        expect(checkRateLimit('test:prune', 1, 1000, now).allowed).toBe(false);
        pruneRateLimits(now + 2000);
        expect(checkRateLimit('test:prune', 1, 1000, now + 2000).allowed).toBe(true);
    });
});
