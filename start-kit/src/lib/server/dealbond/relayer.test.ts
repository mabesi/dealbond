import { createHash } from 'node:crypto';
import { Account, Address, Keypair, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';

import {
    PASSKEY_DEAL_AMOUNT_STROOPS,
    PASSKEY_DEAL_AMOUNT_XLM,
    PASSKEY_DEAL_GUARANTEE_XLM,
    PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
    PASSKEY_DEAL_ITEM,
    canonicalPasskeyDeal,
} from '#lib/dealbond/passkey.js';
import { buildOpenDealTransaction } from '#lib/stellar/passkeyTest.js';
import { getContractId } from './config.js';
import {
    relayerConfiguredValue,
    relayerUpstreamFailure,
    validateRelayerPayload,
} from './relayer.js';

const TOKEN = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const BUYER = TOKEN;
const SOURCE = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const PASS = 'Test SDF Network ; September 2015';

function makeArgs(params: {
    buyer: string;
    store: string;
    amount: bigint;
    deadline: number;
    window: number;
    dealHash: Uint8Array;
}) {
    return [
        new Address(params.buyer).toScVal(),
        new Address(params.store).toScVal(),
        new Address(TOKEN).toScVal(),
        nativeToScVal(params.amount, { type: 'i128' }),
        nativeToScVal(BigInt(params.deadline), { type: 'u64' }),
        nativeToScVal(BigInt(params.window), { type: 'u64' }),
        xdr.ScVal.scvBytes(params.dealHash),
    ];
}

function makeAuthEntry(
    contractId: string,
    args: xdr.ScVal[],
    address: string,
    signed: boolean,
): xdr.SorobanAuthorizationEntry {
    const contractFn = new xdr.InvokeContractArgs({
        contractAddress: new Address(contractId).toScAddress(),
        functionName: 'open_deal',
        args,
    });
    const fn = xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(contractFn);
    const invocation = new xdr.SorobanAuthorizedInvocation({
        function: fn,
        subInvocations: [],
    });
    const credentials = xdr.SorobanCredentials.sorobanCredentialsAddressV2(
        new xdr.SorobanAddressCredentials({
            address: new Address(address).toScAddress(),
            nonce: BigInt(1),
            signatureExpirationLedger: 1000,
            signature: signed
                ? xdr.ScVal.scvVec([xdr.ScVal.scvBytes(new Uint8Array([1, 2, 3]))])
                : xdr.ScVal.scvVoid(),
        }),
    );
    return new xdr.SorobanAuthorizationEntry({
        credentials,
        rootInvocation: invocation,
    });
}

function buildPayload(nowSeconds: number, overrides: { signed?: boolean } = {}) {
    const contractId = getContractId();
    const store = Keypair.random().publicKey();
    const deadline = nowSeconds + 3600;
    const canonical = canonicalPasskeyDeal({
        item: PASSKEY_DEAL_ITEM,
        amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
        guaranteeXlm: PASSKEY_DEAL_GUARANTEE_XLM,
        buyer: BUYER,
        store,
        deadline,
        inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
        token: TOKEN,
    });
    const dealHash = createHash('sha256').update(canonical, 'utf8').digest();
    const tx = buildOpenDealTransaction({
        source: new Account(SOURCE, '1'),
        buyer: BUYER,
        store,
        token: TOKEN,
        contractId,
        amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
        deadline,
        inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
        dealHash,
        networkPassphrase: PASS,
    });
    const op = tx.operations[0] as unknown as {
        func: { toXdr(format: string): string; invokeContract: { args: xdr.ScVal[] } };
    };
    const args = op.func.invokeContract.args;
    const signed = overrides.signed ?? true;
    const buyerEntry = makeAuthEntry(contractId, args, BUYER, signed);
    const storeEntry = makeAuthEntry(contractId, args, store, signed);
    return {
        payload: {
            func: op.func.toXdr('base64'),
            auth: [buyerEntry.toXdr('base64'), storeEntry.toXdr('base64')],
        },
        store,
        deadline,
        dealHash,
    };
}

describe('protected /api/send payload validation', () => {
    it('accepts the demo passkey approval payload for the current summary', () => {
        const now = Math.floor(Date.now() / 1000);
        const { payload } = buildPayload(now);
        const result = validateRelayerPayload(payload, now);
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.func).toBe(payload.func);
            expect(result.auth).toHaveLength(2);
        }
    });

    it('rejects foreign payload shapes and foreign targets', () => {
        const now = Math.floor(Date.now() / 1000);
        const { payload } = buildPayload(now);
        expect(validateRelayerPayload({ xdr: 'AAAA' }, now)).toMatchObject({
            ok: false,
            status: 400,
            code: 'INVALID_PAYLOAD_SHAPE',
        });
        expect(validateRelayerPayload({ ...payload, extra: true }, now)).toMatchObject({
            ok: false,
            code: 'INVALID_PAYLOAD_SHAPE',
        });
        expect(
            validateRelayerPayload({ func: 'not-valid-xdr', auth: payload.auth }, now),
        ).toMatchObject({
            ok: false,
            code: 'INVALID_PAYLOAD_XDR',
        });
        const foreignTx = buildOpenDealTransaction({
            source: new Account(SOURCE, '1'),
            buyer: BUYER,
            store: Keypair.random().publicKey(),
            token: TOKEN,
            contractId: TOKEN,
            amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
            deadline: now + 3600,
            inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
            dealHash: new Uint8Array(32),
            networkPassphrase: PASS,
        });
        const foreignFunc = (
            foreignTx.operations[0] as unknown as { func: { toXdr(format: string): string } }
        ).func.toXdr('base64');
        expect(
            validateRelayerPayload({ func: foreignFunc, auth: payload.auth }, now),
        ).toMatchObject({
            ok: false,
            code: 'INVALID_PAYLOAD_TARGET',
        });
    });

    it('rejects unsigned auth entries and payloads whose terms differ from the summary', () => {
        const now = Math.floor(Date.now() / 1000);
        const unsigned = buildPayload(now, { signed: false }).payload;
        expect(validateRelayerPayload(unsigned, now)).toMatchObject({
            ok: false,
            code: 'UNSIGNED_PAYLOAD',
        });
        const valid = buildPayload(now).payload;
        expect(validateRelayerPayload({ ...valid, auth: [] }, now)).toMatchObject({
            ok: false,
            code: 'UNSIGNED_PAYLOAD',
        });
        // A summary hash that does not match the terms is rejected.
        const wrongHash = buildPayload(now);
        wrongHash.payload.auth = wrongHash.payload.auth.map((a) => a);
        const contractId = getContractId();
        const args = makeArgs({
            buyer: BUYER,
            store: wrongHash.store,
            amount: PASSKEY_DEAL_AMOUNT_STROOPS,
            deadline: wrongHash.deadline,
            window: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
            dealHash: new Uint8Array(32).fill(9),
        });
        const fakeUnsigned = makeAuthEntry(contractId, args, BUYER, true).toXdr('base64');
        const funcWithWrongHash = (
            buildOpenDealTransaction({
                source: new Account(SOURCE, '1'),
                buyer: BUYER,
                store: wrongHash.store,
                token: TOKEN,
                contractId,
                amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
                deadline: wrongHash.deadline,
                inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
                dealHash: new Uint8Array(32).fill(9),
                networkPassphrase: PASS,
            }).operations[0] as unknown as { func: { toXdr(format: string): string } }
        ).func.toXdr('base64');
        expect(
            validateRelayerPayload(
                { func: funcWithWrongHash, auth: [fakeUnsigned, fakeUnsigned] },
                now,
            ),
        ).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD_TERMS' });
        // Expired deadline and wrong amount/window are rejected too.
        const expired = buildPayload(now - 7200);
        expect(validateRelayerPayload(expired.payload, now)).toMatchObject({
            ok: false,
            code: 'INVALID_PAYLOAD_TERMS',
        });
    });

    it('rejects authorization entries for the wrong accounts or wrong call', () => {
        const now = Math.floor(Date.now() / 1000);
        const { payload, store } = buildPayload(now);
        const contractId = getContractId();
        const op = (
            buildOpenDealTransaction({
                source: new Account(SOURCE, '1'),
                buyer: BUYER,
                store,
                token: TOKEN,
                contractId,
                amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
                deadline: now + 3600,
                inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
                dealHash: new Uint8Array(32),
                networkPassphrase: PASS,
            }).operations[0] as unknown as { func: { invokeContract: { args: xdr.ScVal[] } } }
        ).func.invokeContract.args;
        const wrongStore = makeAuthEntry(contractId, op, Keypair.random().publicKey(), true);
        expect(
            validateRelayerPayload(
                { func: payload.func, auth: [payload.auth[0], wrongStore.toXdr('base64')] },
                now,
            ),
        ).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD_AUTH' });
        const duplicateBuyer = makeAuthEntry(contractId, op, BUYER, true);
        expect(
            validateRelayerPayload(
                { func: payload.func, auth: [payload.auth[0], duplicateBuyer.toXdr('base64')] },
                now,
            ),
        ).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD_AUTH' });
        const sourceCreds = new xdr.SorobanAuthorizationEntry({
            credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
            rootInvocation: new xdr.SorobanAuthorizedInvocation({
                function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
                    new xdr.InvokeContractArgs({
                        contractAddress: new Address(contractId).toScAddress(),
                        functionName: 'open_deal',
                        args: op,
                    }),
                ),
                subInvocations: [],
            }),
        });
        expect(
            validateRelayerPayload(
                { func: payload.func, auth: [sourceCreds.toXdr('base64'), payload.auth[1]] },
                now,
            ),
        ).toMatchObject({ ok: false, code: 'INVALID_PAYLOAD_AUTH' });
    });
});

