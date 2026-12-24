import {
    Account,
    Address,
    BASE_FEE,
    Contract,
    TransactionBuilder,
    nativeToScVal,
    xdr,
    type Transaction,
} from '@stellar/stellar-sdk';
import { Api } from '@stellar/stellar-sdk/rpc';

export const PASSKEY_TEST_ITEM = 'Tactile mechanical keyboard';
export const PASSKEY_TEST_AMOUNT_XLM = 10;
export const PASSKEY_TEST_GUARANTEE_XLM = 2;
export const PASSKEY_TEST_INSPECTION_WINDOW_SECONDS = 120;
export const PASSKEY_TEST_DEADLINE_SECONDS = 3600;

export type PasskeyTestAction = 'create' | 'login' | 'logout' | 'sign';

/** A failure whose message is already exact, plain English for the page. */
export class PasskeyTestError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PasskeyTestError';
    }
}

type ErrorLike = {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    cause?: unknown;
    contractErrorName?: unknown;
};

function asErrorLike(err: unknown): ErrorLike | null {
    return typeof err === 'object' && err !== null ? (err as ErrorLike) : null;
}

function errorName(err: unknown): string {
    const name = asErrorLike(err)?.name;
    return typeof name === 'string' ? name : '';
}

function errorCode(err: unknown): number | null {
    const code = asErrorLike(err)?.code;
    return typeof code === 'number' ? code : null;
}

function errorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    if (typeof err === 'string') return err;
    const message = asErrorLike(err)?.message;
    return typeof message === 'string' ? message : '';
}

export function isPasskeyCancellation(err: unknown): boolean {
    const names = ['NotAllowedError', 'AbortError'];
    const name = errorName(err);
    if (names.includes(name)) return true;
    if (errorCode(err) === 4004) return true;
    const cause = asErrorLike(err)?.cause;
    if (cause) {
        if (names.includes(errorName(cause))) return true;
        if (errorCode(cause) === 4004) return true;
    }
    return false;
}

export function cancelledMessage(action: PasskeyTestAction): string {
    if (action === 'create') {
        return 'Passkey prompt cancelled. No account was created and nothing was deployed.';
    }
    if (action === 'login') {
        return 'Passkey prompt cancelled. You are still logged out.';
    }
    if (action === 'sign') {
        return 'Passkey prompt cancelled. The approval was not signed and nothing was submitted.';
    }
    return 'Passkey prompt cancelled. Nothing was changed.';
}

function timedOutMessage(action: PasskeyTestAction): string {
    if (action === 'create') {
        return 'The passkey prompt timed out. No account was created and nothing was deployed.';
    }
    if (action === 'login') return 'The passkey prompt timed out. You are still logged out.';
    if (action === 'sign') {
        return 'The passkey prompt timed out. The approval was not signed and nothing was submitted.';
    }
    return 'The passkey prompt timed out. Nothing was changed.';
}

/**
 * Turns any failure on the passkey test page into one plain, exact
 * sentence. Cancellation always reads as cancellation.
 */
