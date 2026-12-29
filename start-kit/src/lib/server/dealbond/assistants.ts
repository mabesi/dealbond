import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { AssistantRole, RealAssistantSummary } from '#lib/dealbond/real.js';

export class AssistantError extends Error {
    readonly code: string;
    readonly httpStatus: number;

    constructor(code: string, message: string, httpStatus = 400) {
        super(message);
        this.name = 'AssistantError';
        this.code = code;
        this.httpStatus = httpStatus;
    }
}

type Assistant = {
    id: string;
    name: string;
    role: AssistantRole;
    active: boolean;
    createdAt: number;
    lastUsedAt: number | null;
    keyHash: string | null;
    revokedAt: number | null;
};

type AssistantStore = {
    byId: Map<string, Assistant>;
    byKeyHash: Map<string, string>;
};

const globalStore = globalThis as unknown as { __dealbondAssistants?: AssistantStore };

function store(): AssistantStore {
    if (!globalStore.__dealbondAssistants) {
        globalStore.__dealbondAssistants = { byId: new Map(), byKeyHash: new Map() };
    }
    return globalStore.__dealbondAssistants;
}

function hashKey(key: string): string {
    return createHash('sha256').update(key, 'utf8').digest('hex');
}

function generateKey(): string {
    // Demo connection key. Only its SHA-256 hash is kept in memory; the raw
    // key is returned once to the owner page and never logged.
    return `dbk_${randomBytes(24).toString('base64url')}`;
}

/** @throws {AssistantError} INVALID_NAME when the name is missing or outside 1–60 characters. */
export function validateAssistantName(name: unknown): string {
    if (typeof name !== 'string')
        throw new AssistantError('INVALID_NAME', 'Enter an assistant name.');
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
        throw new AssistantError(
            'INVALID_NAME',
            'Assistant name must be between 1 and 60 characters.',
        );
    }
    return trimmed;
}

/** @throws {AssistantError} INVALID_ROLE when the role is not buyer or store. */
export function validateAssistantRole(role: unknown): AssistantRole {
    if (role !== 'buyer' && role !== 'store') {
        throw new AssistantError('INVALID_ROLE', 'Choose the role buyer or store.');
    }
    return role;
}

function toSummary(assistant: Assistant): RealAssistantSummary {
    return {
        id: assistant.id,
        name: assistant.name,
        role: assistant.role,
        active: assistant.active,
        createdAt: assistant.createdAt,
        lastUsedAt: assistant.lastUsedAt,
    };
}

export function listAssistants(): RealAssistantSummary[] {
    return [...store().byId.values()].sort((a, b) => a.createdAt - b.createdAt).map(toSummary);
}

/** Creates an assistant with one raw key returned once; @throws {AssistantError} on invalid input. */
export function createAssistant(
    nameRaw: unknown,
    roleRaw: unknown,
): { assistant: RealAssistantSummary; key: string } {
    const name = validateAssistantName(nameRaw);
    const role = validateAssistantRole(roleRaw);
    const key = generateKey();
    const keyHash = hashKey(key);
    const assistant: Assistant = {
        id: `asst_${randomUUID()}`,
        name,
        role,
        active: true,
        createdAt: Date.now(),
        lastUsedAt: null,
        keyHash,
        revokedAt: null,
    };
    store().byId.set(assistant.id, assistant);
    store().byKeyHash.set(keyHash, assistant.id);
    return { assistant: toSummary(assistant), key };
}

/** Replaces an assistant's key; @throws {AssistantError} ASSISTANT_NOT_FOUND when missing. */
export function regenerateAssistantKey(assistantId: string): {
    assistant: RealAssistantSummary;
    key: string;
} {
    const assistant = store().byId.get(assistantId);
    if (!assistant) throw new AssistantError('ASSISTANT_NOT_FOUND', 'Assistant not found.', 404);
    if (assistant.keyHash) store().byKeyHash.delete(assistant.keyHash);
    const key = generateKey();
    const keyHash = hashKey(key);
    assistant.keyHash = keyHash;
    assistant.active = true;
    assistant.revokedAt = null;
    store().byKeyHash.set(keyHash, assistant.id);
    return { assistant: toSummary(assistant), key };
}

/** Revokes an assistant's key; @throws {AssistantError} ASSISTANT_NOT_FOUND when missing. */
export function revokeAssistant(assistantId: string): RealAssistantSummary {
    const assistant = store().byId.get(assistantId);
    if (!assistant) throw new AssistantError('ASSISTANT_NOT_FOUND', 'Assistant not found.', 404);
    if (assistant.keyHash) store().byKeyHash.delete(assistant.keyHash);
    assistant.keyHash = null;
    assistant.active = false;
    assistant.revokedAt = Date.now();
    return toSummary(assistant);
}

/** Resolves an active connection key; @throws {AssistantError} MISSING_KEY or INVALID_KEY. */
export function authenticateAssistant(authorizationHeader: string | null): Assistant {
    if (!authorizationHeader) {
        throw new AssistantError(
            'MISSING_KEY',
            'A connection key is required. Send it as "Authorization: Bearer <key>".',
            401,
        );
    }
    const match = authorizationHeader.match(/^Bearer\s+(\S+)$/i);
    if (!match) {
        throw new AssistantError(
            'INVALID_KEY',
            'The connection key is not valid. Check that it was copied correctly.',
            401,
        );
    }
    const keyHash = hashKey(match[1]);
    const assistantId = store().byKeyHash.get(keyHash);
    const assistant = assistantId ? store().byId.get(assistantId) : undefined;
    if (!assistant || !assistant.active) {
        throw new AssistantError(
            'INVALID_KEY',
            'The connection key is not valid or was revoked. Ask the owner for a new key.',
            401,
        );
    }
    assistant.lastUsedAt = Date.now();
    return assistant;
}

export type AuthenticatedAssistant = ReturnType<typeof authenticateAssistant>;

/** Scheduled cleanup: revoked keys after 1 hour, never-used active keys after 24 hours. */
export function pruneAssistants(now = Date.now()): number {
    const s = store();
    let removed = 0;
    const hour = 60 * 60 * 1000;
    for (const [id, assistant] of s.byId) {
        const staleRevoked =
            !assistant.active && assistant.revokedAt !== null && now - assistant.revokedAt > hour;
        const neverUsed =
            assistant.active &&
            assistant.lastUsedAt === null &&
            now - assistant.createdAt > 24 * hour;
        if (staleRevoked || neverUsed) {
            if (assistant.keyHash) s.byKeyHash.delete(assistant.keyHash);
            s.byId.delete(id);
            removed += 1;
        }
    }
    return removed;
}
