import { expect, test, type Page } from '@playwright/test';

const HASH = (char: string) => char.repeat(64);
const STORE = 'GA2N2U6BY466RLFXAAWD7QJY2P2VCE7YQC335UXLVEYHFIYN6PVRWBAY';
const BUYER = 'GBMZ6E3HUCD5UHOPYYBXDRUHG3JPCHLVF23ZUNHKB4SM4Q3PXTGY4JH5';
const CONTRACT = 'CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX';

type ApiCall = { path: string; body: Record<string, unknown> | null };

function negotiation(scenario: 'delivered' | 'missed' | 'silence' | 'contest') {
    return {
        ok: true,
        outcome: {
            capXlm: 10,
            scenario,
            messages: [
                { from: 'store', text: 'Store assistant: "Rules as data."' },
                { from: 'buyer', text: 'Buyer assistant: "Deal agreed."' },
            ],
            agreed: true,
            needsCapApproval: false,
            priceXlm: 10,
            guaranteeXlm: 2,
            deadlineSeconds: scenario === 'missed' ? 20 : 1800,
            deadlineLabel:
                scenario === 'missed'
                    ? '20 seconds after you approve (short demo deadline)'
                    : '30 minutes after you approve',
            inspectionWindowSeconds: scenario === 'silence' ? 20 : 120,
            inspectionWindowLabel:
                scenario === 'silence'
                    ? '20 seconds after a timely receipt (short demo window)'
                    : '2 minutes after a timely receipt',
        },
        addresses: { buyer: BUYER, store: STORE },
        approval: {
            amountXlm: '10.00',
            guaranteeXlm: '2.00',
            destinationLabel: "the store assistant's wallet",
            destinationAddress: STORE,
            deadlineLabel:
                scenario === 'missed'
                    ? '20 seconds after you approve (short demo deadline)'
                    : '30 minutes after you approve',
            inspectionWindowSeconds: scenario === 'silence' ? 20 : 120,
            inspectionWindowLabel:
                scenario === 'silence'
                    ? '20 seconds after a timely receipt (short demo window)'
                    : '2 minutes after a timely receipt',
            plainLines: ['You are approving a payment of 10.00 XLM.'],
        },
    };
}

