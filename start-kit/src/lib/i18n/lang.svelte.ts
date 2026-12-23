export type Lang = 'en' | 'pt-BR';

const STORAGE_KEY = 'dealbond.lang';

export const language = $state<{ current: Lang }>({ current: 'en' });

/** Inline two-language helper: English stays the default. */
export function t(en: string, pt: string): string {
    return language.current === 'pt-BR' ? pt : en;
}

export function isPt(): boolean {
    return language.current === 'pt-BR';
}

export function setLanguage(next: Lang): void {
    language.current = next;
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
            // storage unavailable: keep the in-memory choice
        }
        document.documentElement.lang = next === 'pt-BR' ? 'pt-BR' : 'en';
    }
}

/** Restores the visitor's stored choice (English on a first visit). */
export function initLanguage(): void {
    if (typeof window === 'undefined') return;
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'en' || saved === 'pt-BR') language.current = saved;
    } catch {
        // ignore storage failures, fall back to English
    }
    document.documentElement.lang = language.current === 'pt-BR' ? 'pt-BR' : 'en';
}
