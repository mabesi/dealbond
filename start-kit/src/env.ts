import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
    // Both relayer values are optional so the demo also runs without a
    // relayer (the server falls back to submitting transactions directly).
    // Read at runtime from the server environment (never inlined at build),
    // so the owner can place the relayer key directly in the service env.
    PRIVATE_RELAYER_BASE_URL: {
        schema: (value: string | undefined) => value || 'https://channels.openzeppelin.com/testnet'
    },
    PRIVATE_RELAYER_API_KEY: {
        schema: (value: string | undefined) => value || ''
    },
    PUBLIC_STELLAR_RPC_URL: { public: true, static: true },
    PUBLIC_STELLAR_NETWORK_PASSPHRASE: { public: true, static: true },
    PUBLIC_ACCOUNT_WASM_HASH: { public: true, static: true },
    PUBLIC_WEBAUTHN_VERIFIER_ADDRESS: { public: true, static: true },
    PUBLIC_NATIVE_TOKEN_CONTRACT: { public: true, static: true },
});