function dealView(
    scenario: 'delivered' | 'missed' | 'silence' | 'contest',
    overrides: Record<string, unknown> = {},
) {
    const deadline =
        scenario === 'missed'
            ? Math.floor(Date.now() / 1000) - 5
            : Math.floor(Date.now() / 1000) + 1800;
    return {
        id: 9,
        item: 'Tactile mechanical keyboard',
        priceXlm: '10.00',
        guaranteeXlm: '2.00',
        deadline,
        deadlineIso: new Date(deadline * 1000).toISOString(),
        dealHash: HASH('a'),
        status: 'open',
        scenario,
        buyerAddress: BUYER,
        storeAddress: STORE,
        contractId: CONTRACT,
        inspectionWindowSeconds: scenario === 'silence' ? 20 : 120,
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
}

async function mockApi(
    page: Page,
    scenario: 'delivered' | 'missed' | 'silence' | 'contest',
    calls: ApiCall[],
): Promise<void> {
    await page.route('**/api/demo/**', async (route) => {
        const url = new URL(route.request().url());
        const path = url.pathname.split('/').pop() ?? '';
        let body: Record<string, unknown> | null = null;
        try {
            body = route.request().postDataJSON();
        } catch {
            body = null;
        }
        calls.push({ path, body });

        if (path === 'negotiate') {
            return route.fulfill({ json: negotiation(scenario) });
        }
        if (path === 'approve') {
            return route.fulfill({ json: { ok: true, deal: dealView(scenario) } });
        }
        if (path === 'deliver') {
            const receiptAt = Math.floor(Date.now() / 1000);
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        receiptAt,
                        inspectionEndsAt: scenario === 'silence' ? receiptAt - 5 : receiptAt + 120,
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
                    deal: dealView(scenario, {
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
        if (path === 'contest') {
            const now = Math.floor(Date.now() / 1000);
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        inspectionEndsAt: now + 120,
                        contestReason: 'The keyboard arrived with a cracked case.',
                        contestReasonHash: HASH('7'),
                        contestedAt: now,
                        tx: { open: HASH('1'), receipt: HASH('2'), contest: HASH('6') },
                    }),
                },
            });
        }
        if (path === 'split-propose') {
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        contestReason: 'The keyboard arrived with a cracked case.',
                        contestReasonHash: HASH('7'),
                        contestedAt: Math.floor(Date.now() / 1000) - 2,
                        splitBps: 7000,
                        splitProposedBy: 'buyer',
                        tx: {
                            open: HASH('1'),
                            receipt: HASH('2'),
                            contest: HASH('6'),
                            splitPropose: HASH('8'),
                        },
                    }),
                },
            });
        }
        if (path === 'split-accept') {
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        status: 'settled',
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        contestReason: 'The keyboard arrived with a cracked case.',
                        contestReasonHash: HASH('7'),
                        contestedAt: Math.floor(Date.now() / 1000) - 3,
                        splitBps: 7000,
                        splitProposedBy: 'buyer',
                        settlement: {
                            outcome: 'split',
                            buyerShareXlm: '7.00',
                            storeShareXlm: '3.00',
                            guaranteeXlm: '2.00',
                        },
                        tx: {
                            open: HASH('1'),
                            receipt: HASH('2'),
                            contest: HASH('6'),
                            splitPropose: HASH('8'),
                            splitSettle: HASH('9'),
                        },
                        balances: { buyerXlm: '9997.00', storeXlm: '10003.00', lockedXlm: '0.00' },
                    }),
                },
            });
        }
        if (path === 'inspection-release') {
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        status: 'released',
                        buyerReceived: false,
                        receiptHash: HASH('b'),
                        receiptSignature: HASH('c') + HASH('c'),
                        receiptText: '{}',
                        tx: {
                            open: HASH('1'),
                            receipt: HASH('2'),
                            inspectionRelease: HASH('5'),
                        },
                        balances: { buyerXlm: '9990.00', storeXlm: '10010.00', lockedXlm: '0.00' },
                    }),
                },
            });
        }
        if (path === 'claim') {
            return route.fulfill({
                json: {
                    ok: true,
                    deal: dealView(scenario, {
                        status: 'refunded',
                        tx: { open: HASH('1'), refund: HASH('4') },
                        balances: { buyerXlm: '10002.00', storeXlm: '9998.00', lockedXlm: '0.00' },
                    }),
                },
            });
        }
        return route.fulfill({ json: { ok: false, message: 'unexpected call' } });
    });
}

test('missed-deadline scene: nothing happens before the owner approves', async ({ page }) => {
    const calls: ApiCall[] = [];
    await mockApi(page, 'missed', calls);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();

    await page.getByRole('button', { name: /Deadline missed/ }).click();
    await page.getByRole('button', { name: 'Start negotiation' }).click();

    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({
        timeout: 15000,
    });
    await expect(page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Decline' })).toBeVisible();

    // Give any timer a chance to fire: no approval, lock or claim may happen.
    await page.waitForTimeout(2000);
    expect(calls.map((c) => c.path)).toEqual(['negotiate']);
    await expect(page.getByText('The deal on Stellar testnet')).toHaveCount(0);
    await expect(page.getByText('Deadline missed — refunded with guarantee')).toHaveCount(0);
    await expect(page.locator('a[href*="stellar.expert"]')).toHaveCount(0);

    // Decline locks nothing either.
    await page.getByRole('button', { name: 'Decline' }).click();
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(calls.map((c) => c.path)).toEqual(['negotiate']);

    // Explicit approval sends the terms shown; only then does the escrow open.
    await page.getByRole('button', { name: 'Start negotiation' }).click();
    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await expect(page.getByText('The deal on Stellar testnet')).toBeVisible();
    expect(calls[2]?.path).toBe('approve');
    expect(calls[2]?.body).toEqual({ approved: true, scenario: 'missed', capXlm: 10 });

    // The open-escrow transaction link appears immediately (live section
    // and, after the refund, the final receipt).
    await expect(page.locator(`a[href$="/tx/${HASH('1')}"]`).first()).toContainText(
        'Escrow opened (two locks)',
    );

    // After approval, the expired deadline auto-claims the refund and shows its link.
    await expect
        .poll(() => calls.map((c) => c.path))
        .toEqual(['negotiate', 'negotiate', 'approve', 'claim']);
    await expect(page.getByText('Deadline missed — refunded with guarantee')).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('4')}"]`).first()).toContainText(
        'Deadline missed — refund with guarantee',
    );
});

