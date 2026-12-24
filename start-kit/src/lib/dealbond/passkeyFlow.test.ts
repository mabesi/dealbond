import { createHash } from 'node:crypto';
import { Account, Address, Keypair, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';

import {
    PASSKEY_DEAL_AMOUNT_STROOPS,
    PASSKEY_DEAL_AMOUNT_XLM,
    PASSKEY_DEAL_DEADLINE_SECONDS,
    PASSKEY_DEAL_GUARANTEE_XLM,
    PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
    PASSKEY_DEAL_ITEM,
    canonicalPasskeyDeal,
} from '#lib/dealbond/passkey.js';
import { buildSignedPasskeyApproval } from '#lib/dealbond/passkeyFlow.js';
import { translatePasskeyMessage, translateRelayerError } from '#lib/i18n/passkey.js';
import { buildOpenDealTransaction, simulationFailureMessage } from '#lib/stellar/passkeyTest.js';
import { validateRelayerPayload } from '#lib/server/dealbond/relayer.js';
import { getContractId } from '#lib/server/dealbond/config.js';

const TOKEN = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const BUYER = TOKEN;
const SOURCE = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const PASS = 'Test SDF Network ; September 2015';

function makeEntry(
    contractId: string,
    args: xdr.ScVal[],
    address: string,
): xdr.SorobanAuthorizationEntry {
    const contractFn = new xdr.InvokeContractArgs({
        contractAddress: new Address(contractId).toScAddress(),
        functionName: 'open_deal',
        args,
    });
    const fn = xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(contractFn);
    const invocation = new xdr.SorobanAuthorizedInvocation({ function: fn, subInvocations: [] });
    const credentials = xdr.SorobanCredentials.sorobanCredentialsAddressV2(
        new xdr.SorobanAddressCredentials({
            address: new Address(address).toScAddress(),
            nonce: BigInt(1),
            signatureExpirationLedger: 0,
            signature: xdr.ScVal.scvVoid(),
        }),
    );
    return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation: invocation });
}

function setup() {
    const contractId = getContractId();
    const store = Keypair.random();
    const deadline = Math.floor(Date.now() / 1000) + PASSKEY_DEAL_DEADLINE_SECONDS;
    const dealHash = new Uint8Array(32).fill(5);
    // The test helper needs the same args for entries; build them directly.
    const args = [
        new Address(BUYER).toScVal(),
        new Address(store.publicKey()).toScVal(),
        new Address(TOKEN).toScVal(),
        xdr.ScVal.scvI128(
            new xdr.Int128Parts({
                hi: xdr.Int64.fromString('0'),
                lo: xdr.Uint64.fromString(String(PASSKEY_DEAL_AMOUNT_STROOPS)),
            }),
        ),
        xdr.ScVal.scvU64(xdr.Uint64.fromString(String(deadline))),
        xdr.ScVal.scvU64(xdr.Uint64.fromString(String(PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS))),
        xdr.ScVal.scvBytes(dealHash),
    ];
    const buyerEntry = makeEntry(contractId, args, BUYER);
    const storeEntry = makeEntry(contractId, args, store.publicKey());
    return { contractId, store, deadline, dealHash, args, buyerEntry, storeEntry };
}

