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
(só testnet — sem fundos reais, sem chaves reais).

A página tem um seletor de idioma no cabeçalho com bandeiras em SVG
embutido para **English** e **Português** (pt-BR). O inglês é o padrão na
primeira visita e a escolha do visitante fica guardada no navegador.

O destaque é o modo **Assistentes reais**: dois assistentes de IA reais
negociam pela API de assistentes enquanto o dono acompanha e aprova na
página. São duas abas — **Chaves de assistentes**, para gerar e gerenciar
uma chave de conexão revogável por assistente, e **Negociação**, com a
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
Stellar. Um recibo registrado no prazo inicia a janela de inspeção
combinada no acordo: o comprador confirma dentro dela, contesta a entrega
com um motivo, ou o silêncio até o fim libera o pagamento para a loja. Uma
contestação congela os desfechos automáticos até as partes resolverem por
aceite da loja, desistência do comprador ou divisão mútua; sem acordo os
fundos ficam travados (não há árbitro externo neste protótipo). Se nenhum
recibo for registrado até o prazo de entrega, o comprador recebe o valor
de volta mais a garantia de 20% da loja.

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
4. **Entregar no prazo → janela de inspeção.** Um recibo assinado pela
   loja, registrado antes do prazo original, grava `receipt_at` e inicia a
   janela de inspeção combinada na abertura (termo do acordo, mostrado no
   resumo do dono, limitada a 7 dias). Dentro da janela, a confirmação
   "recebi" do comprador libera o escrow e devolve a garantia à loja. Se o
   comprador ficar em silêncio até o fim da janela, qualquer pessoa pode
   chamar a liberação por inspeção e o valor mais a garantia vão para a
   loja exatamente uma vez.
5. **Contestação dentro da janela → acordo mútuo.** Enquanto a janela de
   inspeção aberta por um recibo no prazo estiver aberta, só o comprador
   pode contestar a entrega com um motivo legível; o texto do motivo fica
   fora da cadeia e só o hash é registrado on-chain. A contestação congela
   confirmação, reembolso e liberação por inspeção. Três caminhos
   terminais, cada um pago exatamente uma vez: a loja aceita a contestação
   (valor devolvido ao comprador, garantia devolvida à loja); o comprador
   desiste (liquida como liberado para a loja); ou ambos aceitam a mesma
   proposta de divisão (comprador recebe `valor * bps / 10000` arredondado
   para baixo, o resto mais a garantia vão para a loja). Sem acordo os
   fundos ficam travados — limite declarado do protótipo; arbitragem segue
   no roadmap e não está implementada.
6. **Sem recibo no prazo → reembolso com garantia.** Registrar recibo
   depois do prazo original não inicia janela e não bloqueia nada. Se não
   houver recibo no prazo quando o prazo vencer, qualquer pessoa pode
   acionar o reembolso: o comprador recebe o valor de volta mais a
   garantia de 20% da loja.

### Máquina de estados do acordo

Estados do contrato (fonte da verdade):

- `Open` — as duas travas retidas. Um recibo registrado até o prazo grava
  `receipt_at` e abre a janela de inspeção (`receipt_at +
  inspection_window_seconds`). Recibo atrasado grava só o hash; nunca
  inicia janela. Dentro da janela o comprador pode chamar
  `contest_delivery(reason_hash)`, gravando `contested_at` e só o hash do
  motivo. Durante a contestação, confirmação, reembolso e liberação por
  inspeção são recusados (`ContestOpen`).
- `Released` — terminal: o comprador confirmou dentro da janela
  (`buyer_received = true`), a janela terminou em silêncio e
  `claim_release_after_inspection` pagou a loja (`buyer_received =
  false`), ou o comprador desistiu da contestação (`withdraw_contest`,
  liquida como liberado com `buyer_received = true`). Qualquer nova
  chamada é recusada.
- `Refunded` — terminal: não havia recibo no prazo após o vencimento e
  `claim_refund` devolveu valor mais garantia ao comprador. Qualquer nova
  chamada é recusada.
- `Settled` — terminal: a contestação terminou por `accept_contest` (valor
  devolvido ao comprador, garantia devolvida à loja) ou por `accept_split`
  (parte do comprador `valor * bps / 10000` arredondada para baixo; o
  resto e a garantia vão para a loja). Qualquer nova chamada é recusada.

