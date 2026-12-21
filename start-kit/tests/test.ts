import { expect, test } from '@playwright/test';

test('DealBond demo landing page shows the negotiation and approval flow', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'DealBond', exact: true })).toBeAttached();
    await expect(
        page.getByText('Your agent makes the deal. Stellar makes sure both sides keep it.'),
    ).toBeVisible();
    await expect(page.getByText('The two assistants negotiate')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start negotiation' })).toBeVisible();
    await expect(page.getByText('Store rules — data, not instructions')).toBeVisible();
});