export function describePasskeyTestError(err: unknown, action: PasskeyTestAction): string {
    if (err instanceof PasskeyTestError) return err.message;
    if (isPasskeyCancellation(err)) return cancelledMessage(action);

    const name = errorName(err);
    const code = errorCode(err);
    const cause = asErrorLike(err)?.cause;
    const causeName = errorName(cause);
    const causeMessage = errorMessage(cause);
    const message = errorMessage(err).trim();

    if (name === 'TimeoutError' || causeName === 'TimeoutError') {
        return timedOutMessage(action);
    }
    if (name === 'NotSupportedError' || code === 4003) {
        return 'This browser does not support this passkey method. Use Chrome for a device passkey or QR code, or connect a physical security key.';
    }
    if (name === 'InvalidStateError') {
        return 'This device already has a passkey for this test. Use "Log back in with passkey" or choose a different passkey name.';
    }
    if (name === 'SecurityError') {
        return 'The browser blocked the passkey prompt on this address. Open the test page at http://localhost:5173/passkey-test.';
    }
    if (name === 'ConstraintError') {
        return 'The authenticator could not create the passkey with the requested settings.';
    }
    if (name === 'WebAuthnError' || code === 4001 || code === 4002) {
        if (
            causeName === 'NotSupportedError' ||
            causeName === 'InvalidStateError' ||
            causeName === 'SecurityError'
        ) {
            return describePasskeyTestError(cause, action);
        }
        if (causeMessage) return `The passkey request failed: ${causeMessage}`;
        return 'The passkey request failed before the device could complete it.';
    }
    if (name === 'WalletNotConnectedError' || code === 2001) {
        return 'No smart account is connected. Create the disposable account first or log back in.';
    }
    if (name === 'WalletAmbiguousError' || code === 2007) {
        return 'This passkey belongs to more than one smart account, so this test cannot choose one automatically.';
    }
    if (name === 'WalletOwnershipError' || code === 2006) {
        return 'This passkey is not a signer on the connected smart account.';
    }
    if (name === 'WalletProvenanceError' || code === 2005) {
        return 'The smart account creation could not be verified on Stellar testnet.';
    }
    if (name === 'WalletCodeNotAcceptedError' || code === 2004) {
        return 'The smart account runs contract code this test does not accept.';
    }
    if (name === 'CredentialNotFoundError' || code === 3001) {
        return 'No passkey credential was found for this smart account.';
    }
    if (name === 'SignerNotFoundError' || code === 6001) {
        return 'The passkey is not a signer on this smart account.';
    }
    if (name === 'AuthDigestSchemeError' || code === 2008) {
        return 'This test cannot sign for this smart account contract version.';
    }
    if (name === 'ContractError') {
        const contractName = asErrorLike(err)?.contractErrorName;
        return typeof contractName === 'string' && contractName.length > 0
            ? `The smart account contract rejected the action (${contractName}).`
            : 'The smart account contract rejected the action.';
    }
    if (name === 'ValidationError' || (code !== null && code >= 7001 && code <= 7003)) {
        if (message === 'The authorization entry is not for the connected smart account') {
            return 'The authorization entry does not belong to the connected smart account.';
        }
        if (
            message ===
            'contextRuleIds are required from the caller to sign smart account auth entries'
        ) {
            return 'The signing request did not include the smart account context rule ID.';
        }
        if (message === 'A credential ID is required to sign smart account auth entries') {
            return 'No passkey credential is selected for signing.';
        }
        if (message === 'Existing auth payload uses different context rule IDs') {
            return 'The authorization entry was already signed with a different context rule ID.';
        }
        if (
            message ===
            'ADDRESS_WITH_DELEGATES auth entries are not supported by WebAuthn signing yet'
        ) {
            return 'This authorization entry type is not supported by passkey signing.';
        }
        if (message.startsWith('No signer found for credential ID')) {
            return 'The passkey is not a signer on this smart account.';
        }
        if (message) return message;
    }
    if (name === 'SimulationError') {
        if (message) return `The smart account simulation failed: ${message}`;
        return 'The smart account simulation failed before anything was submitted.';
    }
    if (name === 'SubmissionError') {
        return message
            ? `The transaction was not submitted: ${message}`
            : 'The transaction was not submitted.';
    }
    if (message) return message;
    if (name) return `The action failed (${name}).`;
    return 'The action failed without an error message.';
}

const CONTRACT_ERROR_PLAIN: Record<number, string> = {
    1: 'the deal amount is not valid',
    2: 'the delivery deadline is not valid because it is not in the future',
    3: 'the deal was not found on Stellar testnet',
    4: 'the deal is already closed',
    5: 'the delivery deadline has already passed',
    6: 'the delivery deadline has not passed yet',
    7: 'the store has not recorded a signed receipt yet',
    8: 'the store has already recorded a receipt',
    9: 'the delivery receipt is not valid',
    10: 'the inspection window is not valid',
    11: 'the inspection window is still open',
    12: 'the inspection window has already ended',
    13: 'the buyer refund is blocked because the store delivered on time',
    14: 'the inspection release is not available without a timely receipt',
    15: 'the delivery is already contested',
    16: 'there is no open contest for this deal',
    17: 'the inspection window has ended, so the delivery can no longer be contested',
    18: 'a timely delivery receipt is required before contesting',
    19: 'the split must keep the buyer share between 0% and 100%',
    20: 'the split proposal was replaced by a newer one',
    21: 'the side that proposed the split cannot accept its own proposal',
    22: 'the delivery is contested, so automatic outcomes are frozen',
    23: 'the contest reason is not valid',
    24: 'only the buyer or the store of this deal can do that',
    25: 'no split has been proposed yet',
};

