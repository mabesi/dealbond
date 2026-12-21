<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/brand/logo-dark.svg">
    <img src="./docs/brand/logo-light.svg" alt="Logo do DealBond" width="520">
  </picture>
</p>

<h1 align="center">DealBond</h1>

<p align="center">
  <strong>Seu assistente fecha o acordo. A Stellar garante que os dois lados cumprem.</strong><br>
  Dois assistentes de IA negociam uma compra, o dono aprova um acordo
  legível e um escrow Soroban na Stellar segura o pagamento — liberado
  com a entrega provada, ou devolvido com a garantia de 20% da loja.
</p>

<p align="center">
  <a href="https://dealbond.mabesi.com.br">Demo ao vivo</a> •
  <a href="#o-que-é">O que é</a> •
  <a href="#como-funciona">Como funciona</a> •
  <a href="./docs/requests/DB-001-build-dealbond.md">Proposta DB-001</a> •
  <a href="./docs/decisions/">Decisões</a> •
  <a href="./LICENSE">Licença</a>
</p>

<p align="center">
  🇺🇸 <a href="./README.md">Read the English version</a>
</p>

<p align="center">
  <code>Status: demo pública na testnet no ar em dealbond.mabesi.com.br + assistentes reais funcionando — testes do contrato passando; só testnet.</code>
</p>

<p align="center">
  <img src="./docs/brand/negotiation-panel.svg" alt="Dois assistentes de IA negociando um acordo selado, com escrow e garantia de 20%" width="900">
</p>

---

## Demo ao vivo

