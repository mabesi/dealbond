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
    10: 'The inspection window term is not valid. Please start a new negotiation.',
    11: 'The inspection window is still open. Wait for the countdown to finish.',
    12: 'The inspection window has ended, so the buyer can no longer confirm. The payment is released to the store instead.',
    13: 'The store delivered on time, so the buyer refund is no longer available. Silence releases the payment to the store when the inspection window ends.',
    14: 'No on-time delivery was recorded, so the inspection release is not available. Claim the refund instead.',
    15: 'This delivery is already contested.',
    16: 'There is no contest open for this deal.',
    17: 'The inspection window has ended, so the delivery can no longer be contested.',
    18: 'Only a delivery receipt recorded on time opens the inspection window and allows a contest.',
    19: 'The split must keep the buyer share between 0% and 100%.',
    20: 'That split proposal was replaced by a newer one. Accept the latest proposal instead.',
    21: 'The side that proposed the split cannot accept its own proposal.',
    22: 'This delivery is contested: confirm, refund and inspection release are frozen until the contest is settled.',
    23: 'The contest reason is not valid. Describe the problem in a short sentence.',
    24: 'Only the buyer or the store of this deal can do that.',
    25: 'No split has been proposed yet.',
};

const FLOW_ERRORS: Record<string, string> = {
    INVALID_CAP: 'Enter a spending cap between 0.01 and 10,000 XLM.',
    INVALID_SCENARIO: 'Choose one of the three demo outcomes.',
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
    INSPECTION_NOT_STARTED: 'A timely delivery receipt is needed to start the inspection window.',
    INVALID_REASON: 'Describe the problem with the delivery in a short sentence (up to 300 characters).',
    INVALID_SPLIT: 'The split must keep the buyer share between 0% and 100%.',
    STALE_SPLIT_PROPOSAL: 'That split proposal is no longer the current one. Accept the latest proposal instead.',
    SPLIT_PROPOSAL_MISSING: 'No split has been proposed yet.',
    CANNOT_ACCEPT_OWN_SPLIT: 'The side that proposed the split cannot accept its own proposal.',
    CONTEST_NOT_OPEN: 'There is no contest open for this deal.',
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
