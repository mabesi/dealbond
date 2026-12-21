# start-kit

Ponto de partida da aula **dApp do zero na Stellar com agente + MCP Raven**.

Durante a aula você vai construir um **cofrinho de crowdfunding** em Soroban. O usuário entra com **passkey**, sem extensão de carteira e sem seed phrase, e o contrato é publicado na testnet com **Caatinga**.

> **Antes da aula:** faça a seção [Checklist pré-aula](#checklist-pré-aula) inteira. Se `cargo test --workspace` passar na sua máquina, está tudo certo.

---

## Como as peças se encaixam

```mermaid
flowchart LR
    subgraph Browser
        U[Usuário] -->|passkey| SAK[Smart Account Kit]
    end
    SAK -->|tx assinada| API["/api/send<br/>(servidor SvelteKit)"]
    API -->|PRIVATE_RELAYER_API_KEY| R[Relayer OpenZeppelin]
    R -->|paga a taxa e envia| C[(Contrato crowdfunding<br/>testnet)]

    subgraph "Sua máquina (dev)"
        A[Claude Code] <-->|MCP| RV[Raven: docs Stellar]
        A --> CTG[Caatinga: ctg build/deploy]
    end
    CTG -->|deploy| C
```

- **Passkey + Smart Account Kit:** a conta do usuário é um smart contract, e quem assina é a biometria do dispositivo.
- **`/api/send`:** encaminha a transação para o relayer. A chave do relayer fica só no servidor.
- **Relayer:** paga as taxas, então o usuário não precisa ter XLM.
- **Raven:** dá ao agente a documentação oficial da Stellar, para ele não inventar API.
- **Caatinga:** compila, publica e gera os bindings do contrato.

---

## Checklist pré-aula

Instale e confira cada item:

| #   | Ferramenta                                      | Como instalar                                                             | Para conferir                                           |
| --- | ----------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1   | Rust + target wasm                              | [rustup](https://rustup.rs), depois `rustup target add wasm32v1-none`     | `rustup target list --installed` mostra `wasm32v1-none` |
| 2   | Stellar CLI                                     | [guia oficial](https://developers.stellar.org/docs/tools/cli/install-cli) | `stellar --version`                                     |
| 3   | Node 26 + pnpm                                  | versão em `.nvmrc` (Node 22 também roda, mas mostra aviso)                | `node -v` e `pnpm -v`                                   |
| 4   | Claude Code (ou outro agente com suporte a MCP) | [docs](https://docs.claude.com/claude-code)                               | `claude --version`                                      |
| 5   | Navegador com passkey                           | versão atual do Chrome, Safari ou Edge                                    | —                                                       |

---

## Setup

### 1. Clone e instale

```sh
git clone https://github.com/Nearx-Labs/start-kit && cd start-kit
pnpm install
```

### 2. Configure o `.env`

```sh
cp .env.example .env
```

Abra o `.env` e preencha **só** `PRIVATE_RELAYER_API_KEY`. A chave é gratuita na testnet: gere em <https://channels.openzeppelin.com/testnet/gen>. O resto já vem pronto para a testnet.

### 3. Crie sua identidade de deploy

```sh
stellar keys generate bob --network testnet --fund
```

Isso cria o alias `bob` no Stellar CLI e financia a conta pelo Friendbot. É esse **alias** que você vai passar no deploy, nunca a chave secreta.

### 4. Rode os testes

```sh
cargo test --workspace
```

✅ Se passar, seu ambiente está pronto para a aula.

---

## Conectar o Raven

O arquivo `.mcp.json` do projeto já registra o servidor `raven`. Ao abrir o Claude Code nesta pasta:

1. Aprove o servidor `raven` quando o Claude Code perguntar.
2. Rode `/mcp`, faça o login OAuth no navegador e aceite os termos.
3. Teste com este prompt:

   > _"Use o Stellar Raven para achar a doc oficial do Stellar RPC sobre checar o status de uma transação e cite a fonte."_

Se estiver usando outro agente, ou o Claude Code fora desta pasta, adicione o servidor na mão:

```sh
claude mcp add --transport http raven https://raven.stellar.org/mcp
```

---

## Durante a aula

### Ciclo do contrato

```sh
cargo test --workspace                                       # 1. testes antes de qualquer deploy
npx ctg doctor                                               # 2. confere o ambiente
npx ctg build crowdfunding                                   # 3. compila o wasm
npx ctg deploy crowdfunding --network testnet --source bob   # 4. publica na testnet
```

A Caatinga grava o contract ID em `caatinga.artifacts.json`. **Não** copie esse ID para o `.env` nem edite o arquivo à mão.

### Frontend

```sh
pnpm dev
```

Abra a URL que aparecer no terminal (normalmente <http://localhost:5173>).

---

## O que tem no repositório

```
contracts/
  crowdfunding/     ← contrato da aula (hoje só tem version() e um teste)
src/                ← frontend SvelteKit + Smart Account Kit
  routes/api/send/  ← proxy do relayer (roda no servidor)
caatinga.config.ts  ← configuração de deploy (testnet)
.mcp.json           ← servidor MCP do Raven
AGENTS.md, CLAUDE.md← regras que o agente segue
```

---

## Regras de segurança

- **Use só a testnet.**
- Em `--source`, passe sempre um **alias** (`bob`), nunca uma chave secreta `S...`.
- `PRIVATE_RELAYER_API_KEY` só pode ser usada no servidor. Nunca importe essa variável em código que roda no navegador.
- Faça o deploy com a Caatinga, não com `stellar contract deploy` direto.

---

## Problemas comuns

| Sintoma                                         | Solução                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Variáveis `PRIVATE_*` aparecem como `undefined` | Reinicie o `pnpm dev` depois de editar o `.env`.                                                          |
| Relayer responde 401 ou 403                     | Gere uma nova chave em <https://channels.openzeppelin.com/testnet/gen>.                                   |
| O login não encontra a carteira                 | Tente outro navegador ou perfil. O indexador também precisa de alguns ledgers para enxergar a conta nova. |
| `ctg doctor` reclama de `wasm32v1-none`         | Rode `rustup target add wasm32v1-none`.                                                                   |
| Erro de versão do Node                          | Use a versão do `.nvmrc` (`nvm use`).                                                                     |

---

## Créditos

Este projeto parte do [stellar-template-sveltekit-passkeys](https://github.com/ElliotFriend/stellar-template-sveltekit-passkeys) (Apache-2.0), o mesmo template do tutorial Guestbook da doc oficial. A licença está em [`LICENSE`](LICENSE) e o README original em [`docs/TEMPLATE-README.md`](docs/TEMPLATE-README.md).