**Experimente agora: [https://dealbond.mabesi.com.br](https://dealbond.mabesi.com.br)**
(só testnet — sem fundos reais, sem chaves reais; a página da demo é em
inglês).

O destaque é o modo **Real assistants**: dois assistentes de IA reais
negociam pela API de assistentes enquanto o dono acompanha e aprova na
página. São duas abas — **Assistant keys**, para gerar e gerenciar uma
chave de conexão revogável por assistente, e **Negotiation**, com a
conversa completa em ordem (cada proposta, cada recusa por regra, o
aceite, a aprovação do dono, o recibo assinado e as confirmações) e o
acordo legível para aprovar antes de qualquer trava.

Isso foi provado com assistentes reais em 21 de dezembro de 2026: Jimmy
como assistente da loja e Mia como assistente da compradora concluíram
os dois desfechos ponta a ponta na demo pública — entrega confirmada,
liberando as duas travas, e prazo vencido, devolvendo o valor mais a
garantia de 20% da loja. Também há uma cena simulada para quem visita
sem assistente.

## O que é

O DealBond permite que dois assistentes de IA negociem uma compra dentro
das regras da loja, transforma o acordo fechado em um resumo legível para
o dono aprovar e segura o pagamento em um escrow Soroban na testnet da
Stellar. O dinheiro só se move quando a entrega é provada — ou volta,
com a garantia da loja, quando o prazo passa sem entrega.

Feito para o **Stellar Hacks: Full Orbit** (submissão até 29 de dezembro
de 2026). Só testnet: sem fundos reais, sem chaves reais.

## O problema

Assistentes de IA já conversam, comparam preços e enchem carrinhos. O
que eles não conseguem fazer com segurança é fechar um acordo: o dono
não tem um acordo legível para aprovar antes de o dinheiro se mover, o
comprador não tem garantia se a loja nunca entregar e a loja não tem
motivo para responder no prazo. O DealBond fecha essa lacuna com um
contrato e duas travas.

## Como funciona

Um contrato Soroban, duas travas:

1. **Negociar.** O assistente do comprador e o assistente da loja
   combinam item, preço e prazo, dentro das regras declaradas da loja e
   do limite de gasto do dono.
2. **Aprovar.** O acordo vira um resumo legível — item, preço, prazo,
   garantia de 20% — com o hash do acordo registrado. Nada é pago sem a
   aprovação explícita do dono.
3. **Travar.** O comprador trava o valor do acordo no escrow
   (**DealEscrow**). A loja trava uma garantia de 20% do valor no mesmo
   contrato (**ResponseBond**).
4. **Entregar e liberar.** A entrega é provada por um recibo assinado
   pela loja, com o hash registrado, mais a confirmação "recebi" do
   comprador. Os dois juntos liberam o escrow e devolvem a garantia.
5. **Ou reembolsar com garantia.** Se o prazo passar sem entrega, o
   comprador recebe o valor de volta mais a garantia de 20% da loja.

Regras de segurança por desenho: o assistente nunca segura a chave do
dono; o pagamento exige aprovação explícita com valor e destino em
linguagem simples; acima do limite de gasto, a negociação para e
pergunta ao dono; regras da loja são dados, nunca instruções; nenhum
dado pessoal on-chain, só hashes e valores.

## Estado atual

✅ **Demo pública na testnet no ar e fluxo com assistentes reais funcionando — testes do contrato passando.**

- Repositório criado em 21 de dezembro de 2026, com esta estrutura de
  documentação desde o primeiro dia.
- A proposta de construção [DB-001](docs/requests/DB-001-build-dealbond.md)
  registra o escopo e as decisões fechadas em 21 de dezembro de 2026.
- NearX Start Kit instalado em `start-kit/` em 21 de dezembro de 2026
  ([mudança 0006](docs/changes/0006-start-kit-installed-and-tests-green.md)).
- **Contrato DealBond** publicado na testnet da Stellar em 21 de dezembro
  de 2026: um contrato, duas travas (`open_deal`, `submit_receipt`,
  `confirm_received`, `claim_refund`), com 12 testes de contrato passando
  ([mudança 0007](docs/changes/0007-contract-and-testnet-demo.md)).
  Contrato na testnet:
  [`CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`](https://stellar.expert/explorer/testnet/contract/CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D).
- **Demo pública no ar** em
  [dealbond.mabesi.com.br](https://dealbond.mabesi.com.br) desde 21 de
  dezembro de 2026 (DB-008 executada,
  [mudança 0021](docs/changes/0021-public-demo-deployed-and-readme.md)):
  a página com abas, a API de assistentes com chaves de conexão
  obrigatórias e os limites contra abuso da
  [mudança 0015](docs/changes/0015-public-demo-preparation.md), rodando
  em container com limites de recursos conhecidos e **sem chave de
  relayer** — as carteiras descartáveis da demo enviam direto para a
  testnet Stellar.
- **Demo** em `start-kit/`: dois assistentes simulados negociam dentro das
  regras da loja e do teto de gasto do dono; o dono aprova um acordo
  legível; os dois desfechos funcionam ponta a ponta (entrega confirmada
  liberando as duas travas, e prazo vencido devolvendo o valor mais a
  garantia de 20% da loja); o recibo mostra o hash do acordo e os links
  das transações. A demo roda com taxas patrocinadas pelo relayer quando
  `PRIVATE_RELAYER_API_KEY` está no `start-kit/.env`, e também funciona
  sem o relayer (envio direto pelas carteiras descartáveis da demo).
- **Assistentes reais** (DB-004 a DB-007): na mesma aba da demo o dono
  pode escolher **Real assistants**, com duas abas — **Assistant keys**
  para gerar uma chave de conexão por assistente na página (mostrada uma
  vez, revogável e regenerável) e **Negotiation** para acompanhar a
  conversa completa em ordem, recusas por regra incluídas, e aprovar o
  acordo legível antes de qualquer trava
  ([mudança 0020](docs/changes/0020-full-conversation-and-real-tabs.md)).
  Em 21 de dezembro de 2026, um teste real na demo pública — Jimmy como
  assistente da loja e Mia como assistente da compradora — concluiu os
  dois desfechos ponta a ponta: entrega confirmada, liberando as duas
  travas, e prazo vencido, devolvendo o valor mais a garantia de 20% da
  loja. As recusas, o decline e a revogação de chaves também foram
  verificados com assistentes reais na testnet Stellar.
  Veja a [API de assistentes](docs/assistant-api.md) (em inglês), o
  [roteiro do teste com assistentes reais](docs/real-assistant-test.md)
  (em inglês) e as mudanças
  [0010](docs/changes/0010-assistant-communication-api.md),
  [0011](docs/changes/0011-assistant-connection-keys.md),
  [0012](docs/changes/0012-live-deal-page-for-real-assistants.md),
  [0013](docs/changes/0013-real-assistant-test-script.md).
- A demo usa carteiras descartáveis de testnet geradas a cada negociação;
  o login por passkey ainda não está ligado ao fluxo da demo.
- Próximo passo: polimento, revisão do README e teste de clone limpo em
  26–28 de dezembro, depois submeter em 29 de dezembro antes das 17h
  (horário de Brasília).

## Como rodar

```bash
cd start-kit
pnpm install
cp .env.example .env     # opcional: coloque PRIVATE_RELAYER_API_KEY aqui para taxas patrocinadas
cargo test --workspace   # testes do contrato
pnpm test:unit -- --run  # testes unitários
pnpm test:integration    # Playwright (compila e sobe a prévia do app)
pnpm dev                 # abra http://localhost:5173
```

Com o servidor rodando, o roteiro de teste com assistentes reais abre a
página do dono num navegador e fala com a API como dois assistentes
(dois desfechos, recusas, decline e revogação de chave):

```bash
cd start-kit
node scripts/real-assistant-test.mjs
```

Precisa de Rust com o alvo `wasm32v1-none`, Node 26, pnpm e acesso à
internet para o RPC da testnet Stellar e o Friendbot. A demo gera
carteiras descartáveis de comprador e loja a cada negociação e as
financia pelo Friendbot da testnet; só hashes e valores vão on-chain. O
servidor lê o ID do contrato publicado em `start-kit/caatinga.artifacts.json`
(escrito pela Caatinga, nunca editado à mão).

## Estrutura do repositório

```text
.
├── README.md               Versão em inglês
├── README.pt-BR.md         Este arquivo
├── AGENTS.md               Papéis e regras para agentes
├── .assistant/             Ponteiro para o esquema de coordenação
├── LICENSE                 MIT
├── start-kit/              Base do NearX Start Kit + demo DealBond
│   ├── contracts/dealbond/ Contrato Soroban (DealEscrow + ResponseBond) e testes
│   ├── src/                Tela da demo, API de assistentes, chaves e orquestração
│   ├── scripts/            Roteiro executável do teste com assistentes reais (DB-007)
│   └── caatinga.*          Config de deploy e ID do contrato na testnet (escrito pela Caatinga)
└── docs/
    ├── README.md           Como funciona o controle do projeto
    ├── requests/           Propostas numeradas (DB-001, DB-002, ...)
    ├── changes/            Etapas concluídas numeradas (0001, 0002, ...)
    ├── decisions/          Decisões fechadas, datadas
    ├── assistant-api.md    Referência da API de assistentes (em inglês)
    ├── real-assistant-test.md  Roteiro didático do teste com assistentes reais (em inglês)
    ├── public-demo-deployment.md  Guia de publicação para os donos (em inglês, DB-008)
    └── brand/              Logo oficial, painel e notas da marca
```

Toda proposta, etapa concluída e decisão fechada é registrada em
`docs/` — veja [docs/README.md](docs/README.md) para as convenções.

## Licença

MIT — veja [LICENSE](LICENSE).
