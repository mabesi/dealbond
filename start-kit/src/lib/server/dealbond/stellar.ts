import {
    Account,
    Address,
    BASE_FEE,
    Contract,
    Keypair,
    Transaction,
    TransactionBuilder,
    authorizeEntry,
    rpc,
    scValToNative,
} from '@stellar/stellar-sdk';
import { PRIVATE_RELAYER_API_KEY, PRIVATE_RELAYER_BASE_URL } from '$app/env/private';

import {
    FRIENDBOT_URL,
    NATIVE_TOKEN_CONTRACT,
    NETWORK_PASSPHRASE,
    RPC_URL,
    getContractId,
} from './config.js';

export const server = new rpc.Server(RPC_URL);

export type SubmissionMode = 'sponsored' | 'direct';

/** Contract error codes used by wait-and-retry loops, matching contracts/dealbond/src/lib.rs. */
export const CONTRACT_ERROR = {
    DEADLINE_NOT_PASSED: 6,
    INSPECTION_WINDOW_OPEN: 11,
} as const;

export class ContractCallError extends Error {
    readonly contractCode: number | null;

    constructor(message: string, contractCode: number | null = null) {
        super(message);
        this.name = 'ContractCallError';
        this.contractCode = contractCode;
    }
}

export function isRelayerConfigured(): boolean {
    const key = PRIVATE_RELAYER_API_KEY?.trim() ?? '';
    const base = PRIVATE_RELAYER_BASE_URL?.trim() ?? '';
    return base.length > 0 && key.length > 0 && !key.startsWith('paste-your');
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Retries an async read up to the given attempts; rethrows the last error if all fail. */
export async function withRetry<T>(
    fn: () => Promise<T>,
    attempts = 12,
    delayMs = 1500,
): Promise<T> {
    let lastError: unknown;
    for (let i = 0; i < attempts; i++) {
        try {
            return await fn();
        } catch (err) {
            lastError = err;
            if (i < attempts - 1) await sleep(delayMs);
        }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Creates a disposable testnet account and asks Friendbot to fund it so the
 * demo wallet can pay network fees and lock XLM.
 */
export async function fundDisposableAccount(publicKey: string): Promise<void> {
    try {
        const res = await fetch(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(publicKey)}`);
        if (!res.ok) {
            // Friendbot answers 400 when the account is already funded; the
            // account check below decides whether funding actually worked.
            console.warn('[dealbond] friendbot status', res.status);
        }
    } catch (err) {
        console.warn(
            '[dealbond] friendbot request failed:',
            err instanceof Error ? err.message : err,
        );
    }
    await withRetry(() => server.getAccount(publicKey), 20, 1500);
}

function extractContractErrorCode(simulation: unknown): number | null {
    try {
        const text = JSON.stringify(simulation);
        const match = text.match(/Error\(Contract, #(\d+)\)/);
        if (match) return Number(match[1]);
    } catch {
        // ignore
    }
    return null;
}

async function waitForTransaction(hash: string, attempts = 40): Promise<'SUCCESS' | 'FAILED'> {
    for (let i = 0; i < attempts; i++) {
        try {
            const got = await server.getTransaction(hash);
            if (got.status === 'SUCCESS') return 'SUCCESS';
            if (got.status === 'FAILED') return 'FAILED';
        } catch {
            // keep polling
        }
        await sleep(1000);
    }
    throw new ContractCallError('Transaction confirmation timed out');
}

async function submitSigned(transaction: Transaction): Promise<{
    hash: string;
    mode: SubmissionMode;
}> {
    if (isRelayerConfigured()) {
        try {
            const res = await fetch(`${PRIVATE_RELAYER_BASE_URL}/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${PRIVATE_RELAYER_API_KEY}`,
                },
                body: JSON.stringify({ params: { xdr: transaction.toXDR() } }),
                signal: AbortSignal.timeout(45_000),
            });
            const body = await res.json().catch(() => null);
            if (res.ok && body?.success && typeof body?.data?.hash === 'string') {
                const hash = body.data.hash as string;
                const status = await waitForTransaction(hash);
                if (status === 'SUCCESS') return { hash, mode: 'sponsored' };
                throw new ContractCallError('Sponsored transaction failed');
            }
            console.warn(
                '[dealbond] relayer could not submit, falling back to direct submission:',
                res.status,
                body?.error ?? 'unexpected response',
            );
        } catch (err) {
            console.warn(
                '[dealbond] relayer unavailable, falling back to direct submission:',
                err instanceof Error ? err.message : err,
            );
        }
    }

    const sent = await server.sendTransaction(transaction);
    if (sent.status === 'ERROR') {
        throw new ContractCallError('The network rejected the transaction');
    }
    const status = await waitForTransaction(sent.hash);
    if (status !== 'SUCCESS') {
        throw new ContractCallError('The transaction failed on the network');
    }
    return { hash: sent.hash, mode: 'direct' };
}

type InvokeOptions = {
    method: string;
    args: unknown[];
    source: Keypair;
    signers?: Keypair[];
};

type RawAuthEntry = {
    credentials: {
        type: string;
        addressV2?: { address: unknown };
        address?: unknown;
    };
};

/**
 * Simulates, signs (including extra Soroban auth entries), submits and waits
 * for a contract invocation. The transaction source signs the envelope; any
 * other required address signs its own auth entry.
 * @throws {ContractCallError} on simulation, signing or submission failure.
 */
export async function invokeContract({
    method,
    args,
    source,
    signers = [],
}: InvokeOptions): Promise<{ hash: string; mode: SubmissionMode; retval: unknown }> {
    const contractId = getContractId();
    const account = await withRetry(() => server.getAccount(source.publicKey()));

    const transaction = new TransactionBuilder(account, {
        fee: BASE_FEE,
        networkPassphrase: NETWORK_PASSPHRASE,
    })
        .addOperation(new Contract(contractId).call(method, ...(args as never[])))
        .setTimeout(50)
        .build();

    const simulation = await server.simulateTransaction(transaction);
    if (!rpc.Api.isSimulationSuccess(simulation)) {
        throw new ContractCallError(
            `Simulation failed for ${method}`,
            extractContractErrorCode(simulation),
        );
    }
    const retval = simulation.result ? scValToNative(simulation.result.retval) : undefined;

    const assembled = rpc.assembleTransaction(transaction, simulation).build();
    const operation = assembled.operations[0] as unknown as { auth?: RawAuthEntry[] };
    const authEntries = operation.auth ?? [];
    if (authEntries.length > 0) {
        const signersByAddress = new Map<string, Keypair>();
        signersByAddress.set(source.publicKey(), source);
        for (const signer of signers) signersByAddress.set(signer.publicKey(), signer);

        const latest = await server.getLatestLedger();
        const validUntil = latest.sequence + 100;

        for (let i = 0; i < authEntries.length; i++) {
            const entry = authEntries[i];
            const credentials = entry.credentials;
            if (credentials.type === 'sorobanCredentialsSourceAccount') continue;
            const scAddress = credentials.addressV2?.address ?? credentials.address;
            const address = Address.fromScAddress(scAddress as never).toString();
            const signer = signersByAddress.get(address);
            if (!signer) {
                throw new ContractCallError(`Missing signer for ${address}`);
            }
            operation.auth![i] = (await authorizeEntry(
                entry as never,
                signer,
                validUntil,
                NETWORK_PASSPHRASE,
            )) as unknown as RawAuthEntry;
        }
    }

    assembled.sign(source);
    const submitted = await submitSigned(assembled);
    return { ...submitted, retval };
}

/** Reads a token balance (in stroops) through a simulation-only call; @throws {ContractCallError} when unreadable. */
export async function readTokenBalance(address: string): Promise<bigint> {
    const transaction = new TransactionBuilder(
        new Account('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF', '0'),
        { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE },
    )
        .addOperation(
            new Contract(NATIVE_TOKEN_CONTRACT).call('balance', new Address(address).toScVal()),
        )
        .setTimeout(30)
        .build();

    const simulation = await server.simulateTransaction(transaction);
    if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result) {
        throw new ContractCallError('Unable to read balance');
    }
    return scValToNative(simulation.result.retval) as bigint;
}