describe('passkey approval payload build', () => {
    it('simulates, signs buyer and store entries, preserves order and never submits', async () => {
        const { contractId, store, deadline, dealHash, buyerEntry, storeEntry } = setup();
        let passes = 0;
        let seenTransaction: unknown = null;
        let buyerOptions: unknown = null;
        let buyerEntrySeen: unknown = null;
        let storeCalled = false;
        const buyerSignature = { toXdr: () => new Uint8Array(117) };
        const signedStore = makeEntry(
            contractId,
            (storeEntry.rootInvocation.function as never as { contractFn: { args: xdr.ScVal[] } })
                .contractFn.args,
            store.publicKey(),
        );
        const payload = await buildSignedPasskeyApproval({
            source: new Account(SOURCE, '1'),
            buyerAddress: BUYER,
            storeAddress: store.publicKey(),
            storeSigner: store,
            tokenContractId: TOKEN,
            contractId,
            deadline,
            dealHash,
            networkPassphrase: PASS,
            contextRuleIds: [0],
            validUntilLedger: 1234,
            simulate: async (tx) => {
                seenTransaction = tx;
                return {
                    _parsed: true,
                    id: 'sim',
                    latestLedger: 1,
                    events: [],
                    minResourceFee: '1',
                    transactionData: {},
                    result: { auth: [storeEntry, buyerEntry], retval: undefined },
                } as never;
            },
            signBuyerAuthEntry: async (entry, options) => {
                buyerEntrySeen = entry;
                buyerOptions = options;
                return buyerSignature;
            },
            onReadyToSign: () => {
                passes += 1;
                expect(buyerEntrySeen).toBeNull();
            },
            signStoreEntry: async (entry, signer, validUntil, passphrase) => {
                storeCalled = true;
                expect(entry).toBe(storeEntry);
                expect(signer).toBe(store);
                expect(validUntil).toBe(1234);
                expect(passphrase).toBe(PASS);
                return signedStore;
            },
        });
        expect(seenTransaction).not.toBeNull();
        expect(passes).toBe(1);
        expect(storeCalled).toBe(true);
        expect(buyerEntrySeen).toBe(buyerEntry);
        expect(buyerOptions).toEqual({ contextRuleIds: [0] });
        expect(payload.signedEntryBytes).toBe(117);
        expect(payload.auth).toHaveLength(2);
        expect(payload.auth[0]).toBe(signedStore.toXdr('base64'));
        expect(payload.auth[1]).toBe(btoa(String.fromCharCode(...new Uint8Array(117))));

        const hostFunction = xdr.HostFunction.fromXdr(payload.func, 'base64');
        expect(hostFunction.type).toBe('hostFunctionTypeInvokeContract');
        const invoke = (
            hostFunction as unknown as {
                invokeContract: { functionName: { toString(): string }; args: unknown[] };
            }
        ).invokeContract;
        expect(invoke.functionName.toString()).toBe('open_deal');
        expect(invoke.args).toHaveLength(7);
    });

    it('produces a payload accepted by the protected /api/send validator for the shown summary', async () => {
        const contractId = getContractId();
        const store = Keypair.random();
        const now = Math.floor(Date.now() / 1000);
        const deadline = now + PASSKEY_DEAL_DEADLINE_SECONDS;
        const canonical = canonicalPasskeyDeal({
            item: PASSKEY_DEAL_ITEM,
            amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
            guaranteeXlm: PASSKEY_DEAL_GUARANTEE_XLM,
            buyer: BUYER,
            store: store.publicKey(),
            deadline,
            inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
            token: TOKEN,
        });
        const dealHash = new Uint8Array(createHash('sha256').update(canonical, 'utf8').digest());
        const source = new Account(SOURCE, '1');
        const tx = buildOpenDealTransaction({
            source,
            buyer: BUYER,
            store: store.publicKey(),
            token: TOKEN,
            contractId,
            amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
            deadline,
            inspectionWindowSeconds: PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
            dealHash,
            networkPassphrase: PASS,
        });
        const args = (
            tx.operations[0] as unknown as {
                func: { invokeContract: { args: xdr.ScVal[] } };
            }
        ).func.invokeContract.args;
        const buyerUnsigned = makeEntry(contractId, args, BUYER);
        const storeUnsigned = makeEntry(contractId, args, store.publicKey());
        const buyerSigned = makeEntry(contractId, args, BUYER);
        // Give the buyer entry a non-void signature; the real passkey path
        // produces the same shape through SmartAccountKit.
        (
            buyerSigned.credentials as unknown as { addressV2: { signature: xdr.ScVal } }
        ).addressV2.signature = xdr.ScVal.scvVec([xdr.ScVal.scvBytes(new Uint8Array([7, 8, 9]))]);
        const payload = await buildSignedPasskeyApproval({
            source,
            buyerAddress: BUYER,
            storeAddress: store.publicKey(),
            storeSigner: store,
            tokenContractId: TOKEN,
            contractId,
            deadline,
            dealHash,
            networkPassphrase: PASS,
            contextRuleIds: [0],
            validUntilLedger: 1234,
            simulate: async () =>
                ({
                    _parsed: true,
                    id: 'sim',
                    latestLedger: 1,
                    events: [],
                    minResourceFee: '1',
                    transactionData: {},
                    result: { auth: [buyerUnsigned, storeUnsigned], retval: undefined },
                }) as never,
            signBuyerAuthEntry: async () => buyerSigned as never,
        });
        const validation = validateRelayerPayload({ func: payload.func, auth: payload.auth }, now);
        expect(validation).toMatchObject({ ok: true });
    });

    it('reports an exact error when the store auth entry or a simulated result is missing', async () => {
        const { contractId, store, deadline, dealHash, buyerEntry } = setup();
        await expect(
            buildSignedPasskeyApproval({
                source: new Account(SOURCE, '1'),
                buyerAddress: BUYER,
                storeAddress: store.publicKey(),
                storeSigner: store,
                tokenContractId: TOKEN,
                contractId,
                deadline,
                dealHash,
                networkPassphrase: PASS,
                contextRuleIds: [0],
                validUntilLedger: 1234,
                simulate: async () =>
                    ({
                        _parsed: true,
                        id: 'sim',
                        latestLedger: 1,
                        events: [],
                        minResourceFee: '1',
                        transactionData: {},
                        result: { auth: [buyerEntry], retval: undefined },
                    }) as never,
                signBuyerAuthEntry: async () => ({ toXdr: () => new Uint8Array(1) }),
            }),
        ).rejects.toThrowError(/no authorization entry for the store account/);

        await expect(
            buildSignedPasskeyApproval({
                source: new Account(SOURCE, '1'),
                buyerAddress: BUYER,
                storeAddress: store.publicKey(),
                storeSigner: store,
                tokenContractId: TOKEN,
                contractId,
                deadline,
                dealHash,
                networkPassphrase: PASS,
                contextRuleIds: [0],
                validUntilLedger: 1234,
                simulate: async () =>
                    ({
                        error: 'HostError: Error(Contract, #10)',
                        _parsed: true,
                        id: 'sim',
                        latestLedger: 1,
                        events: [],
                    }) as never,
                signBuyerAuthEntry: async () => ({ toXdr: () => new Uint8Array(1) }),
            }),
        ).rejects.toThrowError(/inspection window is not valid/);
    });
});

describe('passkey Portuguese messages', () => {
    it('translates passkey and relayer errors in plain Portuguese', () => {
        expect(
            translatePasskeyMessage(
                'Passkey prompt cancelled. The approval was not signed and nothing was submitted.',
            ),
        ).toBe('Prompt de passkey cancelado. A aprovação não foi assinada e nada foi enviado.');
        expect(
            translateRelayerError(
                'RELAYER_NOT_CONFIGURED',
                'The relayer is not configured on this server, so nothing was submitted.',
            ),
        ).toBe('A relayer não está configurada neste servidor, então nada foi enviado.');
        expect(
            translatePasskeyMessage(
                'The contract rejected the simulation because the inspection window is not valid. Nothing was signed or submitted.',
            ),
        ).toContain('a janela de inspeção não é válida');
        expect(
            simulationFailureMessage({ error: 'HostError: Error(Auth, InvalidAction)' }),
        ).not.toContain('{');
    });
});
