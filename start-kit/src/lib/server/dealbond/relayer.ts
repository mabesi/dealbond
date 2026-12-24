import { createHash } from 'node:crypto';
import { Address, StrKey, scValToNative, xdr } from '@stellar/stellar-sdk';

import {
    PASSKEY_DEAL_AMOUNT_STROOPS,
    PASSKEY_DEAL_AMOUNT_XLM,
    PASSKEY_DEAL_GUARANTEE_XLM,
    PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
    PASSKEY_DEAL_ITEM,
    PASSKEY_DEAL_MAX_FUTURE_SECONDS,
    canonicalPasskeyDeal,
} from '#lib/dealbond/passkey.js';
import { NATIVE_TOKEN_CONTRACT, getContractId } from './config.js';

export type RelayerValidation =
    | { ok: true; func: string; auth: string[] }
    | { ok: false; status: number; code: string; message: string };

function invalid(status: number, code: string, message: string): RelayerValidation {
    return { ok: false, status, code, message };
}

export function relayerConfiguredValue(
    apiKey: string | undefined,
    baseUrl: string | undefined,
): boolean {
    const key = apiKey?.trim() ?? '';
    const base = baseUrl?.trim() ?? '';
    return base.length > 0 && key.length > 0 && !key.startsWith('paste-your');
}

function authorizationAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
    const credentials = entry.credentials;
    if (
        credentials.type !== 'sorobanCredentialsAddressV2' &&
        credentials.type !== 'sorobanCredentialsAddress'
    ) {
        return null;
    }
    const addressCredentials =
        (
            credentials as unknown as {
                addressV2?: { address: xdr.ScAddress; signature: xdr.ScVal };
                address?: { address: xdr.ScAddress; signature: xdr.ScVal };
            }
        ).addressV2 ??
        (credentials as unknown as { address: { address: xdr.ScAddress; signature: xdr.ScVal } })
            .address;
    if (!addressCredentials?.address) return null;
    try {
        return Address.fromScAddress(addressCredentials.address).toString();
    } catch {
        return null;
    }
}

function authorizationSignaturePresent(entry: xdr.SorobanAuthorizationEntry): boolean {
    const credentials = entry.credentials;
    if (
        credentials.type !== 'sorobanCredentialsAddressV2' &&
        credentials.type !== 'sorobanCredentialsAddress'
    ) {
        return false;
    }
    const addressCredentials =
        (
            credentials as unknown as {
                addressV2?: { signature?: xdr.ScVal };
                address?: { signature?: xdr.ScVal };
            }
        ).addressV2 ?? (credentials as unknown as { address?: { signature?: xdr.ScVal } }).address;
    const signature = addressCredentials?.signature;
    if (!signature) return false;
    return signature.type !== 'scvVoid';
}

/**
 * Accepts only the demo's own passkey approval payload:
 * one `{ func, auth }` whose host function calls `open_deal` on the configured
 * DealBond contract with exactly the summary terms and whose two authorization
 * entries are signed and match the buyer and store of that call.
 */