Estados derivados mostrados pela API e pela demo: `negotiating` →
`awaiting_approval` → `locked` → `receipt_recorded` (janela de inspeção
aberta) → `inspection_ended` (liberação por silêncio devida) →
`released`, ou `locked` → `expired` (prazo vencido sem recibo no prazo) →
`refunded`; dentro de `receipt_recorded`, uma contestação do comprador
leva a `contested`, que liquida em `settled` (loja aceita ou divisão
mútua) ou `released` (comprador desiste). `declined` encerra um acordo não
aberto sem nada travado. Enquanto a janela de inspeção está aberta,
`claim_refund` é recusado; depois de um recibo no prazo, é recusado
permanentemente (o desfecho de silêncio pertence à loja). Se uma
contestação abrir e as partes nunca chegarem a acordo, os fundos ficam
travados; não há árbitro externo — resolução de disputas e arbitragem são
roadmap declarado, não implementado.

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
- **Contrato DealBond** com janela de inspeção e contestação da entrega
  (DB-009, DB-010) publicado na testnet da Stellar em 23 de dezembro de
  2026: um contrato, duas travas (`open_deal`, `submit_receipt`,
  `confirm_received`, `claim_refund`, `claim_release_after_inspection`,
  `contest_delivery`, `accept_contest`, `withdraw_contest`,
  `propose_split`, `accept_split`), com 27 testes de contrato passando —
  incluindo os casos da janela de inspeção e os da contestação
  ([mudança 0024](docs/changes/0024-delivery-contest.md)). Contrato na
  testnet:
  [`CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC`](https://stellar.expert/explorer/testnet/contract/CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC).
  Contratos anteriores `CCGBHFHT3B653R7EMAUYLTL55TDSH3IROVHVI7VGU5Z34VXM2EBQHXGX`
  (DB-009, [mudança 0023](docs/changes/0023-inspection-window.md)) e
  `CAFERWCCCPJGSA2JD7YP2TJQKC7JWAQ2BEN5AYP72BYYOFGXAENST56D`
  (DB-007, [mudança 0007](docs/changes/0007-contract-and-testnet-demo.md))
  permanecem no histórico de artefatos na testnet. O deploy da demo
  pública não foi tocado nesta mudança; republicá-lo é uma etapa separada
  dos donos.
- **Demo pública no ar** em
  [dealbond.mabesi.com.br](https://dealbond.mabesi.com.br) desde 21 de
  dezembro de 2026 (DB-008 executada,
  [mudança 0021](docs/changes/0021-public-demo-deployed-and-readme.md)):
  a página com abas, a API de assistentes com chaves de conexão
  obrigatórias e os limites contra abuso da
  [mudança 0015](docs/changes/0015-public-demo-preparation.md), rodando
  em container com limites de recursos conhecidos e **sem chave de
  relayer** no lançamento (o relayer entrou em 24 de dezembro de 2026 —
  ver DB-014 abaixo) — as carteiras descartáveis da demo enviam direto
  para a testnet Stellar.
- **Demo** em `start-kit/`: dois assistentes simulados negociam dentro das
  regras da loja e do teto de gasto do dono; o dono aprova um acordo
  legível com prazo de entrega, janela de inspeção e garantia de 20%; os
  quatro desfechos funcionam ponta a ponta (entrega confirmada liberando
  as duas travas, silêncio na inspeção liberando pagamento mais garantia
  para a loja, ausência de recibo no prazo devolvendo o valor mais a
  garantia de 20% da loja, e entrega no prazo contestada pelo comprador e
  liquidada por divisão mútua 70/30 com hash do motivo, valores da divisão
  e garantia devolvida); o recibo mostra o hash do acordo e os links das
  transações. No fluxo simulado, as falas dos assistentes aparecem uma por
  vez a cada 3 segundos, seguidas de uma pausa de 3 segundos antes da
  aprovação e das etapas da transação; depois que o dono aprova, o fluxo
  avança uma etapa a cada 3 segundos e mostra cada resultado conforme
  acontece (os botões de etapa continuam funcionando para avançar mais
  cedo). A demo roda com taxas patrocinadas pelo relayer quando
  `PRIVATE_RELAYER_API_KEY` está no `start-kit/.env`, e também funciona
  sem o relayer (envio direto pelas carteiras descartáveis da demo).
- **Assistentes reais** (DB-004 a DB-007): na mesma aba da demo o dono
  pode escolher **Assistentes reais**, com duas abas — **Chaves de
  assistentes** para gerar uma chave de conexão por assistente na página
  (mostrada uma vez, revogável e regenerável) e **Negociação** para acompanhar a
  conversa completa em ordem, recusas por regra incluídas, e aprovar o
  acordo legível antes de qualquer trava
  ([mudança 0020](docs/changes/0020-full-conversation-and-real-tabs.md)).
  Em 21 de dezembro de 2026, um teste real na demo pública — Jimmy como
  assistente da loja e Mia como assistente da compradora — concluiu os
  dois desfechos ponta a ponta: entrega confirmada, liberando as duas
  travas, e prazo vencido, devolvendo o valor mais a garantia de 20% da
  loja. As recusas, o decline e a revogação de chaves também foram
  verificados com assistentes reais na testnet Stellar; o roteiro local
  com assistentes reais também roda a cena de silêncio na inspeção (Cena
  C) e as cenas de contestação (Cenas D–F: divisão mútua, loja aceita,
  comprador desiste; contestar, aceitar e desistir são ações do dono na
  página, propor/aceitar divisão são ações dos assistentes pela API), em
  33 verificações. Veja a [API de assistentes](docs/assistant-api.md) (em inglês), o
  [roteiro do teste com assistentes reais](docs/real-assistant-test.md)
  (em inglês) e as mudanças
  [0010](docs/changes/0010-assistant-communication-api.md),
  [0011](docs/changes/0011-assistant-connection-keys.md),
  [0012](docs/changes/0012-live-deal-page-for-real-assistants.md),
  [0013](docs/changes/0013-real-assistant-test-script.md).
- **Página em português com seletor de idioma** (DB-011,
  [mudança 0025](docs/changes/0025-page-portuguese.md)): a página pública
  tem um seletor no cabeçalho com bandeiras em SVG embutido para English
  e Português (pt-BR), o inglês continua sendo o padrão na primeira visita
  e a escolha fica guardada no navegador. API, contrato e regras do
  acordo não mudaram; o deploy da demo pública não foi tocado.
- **Três fluxos na demo: simulado, assistentes reais e aprovação com
  passkey** (DB-014, [registro da mudança](docs/changes/DB-014-three-flows-passkey-relayer.md)):
  a aba da demo permite escolher **Cena simulada**, **Assistentes reais**
  ou **Aprovação com passkey**. O fluxo com passkey cria uma smart
  account descartável com a passkey do dispositivo, mostra o resumo
  legível de 10 XLM / garantia de 2 XLM da loja / prazo de 1 hora / janela
  de inspeção de 2 minutos, assina `open_deal` com a passkey e envia a
  autorização assinada pela relayer OpenZeppelin. A rota `/api/send` só
  aceita esse payload assinado do DealBond (mesma origem, checagens
  estritas de XDR/contrato/termos/assinaturas, limites de taxa e erros
  exatos em linguagem simples); a chave da relayer fica só no ambiente do
  servidor. Quando a relayer não está configurada no servidor, a página
  avisa e para na assinatura, sem fingir que um acordo abriu. O DB-013
  corrigiu antes a legibilidade da página de teste de passkey, a simulação
  e os erros exatos. O DB-014 foi publicado na demo pública em 24 de
  dezembro de 2026: o dono colocou a chave do relayer da OpenZeppelin no
  ambiente do servidor da demo, e o fluxo com passkey agora assina e envia
  para a testnet da Stellar de verdade, com taxas patrocinadas. Testado e
  aprovado no Chrome; no Firefox só aparece chave de segurança física.
- A demo usa carteiras descartáveis da testnet geradas para cada
  negociação. Os três fluxos — cena simulada, assistentes reais e
  aprovação com passkey — estão ao vivo na demo pública.
- Resolução de disputa além do acordo mútuo não está implementada: sem
  acordo numa contestação, os fundos ficam travados; arbitragem externa
  segue como roadmap.
- A API do dono não tem autenticação além do limite de requisições, e
  todo o estado das negociações fica na memória do servidor. Ambas são
  escolhas só da demo/testnet, não um desenho de produção.
- A submissão ao Stellar Hacks: Full Orbit fecha em 29 de dezembro de
  2026, às 17h de Brasília.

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
(33 verificações cobrindo as seis cenas: entrega confirmada, prazo
vencido com garantia, silêncio na inspeção com liberação, contestação
liquidada por divisão mútua, contestação aceita pela loja e contestação
retirada pelo comprador; além de recusas, decline e revogação de chave):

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
