import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
    PUBLIC_NATIVE_TOKEN_CONTRACT,
    PUBLIC_STELLAR_NETWORK_PASSPHRASE,
    PUBLIC_STELLAR_RPC_URL,
} from '$app/env/public';

export const RPC_URL = PUBLIC_STELLAR_RPC_URL;
export const NETWORK_PASSPHRASE = PUBLIC_STELLAR_NETWORK_PASSPHRASE;
export const NATIVE_TOKEN_CONTRACT = PUBLIC_NATIVE_TOKEN_CONTRACT;

export const FRIENDBOT_URL = 'https://friendbot.stellar.org';
export const EXPLORER_URL = 'https://stellar.expert/explorer/testnet/tx';

const STROOPS_PER_XLM = 10_000_000n;
export const STROOPS = STROOPS_PER_XLM;

let cachedContractId: string | null = null;

/** Reads and caches the deployed contract id written by Caatinga; @throws {Error} when no artifact has it. */
export function getContractId(): string {
    const override = process.env.DEALBOND_CONTRACT_ID?.trim();
    if (override) return override;
    if (cachedContractId) return cachedContractId;

    const candidates = [
        resolve(process.cwd(), 'caatinga.artifacts.json'),
        resolve(process.cwd(), 'start-kit', 'caatinga.artifacts.json'),
    ];

    for (const file of candidates) {
        try {
            const artifacts = JSON.parse(readFileSync(file, 'utf8'));
            const id = artifacts?.networks?.testnet?.contracts?.dealbond?.contractId;
            if (typeof id === 'string' && id.length > 0) {
                cachedContractId = id;
                return id;
            }
        } catch {
            // try the next candidate
        }
    }

    throw new Error('DealBond contract id not found in caatinga.artifacts.json');
}

export function formatXlm(stroops: bigint): string {
    const negative = stroops < 0n;
    const value = negative ? -stroops : stroops;
    const whole = value / STROOPS;
    const fraction = (value % STROOPS).toString().padStart(7, '0').slice(0, 2);
    return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function xlmToStroops(amount: number): bigint {
    return BigInt(Math.round(amount * Number(STROOPS)));
}
