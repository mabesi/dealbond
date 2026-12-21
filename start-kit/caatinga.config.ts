import { defineConfig } from '@caatinga/core';

export default defineConfig({
    project: 'dealbond',
    defaultNetwork: 'testnet',
    contracts: {
        dealbond: {
            path: './contracts/dealbond',
            wasm: './target/wasm32v1-none/release/dealbond.wasm',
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
