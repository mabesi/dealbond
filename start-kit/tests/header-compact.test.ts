import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
    { name: 'desktop', width: 1280, height: 900, headerMaxHeight: 72 },
    { name: 'mobile', width: 390, height: 844, headerMaxHeight: 60 },
];

async function boxes(page: Page) {
    return page.evaluate(() => {
        const header = document.querySelector('header')!;
        const logo = header.querySelector('img')!;
        const titleLink = header.querySelector('a[href*="dorahacks"]')!;
        const group = header.querySelector('[role="group"]')!;
        const github = header.querySelector('a[href*="github.com"]')!;
        const rect = (el: Element) => {
            const b = el.getBoundingClientRect();
            return {
                left: b.left,
                right: b.right,
                top: b.top,
                bottom: b.bottom,
                width: b.width,
                height: b.height,
            };
        };
        const hb = header.getBoundingClientRect();
        return {
            header: rect(header),
            logo: rect(logo),
            titleLink: rect(titleLink),
            group: rect(group),
            github: rect(github),
            headerTop: hb.top,
            headerBottom: hb.bottom,
            mainTop: document.querySelector('main')!.getBoundingClientRect().top,
            tabsTop: document.querySelector('[role="tablist"]')!.getBoundingClientRect().top,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
        };
    });
}

function overlaps(a: { left: number; right: number; top: number; bottom: number }, b: typeof a) {
    return (
        a.left < b.right - 0.5 &&
        b.left < a.right - 0.5 &&
        a.top < b.bottom - 0.5 &&
        b.top < a.bottom - 0.5
    );
}

for (const viewport of VIEWPORTS) {
    test(`compact header keeps logo, flags and GitHub on one line (${viewport.name})`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto('/');

        for (const lang of ['en', 'pt-BR'] as const) {
            if (lang === 'pt-BR') {
                await page.getByRole('button', { name: 'Português', exact: true }).click();
            }
            const header = page.locator('header');
            const group = header.getByRole('group', {
                name: lang === 'en' ? 'Language' : 'Idioma',
            });
            await expect(header).toBeVisible();
            await expect(group).toBeVisible();

            // One compact header row: everything sits within the logo line.
            const b = await boxes(page);
            expect(b.header.height).toBeLessThanOrEqual(viewport.headerMaxHeight);
            expect(b.scrollWidth).toBeLessThanOrEqual(b.innerWidth + 1);
            expect(b.tabsTop).toBeLessThanOrEqual(130);
            for (const part of [b.logo, b.titleLink, b.group, b.github]) {
                expect(part.top).toBeGreaterThanOrEqual(b.headerTop - 1);
                expect(part.bottom).toBeLessThanOrEqual(b.headerBottom + 1);
                expect(part.left).toBeGreaterThanOrEqual(0);
                expect(part.right).toBeLessThanOrEqual(viewport.width);
            }
            // Vertical centers stay close to the logo line (language group and GitHub).
            expect(
                Math.abs((b.group.top + b.group.bottom) / 2 - (b.logo.top + b.logo.bottom) / 2),
            ).toBeLessThanOrEqual(6);
            expect(
                Math.abs((b.github.top + b.github.bottom) / 2 - (b.logo.top + b.logo.bottom) / 2),
            ).toBeLessThanOrEqual(6);
            expect(b.titleLink.bottom).toBeGreaterThan(b.logo.top);
            expect(b.titleLink.top).toBeLessThan(b.logo.bottom);
            // No overlap between the header controls and the logo/title.
            expect(overlaps(b.logo, b.titleLink)).toBe(false);
            expect(overlaps(b.titleLink, b.group)).toBe(false);
            expect(overlaps(b.group, b.github)).toBe(false);

            // Flags only: no visible language names, names stay accessible.
            const buttons = group.locator('button');
            await expect(buttons).toHaveCount(2);
            const buttonTexts = await buttons.evaluateAll((els) =>
                els.map((el) => (el.textContent ?? '').trim()),
            );
            expect(buttonTexts).toEqual(['', '']);
            await expect(buttons.nth(0)).toHaveAttribute('aria-label', 'English');
            await expect(buttons.nth(1)).toHaveAttribute('aria-label', 'Português');
            await expect(buttons.nth(0)).toHaveAttribute('title', 'English');
            await expect(buttons.nth(1)).toHaveAttribute('title', 'Português');
            await expect(buttons.nth(lang === 'en' ? 0 : 1)).toHaveAttribute(
                'aria-pressed',
                'true',
            );
            await expect(buttons.nth(lang === 'en' ? 1 : 0)).toHaveAttribute(
                'aria-pressed',
                'false',
            );
            await expect(buttons.nth(0).locator('svg')).toBeVisible();
            await expect(buttons.nth(1).locator('svg')).toBeVisible();
            const buttonSizes = await buttons.evaluateAll((els) =>
                els.map((el) => {
                    const r = el.getBoundingClientRect();
                    return { w: r.width, h: r.height };
                }),
            );
            for (const size of buttonSizes) {
                expect(size.w).toBeGreaterThanOrEqual(36);
                expect(size.h).toBeGreaterThanOrEqual(36);
            }

            // GitHub button present and comfortably clickable.
            const github = header.getByRole('link', {
                name: lang === 'en' ? 'DealBond project on GitHub' : 'Projeto DealBond no GitHub',
            });
            await expect(github).toBeVisible();
            await expect(github).toHaveAttribute('href', 'https://github.com/mabesi/dealbond');
            await expect(github).toHaveAttribute('target', '_blank');
            const githubRel = await github.getAttribute('rel');
            expect(githubRel).toContain('noopener');
            expect(githubRel).toContain('noreferrer');
            const githubBox = await github.boundingBox();
            expect(githubBox!.width).toBeGreaterThanOrEqual(36);
            expect(githubBox!.height).toBeGreaterThanOrEqual(36);

            // Hackathon title is a visible, safe link in both languages.
            const hackathon = header.getByRole('link', {
                name: 'Stellar Hacks: Full Orbit',
                exact: true,
            });
            await expect(hackathon).toBeVisible();
            await expect(hackathon).toHaveText('Stellar Hacks: Full Orbit');
            await expect(hackathon).toHaveAttribute(
                'href',
                'https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail',
            );
            await expect(hackathon).toHaveAttribute('target', '_blank');
            const hackathonRel = await hackathon.getAttribute('rel');
            expect(hackathonRel).toContain('noopener');
            expect(hackathonRel).toContain('noreferrer');
            const linkStyle = await hackathon.evaluate((el) => {
                const s = getComputedStyle(el);
                return { decoration: s.textDecorationLine, color: s.color, cursor: s.cursor };
            });
            expect(linkStyle.decoration).toContain('underline');
            expect(linkStyle.cursor).toBe('pointer');
            const hackathonBox = await hackathon.boundingBox();
            expect(hackathonBox!.height).toBeLessThanOrEqual(32);
            const clickable = await hackathon.evaluate((el) => {
                const r = el.getBoundingClientRect();
                const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return el === at || el.contains(at);
            });
            expect(clickable, 'hackathon link should be clickable with nothing on top').toBe(true);

            if (lang === 'pt-BR') {
                await page.getByRole('button', { name: 'English', exact: true }).click();
            }
        }
    });
}

test('header flags still switch language and announce state by keyboard', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Português', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.getByRole('button', { name: 'Português', exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'English', exact: true })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[aria-live="polite"]')).toHaveText('Current language: English');
});
