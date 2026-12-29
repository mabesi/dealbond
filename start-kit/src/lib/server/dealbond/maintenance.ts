import { pruneRateLimits } from './abuse.js';
import { pruneAssistants } from './assistants.js';
import { pruneNegotiations } from './real-negotiations.js';
import { pruneSessions } from './demo-negotiations.js';

const globalStore = globalThis as unknown as {
    __dealbondMaintenance?: ReturnType<typeof setInterval>;
};

/** Runs all in-memory cleanup routines and returns how many entries each removed. */
export function runCleanup(now = Date.now()): {
    assistants: number;
    negotiations: number;
    sessions: number;
} {
    pruneRateLimits(now);
    const assistants = pruneAssistants(now);
    const negotiations = pruneNegotiations(now);
    const sessions = pruneSessions(now);
    return { assistants, negotiations, sessions };
}

/** Starts the scheduled cleanup once per server process (every 10 minutes). */
export function ensureMaintenanceStarted(): void {
    if (globalStore.__dealbondMaintenance) return;
    runCleanup();
    globalStore.__dealbondMaintenance = setInterval(
        () => {
            try {
                runCleanup();
            } catch (err) {
                console.error('[dealbond] cleanup failed:', err);
            }
        },
        10 * 60 * 1000,
    );
    globalStore.__dealbondMaintenance.unref?.();
}
