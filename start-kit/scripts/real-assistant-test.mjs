#!/usr/bin/env node
/**
 * DealBond — real-assistant test script (DB-007)
 *
 * Drives the real-assistant flow against a running local demo server:
 *   - the owner uses the page (connection keys, approve, decline, confirm)
 *   - two assistant clients talk to the API with their own connection keys
 *   - Scene A (delivery confirmed), Scene B (deadline missed), Scene C
 *     (delivered on time, buyer silent, inspection release), Scene D (delivery
 *     contested, mutual split), Scene E (store accepts contest) and Scene F
 *     (buyer withdraws contest) complete
 *     end to end on Stellar testnet, plus refusal, decline and key checks.
 *
 * Usage:
 *   cd start-kit
 *   pnpm dev                       # in another terminal
 *   node scripts/real-assistant-test.mjs
 *
 * Optional: BASE_URL=http://127.0.0.1:5173 (default) and HEADED=1.
 * Connection keys are read from the page and kept only in memory of this
 * process; they are never printed or written to disk.
 */
import { chromium } from '@playwright/test';

const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:5173').replace(/\/$/, '');
const HEADED = process.env.HEADED === '1';

let step = 0;
function pass(message) {
    step += 1;
    console.log(`  ok ${String(step).padStart(2, '0')} — ${message}`);
}
function section(title) {
    console.log(`\n== ${title}`);
}
function assert(condition, message) {
    if (!condition) throw new Error(message);
}

async function api(path, { method = 'GET', key, body } = {}) {
    const headers = {};
    if (key) headers.Authorization = `Bearer ${key}`;
    // SvelteKit's CSRF protection requires a JSON content type on writes,
    // even when the body is empty.
    if (method !== 'GET') headers['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let json = null;
    try {
        json = await res.json();
    } catch {
        json = null;
    }
    return { status: res.status, body: json };
}

function txLinks(page) {
    return page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]');
}

async function prepareReceiptReady(page, buyerKey, storeKey, inspectionWindowSeconds = 120) {
    const open = await api('/api/assistant/negotiations', {
        method: 'POST',
        key: buyerKey,
        body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
    });
    assert(open.status === 201, 'open failed');
    const id = open.body.negotiation.id;
    const join = await api(`/api/assistant/negotiations/${id}/join`, {
        method: 'POST',
        key: storeKey,
        body: {
            rules: {
                listPriceXlm: 12,
                floorPriceXlm: 9,
                deliveryDeadlineSeconds: 1800,
                inspectionWindowSeconds,
                guaranteePercent: 20,
            },
        },
    });
    assert(join.status === 200, 'join failed');
    const prop = await api(`/api/assistant/negotiations/${id}/proposals`, {
        method: 'POST',
        key: storeKey,
        body: { priceXlm: 10, deadlineSeconds: 120 },
    });
    assert(prop.status === 200, 'proposal failed');
    const acc = await api(`/api/assistant/negotiations/${id}/accept`, {
        method: 'POST',
        key: buyerKey,
        body: { proposalId: prop.body.negotiation.proposals[0].id },
    });
    assert(acc.status === 200 && acc.body.negotiation.status === 'awaiting_approval', 'accept failed');
    await page.getByRole('heading', { name: 'Readable agreement', exact: true }).waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await waitStatus(page, 'Locked in escrow', 120000);
    const receipt = await api(`/api/assistant/negotiations/${id}/receipt`, {
        method: 'POST',
        key: storeKey,
    });
    assert(receipt.status === 200 && receipt.body.negotiation.status === 'receipt_recorded', 'receipt failed');
    await waitStatus(page, 'Inspection window open', 30000);
    return { id, receipt: receipt.body.negotiation };
}

async function waitStatus(page, text, timeout = 90000) {
    await page.getByTestId('real-status').filter({ hasText: text }).waitFor({ timeout });
}

