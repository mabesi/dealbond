// Regression tests for the passkey test page helpers (DB-013). These run
// without a browser or network: the transaction shape, simulation response
// handling and plain-language error mapping are all deterministic.
import { Account, Address, scValToNative } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';

import {
    PasskeyTestError,
    buildOpenDealTransaction,
    cancelledMessage,
    deploymentFailureMessage,
    describePasskeyTestError,
    extractBuyerAuthEntry,
    resolveContextRuleIds,
    simulateAndSignApproval,
    simulationFailureMessage,
    simulationRequestFailureMessage,
} from '#lib/stellar/passkeyTest.js';

const BUYER = 'CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC';
const STORE = 'GA2N2U6BY466RLFXAAWD7QJY2P2VCE7YQC335UXLVEYHFIYN6PVRWBAY';
const TOKEN = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const CONTRACT = 'CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC';
const SOURCE = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const PASS = 'Test SDF Network ; September 2015';

function sourceAccount() {
    return new Account(SOURCE, '1');
}

function fakeBuyerEntry() {
    return {
        credentials: {
            type: 'sorobanCredentialsAddressV2',
            addressV2: { address: new Address(BUYER).toScAddress() },
        },
    };
}

describe('open_deal transaction', () => {
    it('builds all seven contract arguments, including the inspection window', () => {
        const tx = buildOpenDealTransaction({
            source: sourceAccount(),
            buyer: BUYER,
            store: STORE,
            token: TOKEN,
            contractId: CONTRACT,
            amountXlm: 10,
            deadline: 123456,
            inspectionWindowSeconds: 120,
            dealHash: new Uint8Array(32).fill(7),
            networkPassphrase: PASS,
        });
        const op = tx.operations[0] as unknown as {
            type: string;
            func: {
                invokeContract: {
                    functionName: { toString(): string };
                    args: Array<Record<string, unknown>>;
                };
            };
        };
        expect(op.type).toBe('invokeHostFunction');
        expect(op.func.invokeContract.functionName.toString()).toBe('open_deal');
        const args = op.func.invokeContract.args;
        expect(args).toHaveLength(7);
        expect(args.map((arg) => arg.type)).toEqual([
            'scvAddress',
            'scvAddress',
            'scvAddress',
            'scvI128',
            'scvU64',
            'scvU64',
            'scvBytes',
        ]);
        expect(Address.fromScAddress(args[0].address as never).toString()).toBe(BUYER);
        expect(Address.fromScAddress(args[1].address as never).toString()).toBe(STORE);
        expect(Address.fromScAddress(args[2].address as never).toString()).toBe(TOKEN);
        expect(scValToNative(args[3] as never)).toBe(100000000n);
        expect(scValToNative(args[4] as never)).toBe(123456n);
        expect(scValToNative(args[5] as never)).toBe(120n);
        expect((scValToNative(args[6] as never) as Uint8Array).length).toBe(32);
    });
});

