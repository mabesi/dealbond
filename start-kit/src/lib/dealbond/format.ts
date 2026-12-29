/**
 * Shared client-side display formatting for the simulated and real views.
 * Pure functions; language-dependent output reads the active language state.
 */

import { isPt, t } from '#lib/i18n/lang.svelte.js';
import { STORE_RULES } from './rules.js';

/** Formats the item name for the active language. */
export function itemLabel(item: string, pt: boolean): string {
    if (pt && item === STORE_RULES.item) return 'Teclado mecânico tátil';
    return item;
}

/** Shortens a Stellar address to its first six and last four characters. */
export function shortAddress(address: string): string {
    return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Formats a positive second count as m:ss. */
export function formatClock(seconds: number): string {
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, '0')}`;
}

/** Formats a Unix timestamp (seconds) with the active browser locale. */
export function formatDeadline(unix: number): string {
    return new Date(unix * 1000).toLocaleString(isPt() ? 'pt-BR' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

export function displayItem(item: string): string {
    return itemLabel(item, isPt());
}

export function displayReason(reason: string | null): string {
    if (!reason) return '';
    if (reason === STORE_RULES.contestDemoReason) {
        return t(STORE_RULES.contestDemoReason, 'O teclado chegou com a carcaça rachada.');
    }
    return reason;
}

export type TransactionKind =
    | 'open'
    | 'receipt'
    | 'release'
    | 'inspectionRelease'
    | 'contest'
    | 'splitPropose'
    | 'splitSettle'
    | 'contestAccept'
    | 'contestWithdraw'
    | 'refund';

/** Transaction-link labels shared by the simulated and real flows, in display order. */
export const TRANSACTION_LABELS: Record<TransactionKind, { en: string; pt: string }> = {
    open: { en: 'Escrow opened (two locks)', pt: 'Escrow aberto (duas travas)' },
    receipt: {
        en: "Store's signed receipt recorded",
        pt: 'Recibo assinado da loja registrado',
    },
    release: {
        en: 'Buyer confirmed "received" — payment released',
        pt: 'Comprador confirmou "recebi" — pagamento liberado',
    },
    inspectionRelease: {
        en: 'Inspection window ended — silence released payment to the store',
        pt: 'Janela de inspeção terminou — silêncio liberou o pagamento para a loja',
    },
    contest: {
        en: 'Buyer contested delivery — reason hash recorded',
        pt: 'Comprador contestou a entrega — hash do motivo registrado',
    },
    splitPropose: {
        en: 'Mutual split proposal recorded',
        pt: 'Proposta de divisão mútua registrada',
    },
    splitSettle: {
        en: 'Split accepted — payment settled',
        pt: 'Divisão aceita — pagamento liquidado',
    },
    contestAccept: {
        en: 'Store accepted the contest — buyer refunded',
        pt: 'Loja aceitou a contestação — comprador reembolsado',
    },
    contestWithdraw: {
        en: 'Contest withdrawn — payment released to store',
        pt: 'Contestação retirada — pagamento liberado para a loja',
    },
    refund: {
        en: 'Deadline missed — refund with guarantee',
        pt: 'Prazo vencido — reembolso com garantia',
    },
};

const TRANSACTION_LABEL_ORDER: TransactionKind[] = [
    'open',
    'receipt',
    'release',
    'inspectionRelease',
    'contest',
    'splitPropose',
    'splitSettle',
    'contestAccept',
    'contestWithdraw',
    'refund',
];

/** Returns the shared transaction labels localized for the active language. */
export function transactionLabelItems(): { key: TransactionKind; label: string }[] {
    return TRANSACTION_LABEL_ORDER.map((key) => {
        const label = TRANSACTION_LABELS[key];
        return { key, label: t(label.en, label.pt) };
    });
}
