/**
 * Shared server helpers for contract calls: hashing and ScVal encoders plus
 * the bounded read retry used while ledger time catches up. Stateless;
 * imported by the real and demo negotiation services.
 */

import { createHash } from 'node:crypto';
import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk';

import { CONTRACT_ERROR, ContractCallError } from './stellar.js';

export const CONTRACT_READ_ATTEMPTS = 8;
export const CONTRACT_READ_DELAY_MS = 2000;
export const CONTRACT_READ_RETRY_CODES = {
    DEADLINE_NOT_PASSED: CONTRACT_ERROR.DEADLINE_NOT_PASSED,
    INSPECTION_WINDOW_OPEN: CONTRACT_ERROR.INSPECTION_WINDOW_OPEN,
} as const;

export type ContractReadRetryCode =
    (typeof CONTRACT_READ_RETRY_CODES)[keyof typeof CONTRACT_READ_RETRY_CODES];

export function sha256Hex(text: string): string {
    return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function bytes32(hex: string): Buffer {
    const buf = Buffer.from(hex, 'hex');
    if (buf.length !== 32) throw new Error('expected 32-byte hash');
    return buf;
}

export function u64(value: number | bigint) {
    return nativeToScVal(BigInt(value), { type: 'u64' });
}

export function i128(value: bigint) {
    return nativeToScVal(value, { type: 'i128' });
}

export function scBytes(hex: string) {
    return xdr.ScVal.scvBytes(bytes32(hex));
}

export function addressScVal(address: string) {
    return new Address(address).toScVal();
}

/**
 * Retries a contract read while the named retryable error persists.
 * Returns null if the loop finishes without a result; other errors throw.
 */
export async function retryContractRead<T>(
    retryCode: ContractReadRetryCode,
    read: () => Promise<T>,
): Promise<T | null> {
    for (let attempt = 0; attempt < CONTRACT_READ_ATTEMPTS; attempt++) {
        try {
            return await read();
        } catch (err) {
            if (
                err instanceof ContractCallError &&
                err.contractCode === retryCode &&
                attempt < CONTRACT_READ_ATTEMPTS - 1
            ) {
                await new Promise((resolve) => setTimeout(resolve, CONTRACT_READ_DELAY_MS));
                continue;
            }
            throw err;
        }
    }
    return null;
}