async function generateKeyOnPage(page, name, role) {
    await page.getByPlaceholder('e.g. Buyer assistant').fill(name);
    await page.getByLabel('Role').selectOption(role);
    const previous = (await page.getByTestId('assistant-key').count())
        ? (await page.getByTestId('assistant-key').innerText()).trim()
        : '';
    const [response] = await Promise.all([
        page.waitForResponse(
            (r) =>
                r.url().endsWith('/api/owner/assistants') && r.request().method() === 'POST',
        ),
        page.getByRole('button', { name: 'Generate connection key' }).click(),
    ]);
    assert(response.status() === 200, `key generation for ${name} returned ${response.status()}`);
    await page.waitForFunction(
        ({ previous }) => {
            const el = document.querySelector('[data-testid="assistant-key"]');
            const text = el?.textContent?.trim() ?? '';
            return text.startsWith('dbk_') && text !== previous;
        },
        { previous },
        { timeout: 10000 },
    );
    const key = (await page.getByTestId('assistant-key').innerText()).trim();
    assert(key.startsWith('dbk_'), 'generated key has the expected prefix');
    return key;
}

async function main() {
    console.log('DealBond — real-assistant test (DB-007)');
    console.log(`Server: ${BASE} (testnet only, disposable demo wallets)\n`);

    const health = await fetch(`${BASE}/`).catch(() => null);
    if (!health || !health.ok) {
        throw new Error(`Demo server is not reachable at ${BASE}. Start it with "pnpm dev" in start-kit/.`);
    }

    const browser = await chromium.launch({ headless: !HEADED });
    const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } });
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
        if (msg.type() === 'error') pageErrors.push(`console: ${msg.text()}`);
    });

    try {
        // ------------------------------------------------------------------
        section('Preparation — owner page, keys and the gate');
        // ------------------------------------------------------------------
        await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
        await page.getByRole('tab', { name: 'Live demo' }).click();
        await page.getByRole('button', { name: 'Real assistants', exact: true }).click();
        await page.getByRole('heading', { name: 'Assistant connection keys' }).waitFor();
        pass('owner opened Live demo → Real assistants');

        const buyerName = `Buyer assistant ${Date.now() % 100000}`;
        const storeName = `Store assistant ${Date.now() % 100000}`;
        const buyerKey = await generateKeyOnPage(page, buyerName, 'buyer');
        const storeKey = await generateKeyOnPage(page, storeName, 'store');
        pass('owner generated one connection key per assistant on the page (shown once)');

        const noKey = await api('/api/assistant/me');
        assert(noKey.status === 401 && noKey.body?.ok === false, 'call without key must be refused');
        const badKey = await api('/api/assistant/me', { key: 'dbk_not-a-real-key' });
        assert(badKey.status === 401, 'call with an unknown key must be refused');
        pass('API refused a call without a key and with an unknown key (401)');

        const buyerMe = await api('/api/assistant/me', { key: buyerKey });
        const storeMe = await api('/api/assistant/me', { key: storeKey });
        assert(buyerMe.status === 200 && buyerMe.body.assistant.role === 'buyer', 'buyer key works');
        assert(storeMe.status === 200 && storeMe.body.assistant.role === 'store', 'store key works');
        pass('each assistant confirmed its identity and role with its own key');
        await page.getByRole('tab', { name: 'Negotiation' }).click();
        pass('owner opened the Negotiation tab to watch the live deal');

        // ------------------------------------------------------------------
        section('Scene A — delivery confirmed (real assistants)');
        // ------------------------------------------------------------------
        const storeTryingToOpen = await api('/api/assistant/negotiations', {
            method: 'POST',
            key: storeKey,
            body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
        });
        assert(storeTryingToOpen.status === 403 && storeTryingToOpen.body.code === 'WRONG_ROLE', 'store cannot open as buyer');
        pass('role limits: store key refused when trying to open a buyer negotiation (WRONG_ROLE)');

        const openA = await api('/api/assistant/negotiations', {
            method: 'POST',
            key: buyerKey,
            body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
        });
        assert(openA.status === 201 && openA.body.ok, `buyer open failed: ${openA.status} ${openA.body?.code}`);
        const idA = openA.body.negotiation.id;
        pass(`buyer assistant opened negotiation ${idA} with a 10 XLM spending cap`);

        const buyerTryingToJoin = await api(`/api/assistant/negotiations/${idA}/join`, {
            method: 'POST',
            key: buyerKey,
            body: { rules: { listPriceXlm: 12, floorPriceXlm: 9, deliveryDeadlineSeconds: 1800, guaranteePercent: 20 } },
        });
        assert(buyerTryingToJoin.status === 403 && buyerTryingToJoin.body.code === 'WRONG_ROLE', 'buyer cannot join as store');
        pass('role limits: buyer key refused when trying to join as store (WRONG_ROLE)');

        const joinA = await api(`/api/assistant/negotiations/${idA}/join`, {
            method: 'POST',
            key: storeKey,
            body: { rules: { listPriceXlm: 12, floorPriceXlm: 9, deliveryDeadlineSeconds: 1800, guaranteePercent: 20 } },
        });
        assert(joinA.status === 200 && joinA.body.negotiation.storeName === storeName, 'store join failed');
        pass('store assistant joined with its rules as data (list 12, lowest 9, 20% guarantee, max deadline 1800s)');

        const lowOffer = await api(`/api/assistant/negotiations/${idA}/proposals`, {
            method: 'POST',
            key: buyerKey,
            body: { priceXlm: 8, deadlineSeconds: 180 },
        });
        assert(lowOffer.status === 422 && lowOffer.body.code === 'BELOW_STORE_MINIMUM', 'offer below store minimum must be refused');
        pass('proposal of 8 XLM below the store minimum refused (BELOW_STORE_MINIMUM)');

        const highOffer = await api(`/api/assistant/negotiations/${idA}/proposals`, {
            method: 'POST',
            key: storeKey,
            body: { priceXlm: 11, deadlineSeconds: 180 },
        });
        assert(highOffer.status === 422 && highOffer.body.code === 'ABOVE_SPENDING_CAP', 'offer above cap must be refused');
        pass('proposal of 11 XLM above the 10 XLM cap refused (ABOVE_SPENDING_CAP)');

        const longDeadline = await api(`/api/assistant/negotiations/${idA}/proposals`, {
            method: 'POST',
            key: buyerKey,
            body: { priceXlm: 10, deadlineSeconds: 2000 },
        });
        assert(longDeadline.status === 422 && longDeadline.body.code === 'DEADLINE_OUT_OF_RULES', 'deadline above store max must be refused');
        pass('proposal with deadline above the store rules refused (DEADLINE_OUT_OF_RULES)');

        const propA = await api(`/api/assistant/negotiations/${idA}/proposals`, {
            method: 'POST',
            key: storeKey,
            body: { priceXlm: 10, deadlineSeconds: 180 },
        });
        assert(propA.status === 200 && propA.body.negotiation.proposals.length === 1, 'valid proposal must be recorded');
        const proposalIdA = propA.body.negotiation.proposals[0].id;
        pass('store assistant proposed 10 XLM with a 180-second delivery deadline');

        const ownAccept = await api(`/api/assistant/negotiations/${idA}/accept`, {
            method: 'POST',
            key: storeKey,
            body: { proposalId: proposalIdA },
        });
        assert(ownAccept.status === 422 && ownAccept.body.code === 'CANNOT_ACCEPT_OWN_PROPOSAL', 'cannot accept own proposal');
        pass('store assistant could not accept its own proposal (CANNOT_ACCEPT_OWN_PROPOSAL)');

        const acceptA = await api(`/api/assistant/negotiations/${idA}/accept`, {
            method: 'POST',
            key: buyerKey,
            body: { proposalId: proposalIdA },
        });
        assert(acceptA.status === 200 && acceptA.body.negotiation.status === 'awaiting_approval', 'buyer accept failed');
        const dealA = acceptA.body.negotiation.deal;
        assert(dealA.guaranteeXlm === 2 && dealA.dealHash.length === 64, 'deal must freeze 20% guarantee and hash');
        assert(Object.keys(dealA.links).length === 0, 'no testnet link before owner approval');
        pass('buyer assistant accepted: deal frozen at 10 XLM + 2 XLM guarantee, awaiting owner approval, no link yet');

        await page.getByRole('heading', { name: 'Readable agreement', exact: true }).waitFor({ timeout: 20000 });
        await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).waitFor({ timeout: 10000 });
        assert((await txLinks(page).count()) === 0, 'page must show no transaction link before approval');
        pass('owner page shows the live conversation and readable agreement; nothing is locked yet');

        await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
        await waitStatus(page, 'Locked in escrow', 120000);
        await page.waitForFunction(
            () => document.querySelectorAll('a[href*="stellar.expert/explorer/testnet/tx/"]').length >= 1,
            null,
            { timeout: 15000 },
        );
        const lockedA = await api(`/api/assistant/negotiations/${idA}`, { key: buyerKey });
        assert(lockedA.body.negotiation.status === 'locked', 'status must be locked after approval');
        assert(Boolean(lockedA.body.negotiation.deal.links.open), 'open link must exist immediately');
        assert(lockedA.body.negotiation.deal.balances.lockedXlm === '12.00', 'escrow must hold 12.00 XLM');
        pass('owner approved on the page: escrow locked with both locks and its explorer link appeared immediately');

        const receiptA = await api(`/api/assistant/negotiations/${idA}/receipt`, {
            method: 'POST',
            key: storeKey,
        });
        assert(receiptA.status === 200 && receiptA.body.negotiation.status === 'receipt_recorded', 'store receipt failed');
        assert(Boolean(receiptA.body.negotiation.deal.links.receipt), 'receipt link must exist');
        await waitStatus(page, 'Inspection window open', 30000);
        await page.waitForFunction(
            () => document.querySelectorAll('a[href*="stellar.expert/explorer/testnet/tx/"]').length >= 2,
            null,
            { timeout: 15000 },
        );
        pass('store assistant recorded the signed receipt via API; receipt link appeared on the page immediately');

        await page.getByRole('button', { name: /Confirm "received" and release payment/ }).click();
        await waitStatus(page, 'Delivered · released', 120000);
        await page.getByRole('heading', { name: 'Delivered and paid' }).waitFor({ timeout: 15000 });
        const releasedA = await api(`/api/assistant/negotiations/${idA}`, { key: buyerKey });
        const finalA = releasedA.body.negotiation;
        assert(finalA.status === 'released', 'status must be released');
        assert(Boolean(finalA.deal.links.open && finalA.deal.links.receipt && finalA.deal.links.release), 'all three links must exist');
        assert(finalA.deal.balances.buyerXlm === '9990.00' && finalA.deal.balances.storeXlm === '10010.00', 'final balances mismatch');
        assert((await txLinks(page).count()) >= 3, 'page must show all three transaction links');
        pass('owner confirmed "received": payment released, guarantee returned, receipt shows all links and balances (buyer 9990.00, store 10010.00)');

        // ------------------------------------------------------------------
        section('Scene B — deadline missed with guarantee (real assistants)');
        // ------------------------------------------------------------------
        const openB = await api('/api/assistant/negotiations', {
            method: 'POST',
            key: buyerKey,
            body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
        });
        assert(openB.status === 201, 'scene B open failed');
        const idB = openB.body.negotiation.id;
        await api(`/api/assistant/negotiations/${idB}/join`, {
            method: 'POST',
            key: storeKey,
            body: { rules: { listPriceXlm: 12, floorPriceXlm: 9, deliveryDeadlineSeconds: 1800, guaranteePercent: 20 } },
        });
        const propB = await api(`/api/assistant/negotiations/${idB}/proposals`, {
            method: 'POST',
            key: storeKey,
            body: { priceXlm: 10, deadlineSeconds: 30 },
        });
        assert(propB.status === 200, 'scene B proposal failed');
        const acceptB = await api(`/api/assistant/negotiations/${idB}/accept`, {
            method: 'POST',
            key: buyerKey,
            body: { proposalId: propB.body.negotiation.proposals[0].id },
        });
        assert(acceptB.status === 200 && acceptB.body.negotiation.status === 'awaiting_approval', 'scene B accept failed');
        assert(Object.keys(acceptB.body.negotiation.deal.links).length === 0, 'scene B: no link before approval');
        pass('scene B: assistants agreed 10 XLM with a 30-second demo deadline; still nothing locked before approval');

        await page.getByRole('heading', { name: 'Readable agreement', exact: true }).waitFor({ timeout: 20000 });
        assert((await txLinks(page).count()) === 0, 'scene B: page must show no transaction link before approval');
        await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
        await waitStatus(page, 'Locked in escrow', 120000);
        await page.waitForFunction(
            () => document.querySelectorAll('a[href*="stellar.expert/explorer/testnet/tx/"]').length >= 1,
            null,
            { timeout: 15000 },
        );
        const lockedB = await api(`/api/assistant/negotiations/${idB}`, { key: buyerKey });
        assert(lockedB.body.negotiation.deal.balances.lockedXlm === '12.00', 'scene B escrow must hold 12.00 XLM');
        pass('scene B: owner approved; escrow locked with both locks and its explorer link appeared immediately');

        await waitStatus(page, 'Deadline missed · refunded', 120000);
        await page.getByRole('heading', { name: 'Deadline missed — refunded with guarantee' }).waitFor({ timeout: 15000 });
        const refundedB = await api(`/api/assistant/negotiations/${idB}`, { key: buyerKey });
        const finalB = refundedB.body.negotiation;
        assert(finalB.status === 'refunded', 'scene B must end refunded');
        assert(Boolean(finalB.deal.links.open && finalB.deal.links.refund), 'scene B must have open and refund links');
        assert(!finalB.deal.links.receipt && !finalB.deal.links.release, 'scene B must have no receipt/release link');
        assert(finalB.deal.balances.buyerXlm === '10002.00' && finalB.deal.balances.storeXlm === '9998.00', 'scene B balances mismatch');
        pass('scene B: store did not deliver; deadline passed; refund returned 10.00 + 2.00 guarantee (buyer 10002.00, store 9998.00) with refund link');

        // ------------------------------------------------------------------
        section('Scene C — delivered on time, buyer silent, inspection release (real assistants)');
        // ------------------------------------------------------------------
        const openD = await api('/api/assistant/negotiations', {
            method: 'POST',
            key: buyerKey,
            body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
        });
        assert(openD.status === 201, 'scene C open failed');
        const idD = openD.body.negotiation.id;
        const joinD = await api(`/api/assistant/negotiations/${idD}/join`, {
            method: 'POST',
            key: storeKey,
            body: {
                rules: {
                    listPriceXlm: 12,
                    floorPriceXlm: 9,
                    deliveryDeadlineSeconds: 1800,
                    inspectionWindowSeconds: 20,
                    guaranteePercent: 20,
                },
            },
        });
        assert(joinD.body.negotiation.rules.inspectionWindowSeconds === 20, 'scene C inspection window rule failed');
        const propD = await api(`/api/assistant/negotiations/${idD}/proposals`, {
            method: 'POST',
            key: storeKey,
            body: { priceXlm: 10, deadlineSeconds: 120 },
        });
        const acceptD = await api(`/api/assistant/negotiations/${idD}/accept`, {
            method: 'POST',
            key: buyerKey,
            body: { proposalId: propD.body.negotiation.proposals[0].id },
        });
        assert(acceptD.body.negotiation.deal.inspectionWindowSeconds === 20, 'scene C deal must freeze the window');
        await page.getByRole('heading', { name: 'Readable agreement', exact: true }).waitFor({ timeout: 20000 });
        assert((await txLinks(page).count()) === 0, 'scene C: page must show no transaction link before approval');
        await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
        await waitStatus(page, 'Locked in escrow', 120000);
        pass('scene C: assistants agreed 10 XLM with a 20-second inspection window; owner approved and escrow locked');

        const receiptD = await api(`/api/assistant/negotiations/${idD}/receipt`, {
            method: 'POST',
            key: storeKey,
        });
        assert(receiptD.status === 200 && receiptD.body.negotiation.status === 'receipt_recorded', 'scene C receipt failed');
        assert(receiptD.body.negotiation.deal.inspectionEndsAt > 0, 'scene C inspection window must start');
        await waitStatus(page, 'Inspection window open', 30000);
        pass('scene C: store recorded the signed receipt on time; inspection window started');

        // Owner stays silent: the page waits for the window to end and
        // auto-claims the inspection release to the store.
        await waitStatus(page, 'Delivered · released', 120000);
        await page.getByRole('heading', { name: 'Inspection window ended — store paid' }).waitFor({ timeout: 15000 });
        const releasedD = await api(`/api/assistant/negotiations/${idD}`, { key: buyerKey });
        const finalD = releasedD.body.negotiation;
        assert(finalD.status === 'released', 'scene C must end released');
        assert(finalD.deal.buyerReceived === false, 'scene C must be released without buyer confirmation');
        assert(Boolean(finalD.deal.links.open && finalD.deal.links.receipt && finalD.deal.links.inspectionRelease), 'scene C must have open, receipt and inspection-release links');
        assert(!finalD.deal.links.release, 'scene C must have no buyer-confirm release link');
        assert(finalD.deal.balances.buyerXlm === '9990.00' && finalD.deal.balances.storeXlm === '10010.00', 'scene C balances mismatch');
        pass('scene C: buyer stayed silent; inspection window ended; payment and guarantee released to the store with its own link');

        // ------------------------------------------------------------------
        section('Scene D — delivered on time, buyer contests, mutual split (real assistants)');
        // ------------------------------------------------------------------
        const sceneSplit = await prepareReceiptReady(page, buyerKey, storeKey);
        const idSplit = sceneSplit.id;
        const reasonSplit = 'The keyboard arrived with a cracked case.';
        await page.getByPlaceholder('Describe the delivery problem in one short sentence').fill(reasonSplit);
        await page.getByRole('button', { name: 'Contest delivery', exact: true }).click();
        await waitStatus(page, 'Delivery contested', 60000);
        const contestedSplit = await api(`/api/assistant/negotiations/${idSplit}`, { key: buyerKey });
        assert(contestedSplit.body.negotiation.status === 'contested', 'scene D must be contested');
        assert(contestedSplit.body.negotiation.deal.contestReason === reasonSplit, 'scene D reason must be readable');
        assert(contestedSplit.body.negotiation.deal.contestReasonHash.length === 64, 'scene D reason hash missing');
        assert(Boolean(contestedSplit.body.negotiation.deal.links.contest), 'scene D contest link missing');
        pass('scene D: owner contested the delivery inside the inspection window with a readable reason; automatic outcomes frozen');

        const proposeSplit = await api(`/api/assistant/negotiations/${idSplit}/split-propose`, {
            method: 'POST',
            key: storeKey,
            body: { buyerShareBps: 7000 },
        });
        assert(proposeSplit.status === 200 && proposeSplit.body.negotiation.deal.splitBps === 7000, 'scene D split propose failed');
        assert(proposeSplit.body.negotiation.deal.links.splitPropose, 'scene D split propose link missing');
        await page.getByText(/Proposed split: 70% to the buyer/).waitFor({ timeout: 20000 });
        const staleSplit = await api(`/api/assistant/negotiations/${idSplit}/split-accept`, {
            method: 'POST',
            key: buyerKey,
            body: { buyerShareBps: 8000 },
        });
        assert(staleSplit.status === 409 && staleSplit.body.code === 'STALE_SPLIT_PROPOSAL', 'stale split must be refused');
        const acceptSplitRes = await api(`/api/assistant/negotiations/${idSplit}/split-accept`, {
            method: 'POST',
            key: buyerKey,
            body: { buyerShareBps: 7000 },
        });
        assert(acceptSplitRes.status === 200 && acceptSplitRes.body.negotiation.status === 'settled', 'scene D split accept failed');
        const finalSplit = acceptSplitRes.body.negotiation;
        assert(finalSplit.deal.settlementOutcome === 'split', 'scene D outcome must be split');
        assert(finalSplit.deal.splitShares.buyerShareXlm === '7.00' && finalSplit.deal.splitShares.storeShareXlm === '3.00' && finalSplit.deal.splitShares.guaranteeXlm === '2.00', 'scene D split amounts mismatch');
        assert(finalSplit.deal.balances.buyerXlm === '9997.00' && finalSplit.deal.balances.storeXlm === '10003.00', 'scene D balances mismatch');
        await waitStatus(page, 'Contested · settled', 30000);
        await page.getByRole('heading', { name: 'Contested delivery settled by mutual split' }).waitFor({ timeout: 15000 });
        assert((await txLinks(page).count()) >= 5, 'scene D page must show all five links');
        pass('scene D: store assistant proposed 70/30, stale acceptance refused, buyer assistant accepted; split settled exactly once (buyer 9997.00, store 10003.00)');

        // ------------------------------------------------------------------
        section('Scene E — buyer contests, store accepts the contest (real assistants)');
        // ------------------------------------------------------------------
        const sceneE = await prepareReceiptReady(page, buyerKey, storeKey);
        const idE = sceneE.id;
        await page.getByPlaceholder('Describe the delivery problem in one short sentence').fill('The box arrived crushed.');
        await page.getByRole('button', { name: 'Contest delivery', exact: true }).click();
        await waitStatus(page, 'Delivery contested', 60000);
        await page.getByRole('button', { name: 'Store accepts the contest (refund buyer)' }).click();
        await waitStatus(page, 'Contested · settled', 60000);
        await page.getByRole('heading', { name: 'Contest accepted — buyer refunded' }).waitFor({ timeout: 15000 });
        const finalE = (await api(`/api/assistant/negotiations/${idE}`, { key: buyerKey })).body.negotiation;
        assert(finalE.status === 'settled' && finalE.deal.settlementOutcome === 'contest_accepted', 'scene E must settle as contest accepted');
        assert(finalE.deal.balances.buyerXlm === '10000.00' && finalE.deal.balances.storeXlm === '10000.00', 'scene E balances mismatch');
        assert(Boolean(finalE.deal.links.contest && finalE.deal.links.contestAccept), 'scene E links missing');
        pass('scene E: store accepted the contest; buyer refunded the amount and the guarantee returned to the store (both 10000.00)');

        // ------------------------------------------------------------------
        section('Scene F — buyer contests, buyer withdraws (real assistants)');
        // ------------------------------------------------------------------
        const sceneF = await prepareReceiptReady(page, buyerKey, storeKey);
        const idF = sceneF.id;
        await page.getByPlaceholder('Describe the delivery problem in one short sentence').fill('Wrong color arrived.');
        await page.getByRole('button', { name: 'Contest delivery', exact: true }).click();
        await waitStatus(page, 'Delivery contested', 60000);
        await page.getByRole('button', { name: 'Buyer withdraws the contest (release to store)' }).click();
        await waitStatus(page, 'Delivered · released', 60000);
        await page.getByRole('heading', { name: 'Contest withdrawn — released to store' }).waitFor({ timeout: 15000 });
        const finalF = (await api(`/api/assistant/negotiations/${idF}`, { key: buyerKey })).body.negotiation;
        assert(finalF.status === 'released' && finalF.deal.settlementOutcome === 'withdrawn', 'scene F must settle as withdrawn');
        assert(finalF.deal.buyerReceived === true, 'scene F must settle as released/confirmed');
        assert(finalF.deal.balances.buyerXlm === '9990.00' && finalF.deal.balances.storeXlm === '10010.00', 'scene F balances mismatch');
        assert(Boolean(finalF.deal.links.contest && finalF.deal.links.contestWithdraw), 'scene F links missing');
        pass('scene F: buyer withdrew the contest; the deal settled as released, paying the store amount plus guarantee (buyer 9990.00, store 10010.00)');

        // ------------------------------------------------------------------
        section('Owner decline locks nothing');
        // ------------------------------------------------------------------
        const openC = await api('/api/assistant/negotiations', {
            method: 'POST',
            key: buyerKey,
            body: { item: 'Tactile mechanical keyboard', spendingCapXlm: 10 },
        });
        const idC = openC.body.negotiation.id;
        await api(`/api/assistant/negotiations/${idC}/join`, {
            method: 'POST',
            key: storeKey,
            body: { rules: { listPriceXlm: 12, floorPriceXlm: 9, deliveryDeadlineSeconds: 1800, guaranteePercent: 20 } },
        });
        const propC = await api(`/api/assistant/negotiations/${idC}/proposals`, {
            method: 'POST',
            key: storeKey,
            body: { priceXlm: 10, deadlineSeconds: 120 },
        });
        await api(`/api/assistant/negotiations/${idC}/accept`, {
            method: 'POST',
            key: buyerKey,
            body: { proposalId: propC.body.negotiation.proposals[0].id },
        });
        await page.getByRole('button', { name: 'Decline', exact: true }).waitFor({ timeout: 20000 });
        await page.getByRole('button', { name: 'Decline', exact: true }).click();
        await waitStatus(page, 'Declined', 30000);
        const declinedC = await api(`/api/assistant/negotiations/${idC}`, { key: buyerKey });
        assert(declinedC.body.negotiation.status === 'declined', 'status must be declined');
        assert(Object.keys(declinedC.body.negotiation.deal.links).length === 0, 'declined deal must have no tx links');
        assert(declinedC.body.negotiation.deal.balances === null, 'declined deal must not have balances/locks');
        assert((await txLinks(page).count()) === 0, 'page must show no transaction link after decline');
        pass('owner declined on the page: negotiation ended declined, nothing locked, no transaction link');

        // ------------------------------------------------------------------
        section('Key revocation and regeneration (DB-005)');
        // ------------------------------------------------------------------
        await page.getByRole('tab', { name: 'Assistant keys' }).click();
        const storeRow = page.locator(`[data-assistant-name="${storeName}"]`);
        await storeRow.getByRole('button', { name: 'Revoke' }).click();
        await storeRow.getByText('Revoked', { exact: true }).waitFor({ timeout: 10000 });
        const revokedCall = await api('/api/assistant/me', { key: storeKey });
        assert(revokedCall.status === 401, 'revoked key must be refused immediately');
        const buyerStill = await api('/api/assistant/me', { key: buyerKey });
        assert(buyerStill.status === 200, 'other assistant key must keep working');
        pass('owner revoked the store key on the page: revoked key refused immediately (401), buyer key still works');

        const previousKeyText = (await page.getByTestId('assistant-key').count())
            ? (await page.getByTestId('assistant-key').innerText()).trim()
            : '';
        const [regenResponse] = await Promise.all([
            page.waitForResponse(
                (r) => r.url().includes('/regenerate') && r.request().method() === 'POST',
            ),
            storeRow.getByRole('button', { name: 'New key' }).click(),
        ]);
        assert(regenResponse.status() === 200, 'key regeneration failed');
        await page.waitForFunction(
            ({ previous }) => {
                const el = document.querySelector('[data-testid="assistant-key"]');
                const text = el?.textContent?.trim() ?? '';
                return text.startsWith('dbk_') && text !== previous;
            },
            { previous: previousKeyText },
            { timeout: 10000 },
        );
        const newStoreKey = (await page.getByTestId('assistant-key').innerText()).trim();
        const oldStoreKeyCall = await api('/api/assistant/me', { key: storeKey });
        assert(oldStoreKeyCall.status === 401, 'old key must stop working after regeneration');
        const newStoreCall = await api('/api/assistant/me', { key: newStoreKey });
        assert(newStoreCall.status === 200 && newStoreCall.body.assistant.role === 'store', 'new key must work');
        pass('owner generated a new store key on the page: old key refused, new key works');

        assert(pageErrors.length === 0, `page errors: ${pageErrors.join(' | ')}`);
        pass('no browser page errors or console errors during the whole run');

        console.log('\nAll real-assistant checks passed: Scenes A-F (delivery, deadline refund, silence release, contest split/accept/withdraw), refusals, decline, revocation and regeneration.\n');
    } finally {
        await browser.close();
    }
}

main().catch((err) => {
    console.error(`\nFAILED: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
});
