<script lang="ts">
    import { onMount } from 'svelte';
    import KeyRound from '@lucide/svelte/icons/key-round';
    import ShieldCheck from '@lucide/svelte/icons/shield-check';
    import Copy from '@lucide/svelte/icons/copy';
    import RefreshCw from '@lucide/svelte/icons/refresh-cw';
    import Ban from '@lucide/svelte/icons/ban';

    import type { AssistantRole, RealAssistantSummary } from '#lib/dealbond/real.js';

    let assistants = $state<RealAssistantSummary[]>([]);
    let name = $state('');
    let role = $state<AssistantRole>('buyer');
    let busy = $state<string | null>(null);
    let error = $state<string | null>(null);
    let newKey = $state<{ assistant: RealAssistantSummary; key: string } | null>(null);
    let copied = $state(false);
    let nameInput = $state<HTMLInputElement | null>(null);

    async function load() {
        try {
            const res = await fetch('/api/owner/assistants');
            const body = await res.json();
            if (body?.ok) assistants = body.assistants;
        } catch {
            // keep the last list; the next poll or action retries
        }
    }

    onMount(() => {
        void load();
        // Opening the Real assistants mode mounts this panel: put the cursor
        // in the assistant name field so it does not look disabled.
        nameInput?.focus();
    });

    async function createKey() {
        if (busy) return;
        error = null;
        busy = 'create';
        try {
            const res = await fetch('/api/owner/assistants', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, role }),
            });
            const body = await res.json();
            if (!body?.ok) {
                error = body?.message ?? 'The key could not be generated.';
                return;
            }
            newKey = { assistant: body.assistant, key: body.key };
            copied = false;
            name = '';
            await load();
        } catch {
            error = 'The key could not be generated. Please try again.';
        } finally {
            busy = null;
        }
    }

    async function regenerate(assistant: RealAssistantSummary) {
        if (busy) return;
        error = null;
        busy = assistant.id;
        try {
            const res = await fetch(`/api/owner/assistants/${assistant.id}/regenerate`, {
                method: 'POST',
            });
            const body = await res.json();
            if (!body?.ok) {
                error = body?.message ?? 'The key could not be regenerated.';
                return;
            }
            newKey = { assistant: body.assistant, key: body.key };
            copied = false;
            await load();
        } catch {
            error = 'The key could not be regenerated. Please try again.';
        } finally {
            busy = null;
        }
    }

    async function revoke(assistant: RealAssistantSummary) {
        if (busy) return;
        error = null;
        busy = assistant.id;
        try {
            const res = await fetch(`/api/owner/assistants/${assistant.id}/revoke`, {
                method: 'POST',
            });
            const body = await res.json();
            if (!body?.ok) {
                error = body?.message ?? 'The key could not be revoked.';
                return;
            }
            await load();
        } catch {
            error = 'The key could not be revoked. Please try again.';
        } finally {
            busy = null;
        }
    }

    async function copyKey() {
        if (!newKey) return;
        try {
            await navigator.clipboard.writeText(newKey.key);
            copied = true;
        } catch {
            copied = false;
        }
    }
</script>

<section class="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
    <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
            <h2 class="flex items-center gap-2 text-lg font-bold text-stone-900">
                <KeyRound size={20} class="text-[#B3141F]" />
                Assistant connection keys
            </h2>
            <p class="mt-1 max-w-2xl text-sm text-stone-600">
                Create one entry per real assistant and generate its connection key. The key is
                shown once: deliver it through the secure path the assistant indicates, never
                through chat. A key identifies the assistant for the API; it never authorizes
                payment — locking funds still needs your approval in the Negotiation tab.
            </p>
        </div>
        <span
            class="rounded-full bg-stone-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-stone-600"
        >
            Testnet demo keys
        </span>
    </div>

    {#if error}
        <div role="alert" class="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
            {error}
        </div>
    {/if}

    <div class="mt-4 flex flex-wrap items-end gap-3">
        <label class="block">
            <span class="block text-xs font-semibold uppercase tracking-wide text-stone-500">Assistant name</span>
            <input
                type="text"
                bind:this={nameInput}
                bind:value={name}
                placeholder="e.g. Buyer assistant"
                maxlength="60"
                class="mt-1 block w-56 rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-[#B3141F] focus:ring-[#B3141F]"
            />
        </label>
        <label class="block">
            <span class="block text-xs font-semibold uppercase tracking-wide text-stone-500">Role</span>
            <select
                bind:value={role}
                class="mt-1 block rounded-xl border border-stone-300 py-2 pr-10 pl-3 text-sm focus:border-[#B3141F] focus:ring-[#B3141F]"
            >
                <option value="buyer">Buyer</option>
                <option value="store">Store</option>
            </select>
        </label>
        <button
            type="button"
            onclick={createKey}
            disabled={busy !== null || name.trim().length === 0}
            class="rounded-xl bg-[#B3141F] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#8F0F18] disabled:opacity-60"
        >
            {busy === 'create' ? 'Generating…' : 'Generate connection key'}
        </button>
    </div>

    {#if newKey}
        <div class="mt-4 rounded-2xl border-2 border-[#F2B84B] bg-[#FDF7E7] p-4">
            <p class="flex items-center gap-2 text-sm font-bold text-stone-900">
                <ShieldCheck size={18} class="text-[#B3141F]" />
                Key for {newKey.assistant.name} ({newKey.assistant.role}) — shown once
            </p>
            <p class="mt-1 text-xs text-stone-700">
                Copy it now. It will not be shown again. Deliver it through the secure path the
                assistant indicates, never through chat.
            </p>
            <div class="mt-3 flex flex-wrap items-center gap-2">
                <code data-testid="assistant-key" class="min-w-0 flex-1 break-all rounded-xl border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900">{newKey.key}</code>
                <button
                    type="button"
                    onclick={copyKey}
                    class="flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
                >
                    <Copy size={14} />
                    {copied ? 'Copied' : 'Copy key'}
                </button>
            </div>
        </div>
    {/if}

    {#if assistants.length > 0}
        <div class="mt-5 space-y-2">
            {#each assistants as assistant (assistant.id)}
                <div data-assistant-name={assistant.name} class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 px-4 py-3">
                    <div class="flex items-center gap-3">
                        <span
                            class="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide {assistant.role ===
                            'buyer'
                                ? 'bg-[#1F1A17] text-[#F2B84B]'
                                : 'bg-[#F7EEDC] text-[#B3141F]'}"
                        >
                            {assistant.role}
                        </span>
                        <span class="text-sm font-semibold text-stone-900">{assistant.name}</span>
                        <span
                            class="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase {assistant.active
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-stone-200 text-stone-600'}"
                        >
                            {assistant.active ? 'Active key' : 'Revoked'}
                        </span>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onclick={() => regenerate(assistant)}
                            disabled={busy !== null}
                            class="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                        >
                            <RefreshCw size={13} />
                            {busy === assistant.id ? 'Working…' : 'New key'}
                        </button>
                        {#if assistant.active}
                            <button
                                type="button"
                                onclick={() => revoke(assistant)}
                                disabled={busy !== null}
                                class="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                            >
                                <Ban size={13} />
                                Revoke
                            </button>
                        {/if}
                    </div>
                </div>
            {/each}
        </div>
    {:else}
        <p class="mt-4 text-xs text-stone-500">
            No assistant keys yet. Create one buyer key and one store key to run the real-assistant
            test.
        </p>
    {/if}
</section>
