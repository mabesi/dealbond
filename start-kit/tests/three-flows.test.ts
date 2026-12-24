import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
    { name: 'desktop', width: 1280, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
];

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
    const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

for (const viewport of VIEWPORTS) {
    test(`three optional flows are selectable and the unconfigured passkey state is explicit (${viewport.name})`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.route('**/api/send', (route) =>
            route.fulfill({ json: { ok: true, configured: false } }),
        );
        await page.goto('/');
        await page.getByRole('tab', { name: 'Live demo' }).click();

        const modeGroup = page.getByRole('group', { name: 'Demo mode' });
        const simulated = modeGroup.getByRole('button', { name: 'Simulated scene' });
        const real = modeGroup.getByRole('button', { name: 'Real assistants' });
        const passkey = modeGroup.getByRole('button', { name: 'Passkey approval' });
        await expect(simulated).toHaveAttribute('aria-pressed', 'true');
        await expect(real).toHaveAttribute('aria-pressed', 'false');
        await expect(passkey).toHaveAttribute('aria-pressed', 'false');
        await expect(page.getByText('1. The two assistants negotiate')).toBeVisible();

        // Real assistants flow still works.
        await real.click();
        await expect(real).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('tab', { name: 'Assistant keys' })).toBeVisible();

        // Passkey flow with the relayer not configured: honest state, stops at signature.
        await passkey.click();
        await expect(passkey).toHaveAttribute('aria-pressed', 'true');
        await expect(
            page.getByRole('heading', { name: '1. Disposable passkey account' }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: '2. Readable approval summary' }),
        ).toBeVisible();
        await expect(
            page.getByRole('status').filter({ hasText: 'Relayer not configured' }),
        ).toBeVisible();
        await expect(
            page.getByText(
                'the flow stops at the signature: nothing is submitted and no deal opens',
            ),
        ).toBeVisible();
        const signOnly = page.getByRole('button', {
            name: 'Sign approval with passkey (not submitted)',
        });
        await expect(signOnly).toBeVisible();
        await expect(signOnly).toBeDisabled();
        await expect(
            page.getByText('Browser note: use Chrome for a device passkey or QR code sign-in.'),
        ).toBeVisible();
        await expect(page.getByText('Tactile mechanical keyboard')).toBeVisible();
        await expect(page.getByText('2 minutes after a timely receipt')).toBeVisible();
        await expectNoHorizontalOverflow(page);

        // The passkey flow is fully translated to Portuguese too.
        await page.getByRole('button', { name: 'Português', exact: true }).click();
        const ptPasskey = page
            .getByRole('group', { name: 'Modo da demo' })
            .getByRole('button', { name: 'Aprovação com passkey' });
        await ptPasskey.click();
        await expect(
            page.getByRole('heading', { name: '1. Conta descartável com passkey' }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: '2. Resumo legível da aprovação' }),
        ).toBeVisible();
        await expect(
            page.getByRole('status').filter({ hasText: 'Relayer não configurada' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Assinar aprovação com passkey (sem envio)' }),
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await page.getByRole('button', { name: 'English', exact: true }).click();
        await expect(
            page.getByRole('heading', { name: '1. Disposable passkey account' }),
        ).toBeVisible();
    });
}

test('configured relayer state shows the submit path on the passkey flow', async ({ page }) => {
    await page.route('**/api/send', (route) =>
        route.fulfill({ json: { ok: true, configured: true } }),
    );
    await page.goto('/');
    await page.getByRole('tab', { name: 'Live demo' }).click();
    await page
        .getByRole('group', { name: 'Demo mode' })
        .getByRole('button', { name: 'Passkey approval' })
        .click();
    await expect(
        page.getByRole('status').filter({ hasText: 'OpenZeppelin relayer configured' }),
    ).toBeVisible();
    await expect(
        page.getByText(
            'The signed approval will be submitted to Stellar testnet through the OpenZeppelin relayer.',
        ),
    ).toBeVisible();
    await expect(page.getByText('Relayer not configured')).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Approve with passkey and submit' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Approve with passkey and submit' }),
    ).toBeDisabled();
});

test('protected /api/send rejects foreign payloads with exact plain errors', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(async () => {
        const foreign = await fetch('/api/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ func: 'not-xdr', auth: ['not-xdr'] }),
        });
        const foreignBody = await foreign.json();
        const shape = await fetch('/api/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ xdr: 'AAAA' }),
        });
        const shapeBody = await shape.json();
        const status = await fetch('/api/send');
        const statusBody = await status.json();
        return {
            foreignStatus: foreign.status,
            foreignBody,
            shapeStatus: shape.status,
            shapeBody,
            status: status.status,
            statusBody,
        };
    });
    expect(result.foreignStatus).toBe(400);
    expect(result.foreignBody.ok).toBe(false);
    expect(result.foreignBody.code).toBe('INVALID_PAYLOAD_XDR');
    expect(result.foreignBody.message).toBe('The approval payload is not valid Stellar XDR.');
    expect(result.foreignBody.message).not.toContain('{');
    expect(result.shapeStatus).toBe(400);
    expect(result.shapeBody.code).toBe('INVALID_PAYLOAD_SHAPE');
    expect(result.shapeBody.message).toContain(
        'accepts only one signed DealBond passkey approval payload',
    );
    expect(result.status).toBe(200);
    expect(typeof result.statusBody.configured).toBe('boolean');
});
