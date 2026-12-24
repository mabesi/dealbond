import { expect, test } from '@playwright/test';

test('DealBond demo landing page shows the negotiation and approval flow', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'DealBond', exact: true })).toBeAttached();
    await expect(
        page.getByText('Your agent makes the deal. Stellar makes sure both sides keep it.').first(),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What is DealBond?' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tools used' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Scene A · Delivery confirmed' })).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Scene B · Deadline missed · guarantee' }),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Scene C · Delivered on time · buyer silent' }),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Scene D · Delivered on time · buyer contests' }),
    ).toBeVisible();
    await expect(page.getByRole('tab', { name: 'How it works' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await expect(page.getByRole('button', { name: 'Start negotiation' })).toHaveCount(0);

    // The demo lives in its own tab and does not mix with the explanation.
    await page.getByRole('tab', { name: 'Live demo' }).click();
    await expect(page.getByText('The two assistants negotiate')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start negotiation' })).toBeVisible();
    await expect(
        page.getByRole('heading', { name: "Store's price and delivery rules" }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What is DealBond?' })).toHaveCount(0);
});
