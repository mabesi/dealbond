import { ContractCallError } from './stellar.js';

const CONTRACT_ERRORS: Record<number, string> = {
    1: 'The deal amount is not valid. Please start a new negotiation.',
    2: 'The delivery deadline is not valid. Please try again.',
    3: "We couldn't find this deal. Please start a new negotiation.",
    4: "This deal is already closed, so that action can't be done again.",
    5: 'The delivery deadline has already passed, so this deal can no longer be completed.',
    6: "The deadline hasn't passed yet. Wait for the countdown to finish.",
    7: "The store hasn't delivered a signed receipt yet.",
    8: 'The store has already submitted a receipt for this deal.',
    9: "The store's receipt is not valid. Please try again.",
};

const FLOW_ERRORS: Record<string, string> = {
    INVALID_CAP: 'Enter a spending cap between 0.01 and 10,000 XLM.',
    INVALID_SCENARIO: 'Choose one of the two demo outcomes.',
    NO_NEGOTIATION: 'Start the negotiation first, then approve the deal.',
    OWNER_APPROVAL_REQUIRED:
        'The owner has to approve the readable agreement before anything is locked. Nothing was paid.',
    APPROVAL_MISMATCH:
        'The approved terms do not match the agreement shown. Nothing was paid — please run the negotiation again.',
    CAP_BLOCKED:
        "The agreed price is above your spending cap, so nothing was paid. Raise the cap and run the negotiation again if you want to continue.",
    ALREADY_OPENED: 'This deal has already been opened.',
    NO_DEAL: 'There is no open deal yet. Start the negotiation first.',
    DEAL_NOT_OPEN: 'This deal is already closed.',
    DELIVERY_NOT_SIMULATED:
        'In the missed-deadline scene the store does not deliver. Use the refund when the countdown ends.',
    RECEIPT_ALREADY_SUBMITTED: 'The store has already submitted the receipt.',
    RECEIPT_MISSING: "The store hasn't delivered a signed receipt yet.",
    SESSION_EXPIRED: 'This demo session has expired. Start a new negotiation.',
    FRIENDBOT_BUSY:
        'The test network faucet is busy right now, so the demo wallets could not be funded. Please try again in a moment.',
    SUBMIT_FAILED:
        'The test network could not process the transaction right now. Nothing was lost — please try again.',
};

/**
 * Turns any failure into plain, human language for the main screen. Details
 * stay in the server log; hashes and technical terms never reach the banner.
 */
export function humanMessage(err: unknown): string {
    if (err instanceof ContractCallError) {
        if (err.contractCode !== null && CONTRACT_ERRORS[err.contractCode]) {
            return CONTRACT_ERRORS[err.contractCode];
        }
        if (FLOW_ERRORS[err.message]) return FLOW_ERRORS[err.message];
    }
    return 'Something went wrong while talking to the test network. Nothing was lost — please try again.';
}
