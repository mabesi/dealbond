import type { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
    // Keep browser workers below CPU saturation so Svelte hydration finishes
    // before early clicks in parallel tests.
    workers: 3,
    webServer: {
        command: 'pnpm run build && pnpm run preview',
        port: 4173,
    },
    testDir: 'tests',
    testMatch: /(.+\.)?(test|spec)\.[jt]s/,
};

export default config;