export function validateRelayerPayload(
    body: unknown,
    nowSeconds = Math.floor(Date.now() / 1000),
): RelayerValidation {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return invalid(
            400,
            'INVALID_PAYLOAD_SHAPE',
            'This route accepts only one signed DealBond passkey approval payload with a contract function and its authorization entries.',
        );
    }
    const record = body as Record<string, unknown>;
    const keys = Object.keys(record);
    const allowed = keys.every((key) => key === 'func' || key === 'auth');
    if (
        !allowed ||
        typeof record.func !== 'string' ||
        record.func.length === 0 ||
        !Array.isArray(record.auth)
    ) {
        return invalid(
            400,
            'INVALID_PAYLOAD_SHAPE',
            'This route accepts only one signed DealBond passkey approval payload with a contract function and its authorization entries.',
        );
    }
    if (record.auth.length === 0) {
        return invalid(
            400,
            'UNSIGNED_PAYLOAD',
            'The approval payload has no signed authorization entries.',
        );
    }
    if (record.auth.some((entry) => typeof entry !== 'string' || entry.length === 0)) {
        return invalid(
            400,
            'INVALID_PAYLOAD_XDR',
            "The approval payload's authorization entries are not valid Stellar XDR.",
        );
    }

    let hostFunction: xdr.HostFunction;
    try {
        hostFunction = xdr.HostFunction.fromXdr(record.func, 'base64');
    } catch {
        return invalid(
            400,
            'INVALID_PAYLOAD_XDR',
            'The approval payload is not valid Stellar XDR.',
        );
    }
    if (hostFunction.type !== 'hostFunctionTypeInvokeContract') {
        return invalid(
            400,
            'INVALID_PAYLOAD_TARGET',
            'This route only accepts open_deal calls to the DealBond contract.',
        );
    }
    const invoke = hostFunction.invokeContract;
    let targetContract: string;
    try {
        targetContract = Address.fromScAddress(invoke.contractAddress).toString();
    } catch {
        return invalid(
            400,
            'INVALID_PAYLOAD_XDR',
            'The approval payload is not valid Stellar XDR.',
        );
    }
    if (invoke.functionName.toString() !== 'open_deal' || targetContract !== getContractId()) {
        return invalid(
            400,
            'INVALID_PAYLOAD_TARGET',
            'This route only accepts open_deal calls to the DealBond contract.',
        );
    }
    const args = invoke.args ?? [];
    if (args.length !== 7) {
        return invalid(
            400,
            'INVALID_PAYLOAD_TERMS',
            'The approval does not match the passkey deal summary: 10 XLM, 2 XLM store guarantee, 1-hour deadline, 2-minute inspection window and this contract.',
        );
    }

    let parsedArgs: {
        buyer: string;
        store: string;
        token: string;
        amount: bigint;
        deadline: bigint;
        inspectionWindow: bigint;
        dealHash: Uint8Array;
    };
    try {
        const nativeHash = scValToNative(args[6]);
        parsedArgs = {
            buyer: String(scValToNative(args[0])),
            store: String(scValToNative(args[1])),
            token: String(scValToNative(args[2])),
            amount: BigInt(scValToNative(args[3]) as bigint),
            deadline: BigInt(scValToNative(args[4]) as bigint),
            inspectionWindow: BigInt(scValToNative(args[5]) as bigint),
            dealHash:
                nativeHash instanceof Uint8Array
                    ? nativeHash
                    : Uint8Array.from(nativeHash as number[]),
        };
    } catch {
        return invalid(
            400,
            'INVALID_PAYLOAD_XDR',
            'The approval payload is not valid Stellar XDR.',
        );
    }
    const { buyer, store, token, amount, deadline, inspectionWindow, dealHash } = parsedArgs;
    if (!StrKey.isValidContract(buyer) || !StrKey.isValidEd25519PublicKey(store)) {
        return invalid(
            400,
            'INVALID_PAYLOAD_TERMS',
            'The approval does not match the passkey deal summary: 10 XLM, 2 XLM store guarantee, 1-hour deadline, 2-minute inspection window and this contract.',
        );
    }
    if (
        token !== NATIVE_TOKEN_CONTRACT ||
        amount !== PASSKEY_DEAL_AMOUNT_STROOPS ||
        inspectionWindow !== BigInt(PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS) ||
        deadline <= BigInt(nowSeconds) ||
        deadline > BigInt(nowSeconds + PASSKEY_DEAL_MAX_FUTURE_SECONDS) ||
        dealHash.length !== 32
    ) {
        return invalid(
            400,
            'INVALID_PAYLOAD_TERMS',
            'The approval does not match the passkey deal summary: 10 XLM, 2 XLM store guarantee, 1-hour deadline, 2-minute inspection window and this contract.',
        );
    }
    const canonical = canonicalPasskeyDeal({
        item: PASSKEY_DEAL_ITEM,
        amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
        guaranteeXlm: PASSKEY_DEAL_GUARANTEE_XLM,
        buyer,
        store,
        deadline: Number(deadline),
        inspectionWindowSeconds: Number(inspectionWindow),
        token,
    });
    const expectedHash = createHash('sha256').update(canonical, 'utf8').digest();
    if (!Buffer.from(dealHash).equals(expectedHash)) {
        return invalid(
            400,
            'INVALID_PAYLOAD_TERMS',
            'The approval does not match the passkey deal summary: 10 XLM, 2 XLM store guarantee, 1-hour deadline, 2-minute inspection window and this contract.',
        );
    }

    const funcArgsXdr = args.map((arg) => arg.toXdr('base64'));
    const addresses: string[] = [];
    for (const authText of record.auth as string[]) {
        let entry: xdr.SorobanAuthorizationEntry;
        try {
            entry = xdr.SorobanAuthorizationEntry.fromXdr(authText, 'base64');
        } catch {
            return invalid(
                400,
                'INVALID_PAYLOAD_XDR',
                "The approval payload's authorization entries are not valid Stellar XDR.",
            );
        }
        if (entry.credentials.type === 'sorobanCredentialsSourceAccount') {
            return invalid(
                400,
                'INVALID_PAYLOAD_AUTH',
                'Source-account authorization is not accepted on this route; use signed address authorization entries.',
            );
        }
        const address = authorizationAddress(entry);
        if (!address) {
            return invalid(
                400,
                'INVALID_PAYLOAD_AUTH',
                'The approval payload must carry exactly one signed authorization entry for the buyer passkey account and one for the store account, matching the open_deal call.',
            );
        }
        if (!authorizationSignaturePresent(entry)) {
            return invalid(
                400,
                'UNSIGNED_PAYLOAD',
                'The approval payload is not signed by both the buyer passkey and the store account.',
            );
        }
        const root = entry.rootInvocation;
        const rootFunction = root?.function;
        if (!rootFunction || rootFunction.type !== 'sorobanAuthorizedFunctionTypeContractFn') {
            return invalid(
                400,
                'INVALID_PAYLOAD_AUTH',
                'The approval payload must carry exactly one signed authorization entry for the buyer passkey account and one for the store account, matching the open_deal call.',
            );
        }
        const contractFn = rootFunction.contractFn;
        let entryContract: string;
        try {
            entryContract = Address.fromScAddress(contractFn.contractAddress).toString();
        } catch {
            return invalid(
                400,
                'INVALID_PAYLOAD_XDR',
                "The approval payload's authorization entries are not valid Stellar XDR.",
            );
        }
        const entryArgsXdr = (contractFn.args ?? []).map((arg) => arg.toXdr('base64'));
        if (
            entryContract !== targetContract ||
            contractFn.functionName.toString() !== 'open_deal' ||
            entryArgsXdr.length !== funcArgsXdr.length ||
            entryArgsXdr.some((value, index) => value !== funcArgsXdr[index])
        ) {
            return invalid(
                400,
                'INVALID_PAYLOAD_AUTH',
                'The approval payload authorizations do not match the open_deal call.',
            );
        }
        addresses.push(address);
    }
    if (
        addresses.length !== 2 ||
        !addresses.includes(buyer) ||
        !addresses.includes(store) ||
        addresses[0] === addresses[1]
    ) {
        return invalid(
            400,
            'INVALID_PAYLOAD_AUTH',
            'The approval payload must carry exactly one signed authorization entry for the buyer passkey account and one for the store account.',
        );
    }

    return { ok: true, func: record.func, auth: [...(record.auth as string[])] };
}

