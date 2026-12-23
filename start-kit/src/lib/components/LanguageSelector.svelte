<script lang="ts">
    import { language, setLanguage, t } from '#lib/i18n/lang.svelte.js';
</script>

<div
    role="group"
    aria-label={t('Language', 'Idioma')}
    class="inline-flex items-center rounded-2xl border border-stone-200 bg-white p-1 shadow-sm"
>
    <button
        type="button"
        onclick={() => setLanguage('en')}
        aria-pressed={language.current === 'en'}
        aria-label="English"
        title="English"
        lang="en"
        class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition {language.current ===
        'en'
            ? 'bg-[#1F1A17] text-white'
            : 'text-stone-600 hover:bg-stone-50'}"
    >
        <svg
            viewBox="0 0 28 20"
            width="20"
            height="14"
            aria-hidden="true"
            class="flex-none rounded-[2px]"
        >
            <rect width="28" height="20" fill="#012169" />
            <path d="M0 0 L28 20 M28 0 L0 20" stroke="#fff" stroke-width="3.2" />
            <path d="M0 0 L28 20 M28 0 L0 20" stroke="#C8102E" stroke-width="1.4" />
            <path d="M14 0 V20 M0 10 H28" stroke="#fff" stroke-width="5" />
            <path d="M14 0 V20 M0 10 H28" stroke="#C8102E" stroke-width="2.8" />
        </svg>
        <span>English</span>
    </button>
    <button
        type="button"
        onclick={() => setLanguage('pt-BR')}
        aria-pressed={language.current === 'pt-BR'}
        aria-label="Português"
        title="Português"
        lang="pt-BR"
        class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition {language.current ===
        'pt-BR'
            ? 'bg-[#1F1A17] text-white'
            : 'text-stone-600 hover:bg-stone-50'}"
    >
        <svg
            viewBox="0 0 28 20"
            width="20"
            height="14"
            aria-hidden="true"
            class="flex-none rounded-[2px]"
        >
            <rect width="28" height="20" fill="#009C3B" />
            <path d="M14 2.2 L25.8 10 L14 17.8 L2.2 10 Z" fill="#FFDF00" />
            <circle cx="14" cy="10" r="4.6" fill="#002776" />
            <path d="M9.5 9.6 Q14 8.2 18.5 10.4" fill="none" stroke="#fff" stroke-width="1.3" />
        </svg>
        <span>Português</span>
    </button>
    <span class="sr-only" aria-live="polite">
        {t('Current language: English', 'Idioma atual: Português')}
    </span>
</div>
