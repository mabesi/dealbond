import { expect, test } from '@playwright/test';

test('/passkey-test renders readable colors, browser note and status', async ({ page }) => {
    await page.goto('/passkey-test');

    await expect(
        page.getByRole('heading', { name: 'DealBond passkey test', exact: true }),
    ).toBeVisible();
    const note = page.getByRole('region', { name: 'Browser note' });
    await expect(note).toBeVisible();
    await expect(note).toContainText('Chrome is the supported browser');
    await expect(note).toContainText('device passkey and QR code');
    await expect(note).toContainText('Firefox asks for a physical security key');

    await expect(page.getByRole('heading', { name: '1. Disposable account' })).toBeVisible();
    await expect(page.getByText('Ready. Create the disposable account to start.')).toBeVisible();

    const colors = await page.evaluate(() => {
        const main = document.querySelector('main')!;
        const card = [...document.querySelectorAll('main section')].find((section) =>
            section.textContent?.includes('1. Disposable account'),
        )!;
        const input = card.querySelector('input[type="text"]')!;
        const primaryButton = [...card.querySelectorAll('button')].find(
            (button) => button.textContent?.trim() === 'Create account with passkey',
        )!;
        const heading = card.querySelector('h2')!;
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d')!;
        const rgb = (color: string) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
            return [r, g, b] as [number, number, number];
        };
        const luminance = (color: string) => {
            const [r, g, b] = rgb(color).map((value) => {
                const normalized = value / 255;
                return normalized <= 0.03928
                    ? normalized / 12.92
                    : ((normalized + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = (fg: string, bg: string) => {
            const a = luminance(fg);
            const b = luminance(bg);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        };
        const mainStyle = getComputedStyle(main);
        const cardStyle = getComputedStyle(card);
        const inputStyle = getComputedStyle(input);
        const buttonStyle = getComputedStyle(primaryButton);
        const headingStyle = getComputedStyle(heading);
        return {
            mainBackground: mainStyle.backgroundColor,
            mainBackgroundImage: mainStyle.backgroundImage,
            cardBackground: cardStyle.backgroundColor,
            inputBackground: inputStyle.backgroundColor,
            buttonBackground: buttonStyle.backgroundColor,
            mainContrast: contrast(mainStyle.color, mainStyle.backgroundColor),
            cardContrast: contrast(cardStyle.color, cardStyle.backgroundColor),
            headingContrast: contrast(headingStyle.color, cardStyle.backgroundColor),
            inputContrast: contrast(inputStyle.color, inputStyle.backgroundColor),
            buttonContrast: contrast(buttonStyle.color, buttonStyle.backgroundColor),
        };
    });

    expect(colors.mainBackground).toBe('rgb(250, 247, 242)');
    expect(colors.mainBackgroundImage).toBe('none');
    expect(colors.cardBackground).toBe('rgb(255, 255, 255)');
    expect(colors.inputBackground).toBe('rgb(255, 255, 255)');
    expect(colors.buttonBackground).toBe('rgb(179, 20, 31)');
    expect(colors.mainContrast).toBeGreaterThanOrEqual(4.5);
    expect(colors.cardContrast).toBeGreaterThanOrEqual(4.5);
    expect(colors.headingContrast).toBeGreaterThanOrEqual(4.5);
    expect(colors.inputContrast).toBeGreaterThanOrEqual(4.5);
    expect(colors.buttonContrast).toBeGreaterThanOrEqual(4.5);

    // The missing-argument failure is gone from the page: the summary includes
    // the inspection window term and the form is ready for the owner's click.
    await expect(page.getByText('Inspection window')).toBeVisible();
    await expect(page.getByText('2 minutes after a timely receipt')).toBeVisible();
});
