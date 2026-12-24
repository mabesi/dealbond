#!/usr/bin/env node
/**
 * DB-013 regression check: the passkey test page's open_deal transaction
 * builds with the current contract arguments (including the inspection
 * window) and passes Soroban simulation with disposable testnet accounts.
 *
 * Usage: node scripts/check-passkey-simulation.mjs
 * No passkey prompt, no submission, no funds move; generated keys are
 * Friendbot-funded testnet accounts and are never printed.
 */
import { readFileSync } from 'node:fs';
import { Keypair, hash } from '@stellar/stellar-sdk';
import { Api, Server } from '@stellar/stellar-sdk/rpc';
import {
    PASSKEY_TEST_AMOUNT_XLM,
    PASSKEY_TEST_DEADLINE_SECONDS,
    PASSKEY_TEST_GUARANTEE_XLM,
    PASSKEY_TEST_INSPECTION_WINDOW_SECONDS,
    PASSKEY_TEST_ITEM,
    buildOpenDealTransaction,
    simulationFailureMessage,
} from '../src/lib/stellar/passkeyTest.ts';

const RPC_URL = process.env.PUBLIC_STELLAR_RPC_URL ?? 'https://soroban-testnet.stellar.org';
const PASSPHRASE =
    process.env.PUBLIC_STELLAR_NETWORK_PASSPHRASE ?? 'Test SDF Network ; September 2015';
const TOKEN =
    process.env.PUBLIC_NATIVE_TOKEN_CONTRACT ??
    'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

const artifacts = JSON.parse(readFileSync(new URL('../caatinga.artifacts.json', import.meta.url)));
const contractId = artifacts.networks.testnet.contracts.dealbond.contractId;
const rpc = new Server(RPC_URL);

async function fund(publicKey) {
    const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(publicKey)}`);
    if (!res.ok && res.status !== 400) {
        throw new Error(`Friendbot answered HTTP ${res.status}`);
    }
    for (let attempt = 0; attempt < 20; attempt += 1) {
        try {
            return await rpc.getAccount(publicKey);
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 1500));
        }
    }
    throw new Error('Funded account did not appear on testnet');
}

const buyer = Keypair.random();
const store = Keypair.random();
const source = await fund(buyer.publicKey());
await fund(store.publicKey());
const deadline = Math.floor(Date.now() / 1000) + PASSKEY_TEST_DEADLINE_SECONDS;
const dealHash = hash(
    Buffer.from(
        JSON.stringify({
            item: PASSKEY_TEST_ITEM,
            amountXlm: PASSKEY_TEST_AMOUNT_XLM,
            guaranteeXlm: PASSKEY_TEST_GUARANTEE_XLM,
            buyer: buyer.publicKey(),
            store: store.publicKey(),
            deadline,
            inspectionWindowSeconds: PASSKEY_TEST_INSPECTION_WINDOW_SECONDS,
            token: TOKEN,
        }),
    ),
);
const transaction = buildOpenDealTransaction({
    source,
    buyer: buyer.publicKey(),
    store: store.publicKey(),
    token: TOKEN,
    contractId,
    amountXlm: PASSKEY_TEST_AMOUNT_XLM,
    deadline,
    inspectionWindowSeconds: PASSKEY_TEST_INSPECTION_WINDOW_SECONDS,
    dealHash,
    networkPassphrase: PASSPHRASE,
});
const simulation = await rpc.simulateTransaction(transaction);
if (!Api.isSimulationSuccess(simulation) || !simulation.result) {
    console.error(simulationFailureMessage(simulation));
    process.exit(1);
}
const authEntries = simulation.result.auth?.length ?? 0;
if (authEntries < 1) {
    console.error('Simulation succeeded but returned no authorization entries.');
    process.exit(1);
}
console.log(
    `open_deal simulation succeeded with disposable testnet accounts; authorization entries: ${authEntries}. Nothing was submitted.`,
);