describe('simulation and signing', () => {
    it('passes with the disposable account and reaches the signing prompt without submitting', async () => {
        const txDeadline = 123456;
        const simulation = {
            _parsed: true,
            id: 'sim-1',
            latestLedger: 1,
            events: [],
            minResourceFee: '1',
            transactionData: {},
            result: {
                auth: [fakeBuyerEntry()],
                retval: undefined,
            },
        };
        let seenTransaction: unknown = null;
        let seenEntry: unknown = null;
        let seenOptions: unknown = null;
        let readyCalled = false;
        const result = await simulateAndSignApproval({
            source: sourceAccount(),
            buyerAddress: BUYER,
            storeAddress: STORE,
            tokenContractId: TOKEN,
            contractId: CONTRACT,
            amountXlm: 10,
            deadline: txDeadline,
            inspectionWindowSeconds: 120,
            dealHash: new Uint8Array(32).fill(3),
            networkPassphrase: PASS,
            contextRuleIds: [0],
            simulate: async (tx) => {
                seenTransaction = tx;
                return simulation as never;
            },
            signAuthEntry: async (entry, options) => {
                seenEntry = entry;
                seenOptions = options;
                return { toXdr: () => new Uint8Array(117) };
            },
            onReadyToSign: () => {
                readyCalled = true;
                expect(seenEntry).toBeNull();
            },
        });
        expect(seenTransaction).not.toBeNull();
        expect(readyCalled).toBe(true);
        expect(seenEntry).not.toBeNull();
        expect(seenOptions).toEqual({ contextRuleIds: [0] });
        expect(result.signedEntryBytes).toBe(117);
    });

    it('uses the stored context rule id, falling back to the default rule 0', () => {
        expect(
            resolveContextRuleIds(
                [{ credentialId: 'cred-1', contractId: BUYER, contextRuleId: 2 }],
                'cred-1',
                BUYER,
            ),
        ).toEqual([2]);
        expect(resolveContextRuleIds([], 'cred-1', BUYER)).toEqual([0]);
    });

    it('requires a buyer authorization entry in the simulation result', () => {
        const simulation = {
            _parsed: true,
            id: 'sim-1',
            latestLedger: 1,
            events: [],
            minResourceFee: '1',
            transactionData: {},
            result: { auth: [], retval: undefined },
        };
        expect(() => extractBuyerAuthEntry(simulation as never, BUYER)).toThrowError(
            /no authorization entry for the buyer smart account/,
        );
    });

    it('turns a failed simulation into an exact plain message, never raw JSON', () => {
        const failed = {
            error: 'HostError: Error(Contract, #10)',
            events: [],
            _parsed: true,
            id: 'sim-2',
            latestLedger: 1,
        };
        const message = simulationFailureMessage(failed);
        expect(message).toContain('inspection window is not valid');
        expect(message).not.toContain('{');
        expect(message).not.toContain('HostError');
        expect(
            simulationFailureMessage({ error: 'HostError: Error(Auth, InvalidAction)' }),
        ).toContain('authorization check');
        expect(simulationRequestFailureMessage(new Error('fetch failed'))).toContain(
            'Could not reach Stellar testnet',
        );
    });
});

describe('exact page errors', () => {
    it('reads cancellation as cancellation for each action', () => {
        const cancelled = new DOMException('The operation was aborted.', 'NotAllowedError');
        expect(describePasskeyTestError(cancelled, 'create')).toBe(cancelledMessage('create'));
        expect(describePasskeyTestError(cancelled, 'create')).toBe(
            'Passkey prompt cancelled. No account was created and nothing was deployed.',
        );
        expect(describePasskeyTestError(cancelled, 'login')).toBe(
            'Passkey prompt cancelled. You are still logged out.',
        );
        expect(describePasskeyTestError(cancelled, 'sign')).toBe(
            'Passkey prompt cancelled. The approval was not signed and nothing was submitted.',
        );
        const wrapped = new Error('wrapped', {
            cause: new DOMException('aborted', 'AbortError'),
        });
        expect(describePasskeyTestError(wrapped, 'sign')).toBe(cancelledMessage('sign'));
    });

    it('explains unsupported browsers and kit failures in plain words', () => {
        const unsupported = describePasskeyTestError(
            new DOMException('not supported', 'NotSupportedError'),
            'create',
        );
        expect(unsupported).toContain('Chrome');
        expect(unsupported).toContain('device passkey or QR code');
        expect(unsupported).toContain('physical security key');
        expect(
            describePasskeyTestError({ name: 'WalletOwnershipError', code: 2006 }, 'login'),
        ).toBe('This passkey is not a signer on the connected smart account.');
        expect(
            describePasskeyTestError({ name: 'WalletNotConnectedError', code: 2001 }, 'sign'),
        ).toBe(
            'No smart account is connected. Create the disposable account first or log back in.',
        );
        expect(
            describePasskeyTestError(
                {
                    name: 'ValidationError',
                    code: 7003,
                    message:
                        'contextRuleIds are required from the caller to sign smart account auth entries',
                },
                'sign',
            ),
        ).toBe('The signing request did not include the smart account context rule ID.');
    });

    it('keeps already-plain errors intact and never prefixes raw class names', () => {
        const exact = new PasskeyTestError(
            'Friendbot answered HTTP 500 while funding the disposable deployer. The smart account was not created.',
        );
        expect(describePasskeyTestError(exact, 'create')).toBe(exact.message);
        expect(describePasskeyTestError(new TypeError('boom'), 'sign')).toBe('boom');
        expect(
            describePasskeyTestError({ name: 'WalletProvenanceError', code: 2005 }, 'login'),
        ).toBe('The smart account creation could not be verified on Stellar testnet.');
        expect(deploymentFailureMessage(new Error('contract rejected deployment'))).toBe(
            'The smart account deployment failed on Stellar testnet: contract rejected deployment',
        );
        expect(deploymentFailureMessage(undefined)).toContain('without an error detail');
    });
});