export function relayerUpstreamFailure(
    status: number,
    body: unknown,
): { status: number; code: string; message: string } {
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const raw =
        (typeof record.code === 'string' && record.code) ||
        (typeof record.errorCode === 'string' && record.errorCode) ||
        (typeof record.error === 'string' && record.error) ||
        '';
    const upstreamCode = raw.trim().toUpperCase();
    if (status === 401 || status === 403 || upstreamCode === 'UNAUTHORIZED') {
        return {
            status: 502,
            code: 'RELAYER_UNAUTHORIZED',
            message:
                "The server's relayer credentials were rejected by OpenZeppelin. Nothing was submitted.",
        };
    }
    if (status === 429 || upstreamCode === 'POOL_CAPACITY') {
        return {
            status: 503,
            code: 'RELAYER_BUSY',
            message:
                'The OpenZeppelin relayer is busy right now. Nothing was submitted; try again in a moment.',
        };
    }
    if (upstreamCode === 'INVALID_PARAMS' || upstreamCode === 'INVALID_XDR') {
        return {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer rejected the approval payload as invalid. Nothing was submitted.',
        };
    }
    if (upstreamCode === 'SIMULATION_FAILED') {
        return {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer could not simulate the approval, so it was not submitted.',
        };
    }
    if (upstreamCode === 'ONCHAIN_FAILED') {
        return {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer reported that the approval failed on-chain. No deal opened.',
        };
    }
    if (upstreamCode === 'INVALID_TIME_BOUNDS') {
        return {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer rejected the approval because its time bounds had expired. Nothing was submitted.',
        };
    }
    if (upstreamCode === 'FEE_LIMIT_EXCEEDED') {
        return {
            status: 502,
            code: 'RELAYER_REJECTED',
            message:
                'The OpenZeppelin relayer rejected the approval because the network fee exceeded its limit. Nothing was submitted.',
        };
    }
    if (status >= 500) {
        return {
            status: 502,
            code: 'RELAYER_UNAVAILABLE',
            message:
                'The OpenZeppelin relayer is unavailable right now. Nothing was submitted; try again in a moment.',
        };
    }
    return {
        status: 502,
        code: 'RELAYER_REJECTED',
        message: `The OpenZeppelin relayer rejected the approval (HTTP ${status}). Nothing was submitted.`,
    };
}