function simulationErrorText(simulation: unknown): string {
    if (typeof simulation !== 'object' || simulation === null) return '';
    const record = simulation as Record<string, unknown>;
    if (typeof record.error === 'string') return record.error;
    if (record.error && typeof record.error === 'object') {
        const nested = record.error as Record<string, unknown>;
        if (typeof nested.message === 'string') return nested.message;
    }
    return '';
}

/**
 * Plain-language explanation of a failed Soroban simulation. Never returns
 * raw simulation JSON.
 */
export function simulationFailureMessage(simulation: unknown): string {
    const raw = simulationErrorText(simulation).replace(/\s+/g, ' ').trim();
    const contractError = raw.match(/Error\(Contract,\s*#?(\d+)\)/i);
    if (contractError) {
        const code = Number(contractError[1]);
        const plain = CONTRACT_ERROR_PLAIN[code];
        if (plain) {
            return `The contract rejected the simulation because ${plain}. Nothing was signed or submitted.`;
        }
        return `The contract rejected the simulation with error code #${code}. Nothing was signed or submitted.`;
    }
    if (/Error\(Auth/i.test(raw)) {
        return 'The simulation failed the authorization check. The buyer or store authorization was not accepted. Nothing was signed or submitted.';
    }
    if (/Error\(WasmVm|InvalidAction/i.test(raw)) {
        return 'The simulation rejected the open_deal call because its arguments did not match the contract. Nothing was signed or submitted.';
    }
    if (/MissingValue|AccountNotFound|Error\(Storage/i.test(raw)) {
        return 'The simulation needed an account or contract entry that does not exist on Stellar testnet yet. Nothing was signed or submitted.';
    }
    if (raw) {
        const plain = raw.replace(/^HostError:\s*/i, '').replace(/[{}"]/g, '');
        return `The test network rejected the simulation: ${plain}. Nothing was signed or submitted.`;
    }
    return 'The test network rejected the simulation without an error message. Nothing was signed or submitted.';
}

export function simulationRequestFailureMessage(err: unknown): string {
    if (err instanceof PasskeyTestError) return err.message;
    const message = errorMessage(err).replace(/\s+/g, ' ').trim();
    if (message) {
        return `Could not reach Stellar testnet to simulate open_deal: ${message}. Nothing was signed or submitted.`;
    }
    return 'Could not reach Stellar testnet to simulate open_deal. Nothing was signed or submitted.';
}

export function deploymentFailureMessage(err: unknown): string {
    if (err instanceof PasskeyTestError) return err.message;
    if (err === undefined || err === null) {
        return 'The smart account deployment failed on Stellar testnet without an error detail. Nothing was funded.';
    }
    const message = errorMessage(err).replace(/\s+/g, ' ').trim();
    if (message) {
        return `The smart account deployment failed on Stellar testnet: ${message}`;
    }
    const name = errorName(err);
    return name
        ? `The smart account deployment failed on Stellar testnet (${name}).`
        : 'The smart account deployment failed on Stellar testnet.';
}

export type OpenDealTransactionParams = {
    source: Account;
    buyer: string;
    store: string;
    token: string;
    contractId: string;
    amountXlm: number;
    deadline: number;
    inspectionWindowSeconds: number;
    dealHash: Uint8Array;
    networkPassphrase: string;
    timeoutSeconds?: number;
};

/** Builds the exact unsigned open_deal invocation for the readable summary. */
export function buildOpenDealTransaction(params: OpenDealTransactionParams): Transaction {
    const amountStroops = BigInt(Math.round(params.amountXlm * 10_000_000));
    return new TransactionBuilder(params.source, {
        fee: BASE_FEE,
        networkPassphrase: params.networkPassphrase,
    })
        .addOperation(
            new Contract(params.contractId).call(
                'open_deal',
                new Address(params.buyer).toScVal(),
                new Address(params.store).toScVal(),
                new Address(params.token).toScVal(),
                nativeToScVal(amountStroops, { type: 'i128' }),
                nativeToScVal(BigInt(params.deadline), { type: 'u64' }),
                nativeToScVal(BigInt(params.inspectionWindowSeconds), { type: 'u64' }),
                xdr.ScVal.scvBytes(params.dealHash),
            ),
        )
        .setTimeout(params.timeoutSeconds ?? 50)
        .build();
}

export function extractBuyerAuthEntry(
    simulation: Api.SimulateTransactionResponse,
    buyerAddress: string,
): xdr.SorobanAuthorizationEntry {
    if (!Api.isSimulationSuccess(simulation) || !simulation.result) {
        throw new PasskeyTestError(simulationFailureMessage(simulation));
    }
    const auth = simulation.result.auth ?? [];
    const buyerEntry = auth.find((entry) => {
        const credentials = entry.credentials;
        if (credentials.type === 'sorobanCredentialsSourceAccount') return false;
        const withAddress = credentials as unknown as {
            address?: xdr.ScAddress;
            addressV2?: { address: xdr.ScAddress };
        };
        const scAddress = withAddress.addressV2?.address ?? withAddress.address;
        return (
            scAddress !== undefined && Address.fromScAddress(scAddress).toString() === buyerAddress
        );
    });
    if (!buyerEntry) {
        throw new PasskeyTestError(
            `The simulation succeeded but returned no authorization entry for the buyer smart account ${buyerAddress}. Nothing was signed or submitted.`,
        );
    }
    return buyerEntry;
}

export type CredentialLike = {
    credentialId?: string;
    contractId?: string;
    contextRuleId?: number;
};

/** The freshly created wallet uses rule 0; stored credentials keep the rule ID. */
export function resolveContextRuleIds(
    credentials: CredentialLike[],
    credentialId: string | null,
    contractAddress: string,
): number[] {
    const match =
        (credentialId
            ? credentials.find((credential) => credential.credentialId === credentialId)
            : undefined) ??
        credentials.find((credential) => credential.contractId === contractAddress);
    if (match?.contextRuleId !== undefined) return [match.contextRuleId];
    return [0];
}

export type SignApprovalParams = {
    source: Account;
    buyerAddress: string;
    storeAddress: string;
    tokenContractId: string;
    contractId: string;
    amountXlm: number;
    deadline: number;
    inspectionWindowSeconds: number;
    dealHash: Uint8Array;
    networkPassphrase: string;
    contextRuleIds: number[];
    simulate: (transaction: Transaction) => Promise<Api.SimulateTransactionResponse>;
    signAuthEntry: (
        entry: xdr.SorobanAuthorizationEntry,
        options: { contextRuleIds: number[] },
    ) => Promise<{ toXdr: () => Uint8Array }>;
    onReadyToSign?: () => void;
};

/**
 * Simulates open_deal, finds the buyer smart-account authorization entry and
 * signs it with the passkey. It never submits the transaction.
 */
export async function simulateAndSignApproval(
    params: SignApprovalParams,
): Promise<{ signedEntryBytes: number }> {
    const transaction = buildOpenDealTransaction({
        source: params.source,
        buyer: params.buyerAddress,
        store: params.storeAddress,
        token: params.tokenContractId,
        contractId: params.contractId,
        amountXlm: params.amountXlm,
        deadline: params.deadline,
        inspectionWindowSeconds: params.inspectionWindowSeconds,
        dealHash: params.dealHash,
        networkPassphrase: params.networkPassphrase,
    });

    let simulation: Api.SimulateTransactionResponse;
    try {
        simulation = await params.simulate(transaction);
    } catch (err) {
        throw new PasskeyTestError(simulationRequestFailureMessage(err));
    }
    const buyerEntry = extractBuyerAuthEntry(simulation, params.buyerAddress);
    params.onReadyToSign?.();
    const signed = await params.signAuthEntry(buyerEntry, {
        contextRuleIds: params.contextRuleIds,
    });
    return { signedEntryBytes: signed.toXdr().length };
}
