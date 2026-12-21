import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    server: {
        fs: {
            // the generated contract bindings live in a workspace package
            allow: ['./packages'],
        },
    },
    test: {
        // Playwright owns tests/; Vitest owns *.test.ts files under src/.
        include: ['src/**/*.test.ts'],
    },
    plugins: [
        tailwindcss(),
        sveltekit({
            // adapter-auto only supports some environments, see
            // https://svelte.dev/docs/kit/adapter-auto for a list. If your
            // environment is not supported, or you settled on a specific
            // environment, switch out the adapter. See
            // https://svelte.dev/docs/kit/adapters for more information.
            adapter: adapter({ out: 'build' }),
        }),
    ],
});
