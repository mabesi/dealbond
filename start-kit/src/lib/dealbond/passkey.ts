/** Shared terms for the passkey approval flow (DB-013/DB-014). */

import {
    PASSKEY_TEST_AMOUNT_XLM,
    PASSKEY_TEST_DEADLINE_SECONDS,
    PASSKEY_TEST_GUARANTEE_XLM,
    PASSKEY_TEST_INSPECTION_WINDOW_SECONDS,
    PASSKEY_TEST_ITEM,
} from '../stellar/passkeyTest.js';

export const PASSKEY_DEAL_ITEM = PASSKEY_TEST_ITEM;
export const PASSKEY_DEAL_AMOUNT_XLM = PASSKEY_TEST_AMOUNT_XLM;
export const PASSKEY_DEAL_GUARANTEE_XLM = PASSKEY_TEST_GUARANTEE_XLM;
export const PASSKEY_DEAL_INSPECTION_WINDOW_SECONDS = PASSKEY_TEST_INSPECTION_WINDOW_SECONDS;
export const PASSKEY_DEAL_DEADLINE_SECONDS = PASSKEY_TEST_DEADLINE_SECONDS;
export const PASSKEY_DEAL_AMOUNT_STROOPS = 100_000_000n; // 10 XLM

/** Accepted future deadline window for a submitted passkey deal, in seconds. */
export const PASSKEY_DEAL_MAX_FUTURE_SECONDS = 2 * PASSKEY_DEAL_DEADLINE_SECONDS;

export type PasskeyDealTerms = {
    item: string;
    amountXlm: number;
    guaranteeXlm: number;
    buyer: string;
    store: string;
    deadline: number;
    inspectionWindowSeconds: number;
    token: string;
};

/** Canonical summary text whose SHA-256 is the deal hash signed by the passkey. */
export function canonicalPasskeyDeal(terms: PasskeyDealTerms): string {
    return JSON.stringify({
        item: terms.item,
        amountXlm: terms.amountXlm,
        guaranteeXlm: terms.guaranteeXlm,
        buyer: terms.buyer,
        store: terms.store,
        deadline: terms.deadline,
        inspectionWindowSeconds: terms.inspectionWindowSeconds,
        token: terms.token,
    });
}
