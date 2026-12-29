/**
 * Basic abuse limits for the public demo. In-memory fixed-window counters
 * per IP and per connection key; no personal data is stored.
 */

export const ABUSE_LIMITS = {
    maxBodyBytes: 16 * 1024,
    maxOpenNegotiations: 20,
    keyGeneration: { limit: 10, windowMs: 10 * 60 * 1000 },
    openPerKey: { limit: 10, windowMs: 60 * 1000 },
    openPerIp: { limit: 30, windowMs: 60 * 1000 },
    proposalsPerKey: { limit: 60, windowMs: 60 * 1000 },
    proposalsPerIp: { limit: 120, windowMs: 60 * 1000 },
    assistantWritePerKey: { limit: 30, windowMs: 60 * 1000 },
    assistantReadPerIp: { limit: 300, windowMs: 60 * 1000 },
    ownerListPerIp: { limit: 600, windowMs: 60 * 1000 },
    ownerAssistantsListPerIp: { limit: 300, windowMs: 60 * 1000 },
    ownerActionPerIp: { limit: 60, windowMs: 60 * 1000 },
    relayerSendPerIp: { limit: 10, windowMs: 60 * 1000 },
    maxRelayerBodyBytes: 64 * 1024,
} as const;

type Bucket = { count: number; resetAt: number };

const globalStore = globalThis as unknown as { __dealbondRateLimits?: Map<string, Bucket> };

function buckets(): Map<string, Bucket> {
    if (!globalStore.__dealbondRateLimits) {
        globalStore.__dealbondRateLimits = new Map();
    }
    return globalStore.__dealbondRateLimits;
}

export type RateLimitResult = {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
};

/** Consumes one hit from a fixed-window bucket and reports whether it is allowed. */
export function checkRateLimit(
    bucketKey: string,
    limit: number,
    windowMs: number,
    now = Date.now(),
): RateLimitResult {
    const map = buckets();
    let bucket = map.get(bucketKey);
    if (!bucket || now >= bucket.resetAt) {
        bucket = { count: 1, resetAt: now + windowMs };
        map.set(bucketKey, bucket);
        return { allowed: true, limit, remaining: Math.max(0, limit - 1), retryAfterSeconds: 0 };
    }
    if (bucket.count >= limit) {
        return {
            allowed: false,
            limit,
            remaining: 0,
            retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        };
    }
    bucket.count += 1;
    return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - bucket.count),
        retryAfterSeconds: 0,
    };
}

/** Enforce several limits in a row; the first one hit blocks the request. */
export function enforceLimits(
    checks: { key: string; limit: number; windowMs: number }[],
): RateLimitResult | null {
    for (const check of checks) {
        const result = checkRateLimit(check.key, check.limit, check.windowMs);
        if (!result.allowed) return result;
    }
    return null;
}

export function clientIp(event: { getClientAddress: () => string }): string {
    try {
        return event.getClientAddress() || 'unknown';
    } catch {
        return 'unknown';
    }
}

/** Removes expired rate-limit buckets from the in-memory store. */
export function pruneRateLimits(now = Date.now()): void {
    const map = buckets();
    for (const [key, bucket] of map) {
        if (now >= bucket.resetAt) map.delete(key);
    }
}
