# Instruções para o agente (start-kit)

Projeto de aula: dApp de crowdfunding ("cofrinho") em Soroban, com login por passkey (Smart Account Kit) e deploy via Caatinga.

## Regras
1. **Antes de escrever qualquer código Stellar/Soroban, consulte o Raven** (MCP `raven`): use `search` e leia o playbook de build de contratos e a doc oficial. Nunca invente função do `soroban-sdk`, do `@stellar/stellar-sdk` ou do `smart-account-kit`; se não achar na doc, diga que não achou.
2. Contratos ficam em `contracts/`. O contrato da aula é `contracts/crowdfunding` (hoje vazio, só `version()`).
3. Deploy e bindings: use **Caatinga** (`npx ctg doctor`, `build`, `deploy`, `generate`). Não use `stellar contract deploy` direto, não copie contract ID para o `.env` e não edite `caatinga.artifacts.json` nem bindings gerados à mão.
4. Nunca passe chave secreta (`S...`) em `--source`; use um alias de identidade do Stellar CLI.
5. A chave do relayer (`PRIVATE_RELAYER_API_KEY`) só existe no servidor. Nunca importe no código de browser.
6. Rode `cargo test --workspace` antes de qualquer deploy. Só testnet.
