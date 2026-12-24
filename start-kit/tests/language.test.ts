import { expect, test, type Page } from '@playwright/test';

const HASH = (char: string) => char.repeat(64);
const STORE = 'GA2N2U6BY466RLFXAAWD7QJY2P2VCE7YQC335UXLVEYHFIYN6PVRWBAY';
const BUYER = 'GBMZ6E3HUCD5UHOPYYBXDRUHG3JPCHLVF23ZUNHKB4SM4Q3PXTGY4JH5';
const CONTRACT = 'CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC';

const VIEWPORTS = [
    { name: 'desktop', width: 1280, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
];

function negotiation() {
    return {
        ok: true,
        outcome: {
            capXlm: 10,
            scenario: 'delivered',
            messages: [
                { from: 'store', text: 'Store assistant: "Rules as data."' },
                { from: 'buyer', text: 'Buyer assistant: "Deal agreed."' },
            ],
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
}

function dealView(overrides: Record<string, unknown> = {}) {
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
}

async function mockDeliveredScene(page: Page): Promise<void> {
    await page.route('**/api/demo/**', async (route) => {
        const path = new URL(route.request().url()).pathname.split('/').pop() ?? '';
        if (path === 'negotiate') return route.fulfill({ json: negotiation() });
        if (path === 'approve') {
            return route.fulfill({ json: { ok: true, deal: dealView() } });
        }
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

async function mockOwnerEmpty(page: Page): Promise<void> {
    await page.route('**/api/owner/assistants', (route) =>
        route.fulfill({ json: { ok: true, assistants: [] } }),
    );
    await page.route('**/api/owner/negotiations', (route) =>
        route.fulfill({ json: { ok: true, negotiations: [] } }),
    );
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
    const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

for (const viewport of VIEWPORTS) {
    test(`language selector defaults to English, persists Portuguese and switches back (${viewport.name})`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/');

        // First visit, no stored choice: English.
        expect(await page.evaluate(() => localStorage.getItem('dealbond.lang'))).toBeNull();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(page).toHaveTitle(/Your agent makes the deal/);
        await expect(page.getByRole('heading', { name: 'What is DealBond?' })).toBeVisible();

        const group = page.getByRole('group', { name: 'Language' });
        await expect(group).toBeVisible();
        const english = group.getByRole('button', { name: 'English', exact: true });
        const portuguese = group.getByRole('button', { name: 'Português', exact: true });
        await expect(english).toHaveAttribute('aria-pressed', 'true');
        await expect(portuguese).toHaveAttribute('aria-pressed', 'false');
        await expect(english.locator('svg')).toBeVisible();
        await expect(portuguese.locator('svg')).toBeVisible();
        await expectNoHorizontalOverflow(page);

        // Switch to Portuguese: full page changes and lang is updated.
        await portuguese.click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
        await expect(page).toHaveTitle(/Seu agente faz o acordo/);
        await expect(page.getByRole('heading', { name: 'O que é o DealBond?' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'What is DealBond?' })).toHaveCount(0);
        await expect(page.getByRole('tab', { name: 'Como funciona' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        await expect(page.getByRole('button', { name: 'Português', exact: true })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveAttribute(
            'aria-pressed',
            'false',
        );
        await expect(page.getByRole('group', { name: 'Idioma' })).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('dealbond.lang'))).toBe('pt-BR');
        await expectNoHorizontalOverflow(page);

        // Reload keeps Portuguese.
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
        await expect(page.getByRole('heading', { name: 'O que é o DealBond?' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Português', exact: true })).toHaveAttribute(
            'aria-pressed',
            'true',
        );

        // Switch back to English.
        await page.getByRole('button', { name: 'English', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        await expect(page.getByRole('heading', { name: 'What is DealBond?' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'O que é o DealBond?' })).toHaveCount(0);
        expect(await page.evaluate(() => localStorage.getItem('dealbond.lang'))).toBe('en');
        await expectNoHorizontalOverflow(page);
    });

    test(`one full simulated scene is readable in Portuguese (${viewport.name})`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await mockDeliveredScene(page);
        await mockOwnerEmpty(page);
        await page.goto('/');
        await page.getByRole('button', { name: 'Português', exact: true }).click();
        await page.getByRole('tab', { name: 'Demo ao vivo' }).click();

        // A visitor-facing validation error is in Portuguese too.
        await page.locator('input[type="number"]').fill('0');
        await page.getByRole('button', { name: 'Iniciar negociação' }).click();
        await expect(
            page.getByText('Informe um teto de gasto entre 0,01 e 10.000 XLM.'),
        ).toBeVisible();
        await page.locator('input[type="number"]').fill('10');

        // Negotiation and readable agreement.
        await page.getByRole('button', { name: 'Iniciar negociação' }).click();
        await expect(page.getByRole('heading', { name: 'Acordo legível' })).toBeVisible({
            timeout: 15000,
        });
        await expect(page.getByText('Você está aprovando um pagamento de')).toBeVisible();
        await expect(
            page.getByText('O dinheiro vai para a carteira do assistente da loja'),
        ).toBeVisible();
        await expect(page.getByText('O assistente da loja trava 2.00 XLM (20%)')).toBeVisible();
        await expect(
            page.getByRole('button', { name: /Aprovar e travar 10\.00 XLM/ }),
        ).toBeVisible();
        await expect(page.getByRole('button', { name: 'Recusar' })).toBeVisible();
        await expectNoHorizontalOverflow(page);

        // Escrow lock and delivery receipt.
        await page.getByRole('button', { name: /Aprovar e travar 10\.00 XLM/ }).click();
        await expect(
            page.getByRole('heading', { name: 'O acordo na testnet Stellar' }),
        ).toBeVisible();
        await expect(page.getByText('Travado no escrow').first()).toBeVisible();
        await expect(
            page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]').first(),
        ).toContainText('Escrow aberto (duas travas)');
        await expect(
            page.getByText('As duas travas estão feitas. Agora: a loja entrega.'),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Loja entrega e assina o recibo' }).click();
        await expect(
            page.getByText('A loja entregou um recibo assinado no prazo', { exact: true }),
        ).toBeVisible();
        await expect(page.getByText('Hash do recibo:')).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Confirmar "recebi" e liberar o pagamento' }),
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);

        // Release to the store and final receipt.
        await page
            .getByRole('button', { name: 'Confirmar "recebi" e liberar o pagamento' })
            .click();
        await expect(page.getByRole('heading', { name: 'Entregue e pago' })).toBeVisible();
        await expect(page.getByText('Você pagou')).toBeVisible();
        await expect(page.getByText('Garantia da loja devolvida')).toBeVisible();
        await expect(
            page.locator('a[href*="stellar.expert/explorer/testnet/tx/"]').last(),
        ).toContainText('Comprador confirmou "recebi" — pagamento liberado');
        await expect(page.getByRole('button', { name: 'Iniciar nova negociação' })).toBeVisible();
        await expect(page.getByText('Delivered and paid')).toHaveCount(0);
        await expect(page.getByText('The deal on Stellar testnet')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Start negotiation' })).toHaveCount(0);
        await expectNoHorizontalOverflow(page);

        // Real-assistant tabs and labels are localized too.
        await page.getByRole('button', { name: 'Assistentes reais' }).click();
        await expect(
            page.getByRole('heading', { name: 'Chaves de conexão dos assistentes' }),
        ).toBeVisible();
        await expect(page.getByRole('button', { name: 'Gerar chave de conexão' })).toBeVisible();
        await expect(
            page.getByText('Nenhuma chave de assistente ainda.', { exact: false }),
        ).toBeVisible();
        await page.getByRole('tab', { name: 'Negociação' }).click();
        await expect(
            page.getByText('Aguardando assistentes reais iniciarem uma negociação…'),
        ).toBeVisible();
        await expect(page.getByText('Base da API:')).toBeVisible();
        await expectNoHorizontalOverflow(page);
    });
}

test('language selector is keyboard operable and announces the current language', async ({
    page,
}) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // Reach the selector using only the keyboard.
    let reached = false;
    for (let i = 0; i < 40; i += 1) {
        await page.keyboard.press('Tab');
        const activeLabel = await page.evaluate(
            () => document.activeElement?.getAttribute('aria-label') ?? '',
        );
        if (activeLabel === 'English') {
            reached = true;
            break;
        }
    }
    expect(reached, 'English language button should be reachable by keyboard').toBe(true);
    await expect(page.getByRole('button', { name: 'English', exact: true })).toBeFocused();

    // Move to Português with Tab and activate it with the keyboard.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Português', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.getByRole('button', { name: 'Português', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(page.getByRole('group', { name: 'Idioma' })).toBeVisible();
    await expect(page.locator('[aria-live="polite"]')).toHaveText('Idioma atual: Português');

    // Shift+Tab back to English and activate with Space.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'English', exact: true })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(page.locator('[aria-live="polite"]')).toHaveText('Current language: English');
});

test('real-assistant negotiation page is readable in Portuguese', async ({ page }) => {
    const deadline = Math.floor(Date.now() / 1000) + 1800;
    const realView = {
        id: 'neg_1',
        status: 'awaiting_approval',
        item: 'Tactile mechanical keyboard',
        spendingCapXlm: 12,
        buyerName: 'Comprador IA',
        storeName: 'Loja IA',
        rules: {
            listPriceXlm: 12,
            floorPriceXlm: 9,
            deliveryDeadlineSeconds: 1800,
            guaranteePercent: 20,
            inspectionWindowSeconds: 120,
        },
        proposals: [
            {
                id: 'prop_1',
                by: 'buyer',
                assistantName: 'Comprador IA',
                priceXlm: 9.5,
                deadlineSeconds: 1200,
                createdAt: Date.now(),
            },
        ],
        conversation: [
            {
                id: 'evt_1',
                kind: 'opened',
                by: 'buyer',
                assistantName: 'Comprador IA',
                priceXlm: 12,
                deadlineSeconds: null,
                code: null,
                message:
                    'Opened the negotiation for Tactile mechanical keyboard with a spending cap of 12 XLM.',
                createdAt: Date.now() - 4000,
            },
            {
                id: 'evt_2',
                kind: 'store_joined',
                by: 'store',
                assistantName: 'Loja IA',
                priceXlm: 12,
                deadlineSeconds: 1800,
                code: null,
                message: 'Joined with store rules.',
                createdAt: Date.now() - 3000,
            },
            {
                id: 'evt_3',
                kind: 'proposal',
                by: 'buyer',
                assistantName: 'Comprador IA',
                priceXlm: 9.5,
                deadlineSeconds: 1200,
                code: null,
                message: null,
                createdAt: Date.now() - 2000,
            },
            {
                id: 'evt_4',
                kind: 'proposal_refused',
                by: 'buyer',
                assistantName: 'Comprador IA',
                priceXlm: 20,
                deadlineSeconds: 1200,
                code: 'ABOVE_SPENDING_CAP',
                message:
                    "The proposed price of 20 XLM is above the buyer's spending cap of 12 XLM.",
                createdAt: Date.now() - 1500,
            },
            {
                id: 'evt_5',
                kind: 'accepted',
                by: 'store',
                assistantName: 'Loja IA',
                priceXlm: 9.5,
                deadlineSeconds: 1200,
                code: null,
                message: null,
                createdAt: Date.now() - 1000,
            },
        ],
        acceptedProposalId: 'prop_1',
        createdAt: Date.now() - 5000,
        updatedAt: Date.now() - 1000,
        contractId: CONTRACT,
        deal: {
            priceXlm: 9.5,
            guaranteeXlm: 1.9,
            deadlineSeconds: 1200,
            deadline,
            deadlineIso: new Date(deadline * 1000).toISOString(),
            dealHash: HASH('d'),
            buyerAddress: BUYER,
            storeAddress: STORE,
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
            settlementOutcome: null,
            splitShares: null,
            tx: { open: HASH('1') },
            links: {},
            txMode: 'sponsored',
            balances: null,
            declinedAt: null,
            refundAvailable: false,
            inspectionReleaseAvailable: false,
        },
    };
    await page.route('**/api/owner/assistants', (route) =>
        route.fulfill({ json: { ok: true, assistants: [] } }),
    );
    await page.route('**/api/owner/negotiations', (route) =>
        route.fulfill({ json: { ok: true, negotiations: [realView] } }),
    );
    await page.goto('/');
    await page.getByRole('button', { name: 'Português', exact: true }).click();
    await page.getByRole('tab', { name: 'Demo ao vivo' }).click();
    await page.getByRole('button', { name: 'Assistentes reais' }).click();
    await page.getByRole('tab', { name: 'Negociação' }).click();

    await expect(page.getByTestId('real-status')).toHaveText('Aguardando sua aprovação');
    await expect(page.getByRole('heading', { name: 'Acordo legível' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Teclado mecânico tátil' })).toBeVisible();
    await expect(page.getByText('Abertura da negociação de Teclado mecânico tátil')).toBeVisible();
    await expect(page.getByText('Entrou com as regras da loja:')).toBeVisible();
    await expect(
        page.getByText('Propõe 9.50 XLM com prazo de entrega de 20 minutos.'),
    ).toBeVisible();
    await expect(
        page.getByText(
            'O preço proposto de 20 XLM está acima do teto de gasto do comprador de 12 XLM.',
        ),
    ).toBeVisible();
    await expect(
        page.getByText('Aceitou 9.50 XLM com prazo de entrega de 20 minutos.'),
    ).toBeVisible();
    await expect(
        page.getByText('Você está aprovando um pagamento de 9.50 XLM pelo Teclado mecânico tátil.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Aprovar e travar 9\.50 XLM/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recusar' })).toBeVisible();
    await expect(page.getByText('Awaiting your approval')).toHaveCount(0);
    await expect(page.getByText('Approve and lock')).toHaveCount(0);
    await expect(page.getByText('You are approving a payment')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
});