test('delivery scene: every step gets its explorer link as it happens', async ({ page }) => {
    const calls: ApiCall[] = [];
    await mockApi(page, 'delivered', calls);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();

    await page.getByRole('button', { name: 'Start negotiation' }).click();
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({
        timeout: 15000,
    });
    await expect(page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]')).toHaveCount(0);

    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await expect(page.getByText('The deal on Stellar testnet')).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('1')}"]`).first()).toContainText(
        'Escrow opened (two locks)',
    );
    await expect(page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]')).toHaveCount(1);

    await page.getByRole('button', { name: /Store delivers and signs the receipt/ }).click();
    await expect(page.getByText('Store delivered a signed receipt')).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('2')}"]`).first()).toContainText(
        "Store's signed receipt recorded",
    );
    await expect(page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]')).toHaveCount(2);

    await page.getByRole('button', { name: /Confirm "received" and release payment/ }).click();
    await expect(page.getByText('Delivered and paid')).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('3')}"]`).first()).toContainText(
        'Buyer confirmed "received" — payment released',
    );
    expect(calls.map((c) => c.path)).toEqual(['negotiate', 'approve', 'deliver', 'confirm']);
    expect(calls[1]?.body).toEqual({ approved: true, scenario: 'delivered', capXlm: 10 });
});

test('silence scene: timely receipt, buyer stays silent, inspection release pays the store', async ({
    page,
}) => {
    const calls: ApiCall[] = [];
    await mockApi(page, 'silence', calls);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();

    await page.getByRole('button', { name: /Delivered on time · buyer silent/ }).click();
    await page.getByRole('button', { name: 'Start negotiation' }).click();
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({
        timeout: 15000,
    });
    expect(calls.map((c) => c.path)).toEqual(['negotiate']);

    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await expect(page.getByText('The deal on Stellar testnet')).toBeVisible();
    await page.getByRole('button', { name: /Store delivers and signs the receipt/ }).click();
    await expect(
        page.getByText('Store delivered a signed receipt on time — inspection window open'),
    ).toBeVisible();

    // No confirm click: after the window ends the page auto-claims the
    // inspection release and shows its own link.
    await expect
        .poll(() => calls.map((c) => c.path))
        .toEqual(['negotiate', 'approve', 'deliver', 'inspection-release']);
    await expect(
        page.getByRole('heading', { name: 'Inspection window ended — store paid' }),
    ).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('5')}"]`).first()).toContainText(
        'Inspection window ended — silence released payment to the store',
    );
});

test('contest scene: buyer contests, both sides agree a 70/30 split', async ({ page }) => {
    const calls: ApiCall[] = [];
    await mockApi(page, 'contest', calls);
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();

    await page.getByRole('button', { name: /Delivered on time · buyer contests/ }).click();
    await page.getByRole('button', { name: 'Start negotiation' }).click();
    await expect(
        page.getByRole('heading', { name: 'Readable agreement', exact: true }),
    ).toBeVisible({
        timeout: 15000,
    });
    await page.getByRole('button', { name: /Approve and lock 10\.00 XLM/ }).click();
    await expect(page.getByText('The deal on Stellar testnet')).toBeVisible();
    await page.getByRole('button', { name: /Store delivers and signs the receipt/ }).click();
    await expect(
        page.getByText('Store delivered a signed receipt on time — inspection window open'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Buyer contests the delivery' }).click();
    await expect(page.getByText('Delivery contested — automatic outcomes frozen')).toBeVisible();
    await expect(page.getByText('The keyboard arrived with a cracked case.').first()).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('6')}"]`).first()).toContainText(
        'Buyer contested delivery — reason hash recorded',
    );

    await page.getByRole('button', { name: 'Buyer proposes 70/30 split' }).click();
    await expect(page.getByRole('button', { name: 'Store accepts the 70/30 split' })).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('8')}"]`).first()).toContainText(
        'Mutual split proposal recorded',
    );

    await page.getByRole('button', { name: 'Store accepts the 70/30 split' }).click();
    await expect(
        page.getByRole('heading', { name: 'Contested delivery settled by mutual split' }),
    ).toBeVisible();
    await expect(page.getByText('7.00 XLM').first()).toBeVisible();
    await expect(page.locator(`a[href$="/tx/${HASH('9')}"]`).first()).toContainText(
        'Split accepted — payment settled',
    );
    expect(calls.map((c) => c.path)).toEqual([
        'negotiate',
        'approve',
        'deliver',
        'contest',
        'split-propose',
        'split-accept',
    ]);
});
