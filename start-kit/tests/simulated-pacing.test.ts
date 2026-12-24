import { expect, test, type Page } from '@playwright/test';

const HASH = (char: string) => char.repeat(64);
const STORE = 'GA2N2U6BY466RLFXAAWD7QJY2P2VCE7YQC335UXLVEYHFIYN6PVRWBAY';
const BUYER = 'GBMZ6E3HUCD5UHOPYYBXDRUHG3JPCHLVF23ZUNHKB4SM4Q3PXTGY4JH5';
const CONTRACT = 'CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC';

type TimedCall = { path: string; at: number };

async function mockDelivered(page: Page, calls: TimedCall[], messageCount = 1) {
    const negotiation = {
        ok: true,
        outcome: {
            capXlm: 10,
            scenario: 'delivered',
            messages: Array.from({ length: messageCount }, (_, index) => ({
                from: index % 2 === 0 ? 'store' : 'buyer',
                text: `${index % 2 === 0 ? 'Store' : 'Buyer'} assistant: "Dialogue line ${index + 1}."`,
            })),
            agreed: true,
            needsCapApproval: false,
            priceXlm: 10,
            guaranteeXlm: 2,
            deadlineSeconds: 1800,
            deadlineLabel: '30 minutes after you approve',
            inspectionWindowSeconds: 120,
            inspectionWindowLabel: '2 minutes after a timely receipt',
        },
        addresses: { buyer: BUYER, store: STORE },
        approval: {
            amountXlm: '10.00',
            guaranteeXlm: '2.00',
            destinationLabel: "the store assistant's wallet",
            destinationAddress: STORE,
            deadlineLabel: '30 minutes after you approve',
            inspectionWindowSeconds: 120,
            inspectionWindowLabel: '2 minutes after a timely receipt',
            plainLines: ['You are approving a payment of 10.00 XLM.'],
        },
    };
    const dealView = (overrides: Record<string, unknown> = {}) => {
        const deadline = Math.floor(Date.now() / 1000) + 1800;
        return {
            id: 9,
            item: 'Tactile mechanical keyboard',
            priceXlm: '10.00',
            guaranteeXlm: '2.00',
            deadline,
            deadlineIso: new Date(deadline * 1000).toISOString(),
            dealHash: HASH('a'),
            status: 'open',
            scenario: 'delivered',
            buyerAddress: BUYER,
            storeAddress: STORE,
            contractId: CONTRACT,
            inspectionWindowSeconds: 120,
            receiptAt: null,
            inspectionEndsAt: null,
            buyerReceived: false,
            receiptHash: null,
            receiptSignature: null,
            receiptText: null,
            contestReason: null,
            contestReasonHash: null,
            contestedAt: null,
            splitBps: null,
            splitProposedBy: null,
            settlement: null,
            tx: { open: HASH('1') },
            txMode: 'sponsored',
            balances: { buyerXlm: '9990.00', storeXlm: '9998.00', lockedXlm: '12.00' },
            ...overrides,
        };
    };
    await page.route('**/api/demo/**', async (route) => {
        const path = new URL(route.request().url()).pathname.split('/').pop() ?? '';
        calls.push({ path, at: Date.now() });
        if (path === 'negotiate') return route.fulfill({ json: negotiation });
        if (path === 'approve') return route.fulfill({ json: { ok: true, deal: dealView() } });
        if (path === 'deliver') {
            const receiptAt = Math.floor(Date.now() / 1000);
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView({
                        receiptAt,
                        inspectionEndsAt: receiptAt + 120,
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        tx: { open: HASH('1'), receipt: HASH('2') },
                    }),
                },
            });
        }
        if (path === 'confirm') {
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView({
                        status: 'released',
                        buyerReceived: true,
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        tx: { open: HASH('1'), receipt: HASH('2'), release: HASH('3') },
                        balances: { buyerXlm: '9990.00', storeXlm: '10010.00', lockedXlm: '0.00' },
                    }),
                },
            });
        }
        return route.fulfill({ json: { ok: false, message: 'unexpected call' } });
    });
}

test('simulated flow spaces each automatic stage by about 3 seconds and shows results as they happen', async ({
    page,
}) => {
    const calls: TimedCall[] = [];
    await mockDelivered(page, calls);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();
    await page.getByRole('button', { name: 'Start negotiation' }).click();
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({ timeout: 9000 });
    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await expect(page.getByText('The deal on Stellar testnet')).toBeVisible();

    // Nothing advances immediately: the next stage waits about 3 seconds.
    await page.waitForTimeout(600);
    expect(calls.map((c) => c.path)).toEqual(['negotiate', 'approve']);
    await expect(page.getByText('Delivered and paid')).toHaveCount(0);

    // Delivery happens automatically, then its result is visible before the next stage.
    await expect.poll(() => calls.map((c) => c.path), { timeout: 7000 }).toContain('deliver');
    await expect(page.getByText('Store delivered a signed receipt')).toBeVisible();
    expect(calls.map((c) => c.path)).toEqual(['negotiate', 'approve', 'deliver']);

    // Confirmation happens automatically about 3 seconds later and completes the scene.
    await expect(page.getByRole('heading', { name: 'Delivered and paid' })).toBeVisible({
        timeout: 7000,
    });
    expect(calls.map((c) => c.path)).toEqual(['negotiate', 'approve', 'deliver', 'confirm']);

    const approveAt = calls[1].at;
    const deliverAt = calls[2].at;
    const confirmAt = calls[3].at;
    expect(deliverAt - approveAt).toBeGreaterThanOrEqual(2800);
    expect(confirmAt - deliverAt).toBeGreaterThanOrEqual(2800);
    expect(confirmAt - deliverAt).toBeLessThan(5000);
    await expect(page.locator(`a[href$="/tx/${HASH('3')}"]`).first()).toContainText(
        'Buyer confirmed "received" — payment released',
    );
});

test('assistant dialogue lines appear one at a time every 3 seconds, then a 3-second pause before approval', async ({
    page,
}) => {
    const calls: TimedCall[] = [];
    await mockDelivered(page, calls, 2);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();
    const startedAt = Date.now();
    await page.getByRole('button', { name: 'Start negotiation' }).click();

    // First line appears immediately; the second line and approval wait.
    await expect(page.getByText('Dialogue line 1.')).toBeVisible();
    await expect(page.getByText('Dialogue line 2.')).toHaveCount(0);
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toHaveCount(0);

    // Second line appears about 3 seconds after the first.
    await expect(page.getByText('Dialogue line 2.')).toBeVisible({ timeout: 6000 });
    const secondLineAt = Date.now();
    expect(secondLineAt - startedAt).toBeGreaterThanOrEqual(2700);
    expect(
        await page.getByRole('heading', { name: 'Readable agreement', exact: true }).count(),
    ).toBe(0);

    // Three-second pause after the last dialogue line before approval/transaction UI.
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({ timeout: 6000 });
    const approvalAt = Date.now();
    expect(approvalAt - secondLineAt).toBeGreaterThanOrEqual(2700);
    expect(approvalAt - secondLineAt).toBeLessThan(5000);
    expect(calls.map((c) => c.path)).toEqual(['negotiate']);
});

test('visitor-friendly store rules title in English and Portuguese', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();
    await expect(
        page.getByRole('heading', { name: "Store's price and delivery rules" }),
    ).toBeVisible();
    await expect(page.getByText('Store rules — data, not instructions')).toHaveCount(0);
    await page.getByRole('button', { name: 'Português', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: 'Preços e regras de entrega da loja' }),
    ).toBeVisible();
    await expect(page.getByText('Regras da loja — dados, não instruções')).toHaveCount(0);
});