describe('relayer configuration and upstream errors', () => {
    it('only treats a non-placeholder key and base URL as configured', () => {
        expect(relayerConfiguredValue(undefined, 'https://relayer')).toBe(false);
        expect(relayerConfiguredValue('', 'https://relayer')).toBe(false);
        expect(relayerConfiguredValue('paste-your-key-here', 'https://relayer')).toBe(false);
        expect(relayerConfiguredValue('dbk_test', '')).toBe(false);
        expect(relayerConfiguredValue('dbk_test', 'https://relayer')).toBe(true);
    });

    it('maps upstream relayer errors to exact plain messages', () => {
        expect(relayerUpstreamFailure(401, {})).toMatchObject({
            code: 'RELAYER_UNAUTHORIZED',
        });
        expect(relayerUpstreamFailure(429, { error: 'POOL_CAPACITY' })).toMatchObject({
            status: 503,
            code: 'RELAYER_BUSY',
        });
        expect(relayerUpstreamFailure(400, { error: 'SIMULATION_FAILED' })).toMatchObject({
            code: 'RELAYER_REJECTED',
        });
        expect(relayerUpstreamFailure(400, { error: 'SIMULATION_FAILED' }).message).toContain(
            'could not simulate',
        );
        expect(relayerUpstreamFailure(500, {})).toMatchObject({
            code: 'RELAYER_UNAVAILABLE',
        });
        expect(relayerUpstreamFailure(400, { error: 'SOMETHING_ELSE' }).message).toContain(
            'HTTP 400',
        );
    });
});
