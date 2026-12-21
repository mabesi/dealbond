import { defineConfig } from '@caatinga/core';

export default defineConfig({
    project: 'start-kit',
    defaultNetwork: 'testnet',
    contracts: {
        crowdfunding: {
            path: './contracts/crowdfunding',
            wasm: './target/wasm32v1-none/release/crowdfunding.wasm',
            dependsOn: [],
            deployArgs: {},
        },
    },
    networks: {
        testnet: {
            rpcUrl: 'https://soroban-testnet.stellar.org',
            networkPassphrase: 'Test SDF Network ; September 2015',
        },
    },
});
