import {
    Address,
    authorizeEntry,
    type Account,
    type Keypair,
    type Transaction,
    type xdr,
} from '@stellar/stellar-sdk';
import { Api } from '@stellar/stellar-sdk/rpc';

import {
    PASSKEY_DEAL_AMOUNT_XLM,
    PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS,
} from '#lib/dealbond/passkey.js';
import {
    PasskeyTestError,
    buildOpenDealTransaction,
    extractBuyerAuthEntry,
    simulationFailureMessage,
    simulationRequestFailureMessage,
} from '#lib/stellar/passkeyTest.js';

export class RelayerRequestError extends PasskeyTestError {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.name = 'RelayerRequestError';
        this.code = code;
    }
}

export type SignedPasskeyApprovalPayload = {
    func: string;
    auth: string[];
    signedEntryBytes: number;
};

function bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

function entryToBase64(entry: { toXdr: (format?: string) => Uint8Array | string }): string {
    const encoded = entry.toXdr('base64');
    if (typeof encoded === 'string') return encoded;
    return bytesToBase64(encoded);
}

type AddressCredentials = {
    address?: xdr.ScAddress;
    addressV2?: { address: xdr.ScAddress };
};

function authEntryAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
    const credentials = entry.credentials;
    if (credentials.type === 'sorobanCredentialsSourceAccount') return null;
    const withAddress = credentials as unknown as AddressCredentials;
    const scAddress = withAddress.addressV2?.address ?? withAddress.address;
    if (!scAddress) return null;
    try {
        return Address.fromScAddress(scAddress).toString();
    } catch {
        return null;
    }
}

export type BuildSignedPasskeyApprovalParams = {
    source: Account;
    buyerAddress: string;
    storeAddress: string;
    storeSigner: Keypair;
    tokenContractId: string;
    contractId: string;
    deadline: number;
    inspectionWindowSeconds?: number;
    dealHash: Uint8Array;
    networkPassphrase: string;
    contextRuleIds: number[];
    validUntilLedger: number;
    simulate: (transaction: Transaction) => Promise<Api.SimulateTransactionResponse>;
    signBuyerAuthEntry: (
        entry: xdr.SorobanAuthorizationEntry,
        options: { contextRuleIds: number[] },
    ) => Promise<{ toXdr: () => Uint8Array }>;
    onReadyToSign?: () => void;
    signStoreEntry?: (
        entry: xdr.SorobanAuthorizationEntry,
        signer: Keypair,
        validUntilLedger: number,
        networkPassphrase: string,
    ) => Promise<xdr.SorobanAuthorizationEntry>;
};

/**
 * Builds the open_deal transaction, simulates it, signs the buyer smart-account
 * entry with the passkey and signs the store account entry with the disposable
 * store keypair. Returns the signed `{func, auth}` payload for /api/send; the
 * transaction is only built and signed here, never submitted.
 * @throws {PasskeyTestError} when simulation or the required authorization entries fail.
 */
export async function buildSignedPasskeyApproval(
    params: BuildSignedPasskeyApprovalParams,
): Promise<SignedPasskeyApprovalPayload> {
    const inspectionWindowSeconds =
        params.inspectionWindowSeconds ?? PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS;
    const transaction = buildOpenDealTransaction({
        source: params.source,
        buyer: params.buyerAddress,
        store: params.storeAddress,
        token: params.tokenContractId,
        contractId: params.contractId,
        amountXlm: PASSKEY_DEAL_AMOUNT_XLM,
        deadline: params.deadline,
        inspectionWindowSeconds,
        dealHash: params.dealHash,
        networkPassphrase: params.networkPassphrase,
    });

    let simulation: Api.SimulateTransactionResponse;
    try {
        simulation = await params.simulate(transaction);
    } catch (err) {
        throw new PasskeyTestError(simulationRequestFailureMessage(err));
    }

    if (!Api.isSimulationSuccess(simulation) || !simulation.result) {
        throw new PasskeyTestError(simulationFailureMessage(simulation));
    }
    const buyerEntry = extractBuyerAuthEntry(simulation, params.buyerAddress);
    const authEntries = simulation.result.auth ?? [];
    const storeEntry = authEntries.find((entry) => authEntryAddress(entry) === params.storeAddress);
    if (!storeEntry) {
        throw new PasskeyTestError(
            `The simulation returned no authorization entry for the store account ${params.storeAddress}. Nothing was signed or submitted.`,
        );
    }
    const unexpected = authEntries.find((entry) => {
        const address = authEntryAddress(entry);
        return address !== params.buyerAddress && address !== params.storeAddress;
    });
    if (unexpected) {
        throw new PasskeyTestError(
            'The simulation returned an unexpected authorization entry. Nothing was signed or submitted.',
        );
    }

    params.onReadyToSign?.();
    const signedBuyer = await params.signBuyerAuthEntry(buyerEntry, {
        contextRuleIds: params.contextRuleIds,
    });
    const signStore =
        params.signStoreEntry ??
        (async (
            entry: xdr.SorobanAuthorizationEntry,
            signer: Keypair,
            validUntilLedger: number,
            networkPassphrase: string,
        ) =>
            (await authorizeEntry(
                entry as never,
                signer,
                validUntilLedger,
                networkPassphrase,
            )) as unknown as xdr.SorobanAuthorizationEntry);

    const signedStore = await signStore(
        storeEntry,
        params.storeSigner,
        params.validUntilLedger,
        params.networkPassphrase,
    );
    const signedByAddress = new Map<string, { toXdr: (format?: string) => Uint8Array | string }>([
        [params.buyerAddress, signedBuyer],
        [params.storeAddress, signedStore],
    ]);
    const signedEntries = authEntries.map((entry) => {
        const address = authEntryAddress(entry);
        if (!address || !signedByAddress.has(address)) {
            throw new PasskeyTestError(
                'The simulation returned an unexpected authorization entry. Nothing was signed or submitted.',
            );
        }
        return signedByAddress.get(address)!;
    });

    const operation = transaction.operations[0] as unknown as {
        func: { toXdr: (format: string) => string };
    };
    return {
        func: operation.func.toXdr('base64'),
        auth: signedEntries.map((entry) => entryToBase64(entry)),
        signedEntryBytes: signedBuyer.toXdr().length,
    };
}
