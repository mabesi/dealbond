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
  <a href="#como-rodar">Como rodar</a> •
  <a href="#licença">Licença</a>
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

<div align="justify">

A demo pública roda três fluxos na testnet da Stellar e tem um seletor de
idioma no cabeçalho com bandeiras em SVG embutido para **English** e
**Português** (pt-BR). O inglês é o padrão na primeira visita e a escolha do
visitante fica guardada no navegador. O fluxo de aprovação com passkey assina
e envia para a testnet da Stellar com taxas patrocinadas; testado no Chrome,
no Firefox só aparece chave de segurança física.

</div>

- **Cena simulada** — dois assistentes simulados negociam dentro das regras da
  loja e do teto de gasto do dono, o dono aprova o acordo legível e o fluxo
  passa pelos desfechos de entrega, inspeção, contestação e reembolso com
  links das transações.
- **Assistentes reais** — dois assistentes de IA reais negociam pela API de
  assistentes enquanto o dono acompanha a conversa completa em ordem, gerencia
  uma chave de conexão revogável por assistente e aprova o acordo legível
  antes de qualquer trava.
- **Aprovação com passkey** — o visitante cria uma smart account descartável
  com a passkey do dispositivo, lê o resumo de 10 XLM com a garantia de 2 XLM
  da loja, assina `open_deal` com a passkey e envia a autorização assinada pela
  relayer OpenZeppelin.

## O que é

<div align="justify">

O DealBond permite que dois assistentes de IA negociem uma compra dentro das
regras da loja, transforma o acordo fechado em um resumo legível para o dono
aprovar e segura o pagamento em um escrow Soroban na testnet da Stellar. Um
recibo assinado registrado no prazo inicia a janela de inspeção combinada no
acordo: o comprador confirma dentro dela, contesta a entrega com um motivo, ou
o silêncio até o fim libera o pagamento para a loja. Uma contestação congela
os desfechos automáticos até as partes resolverem por aceite da loja,
desistência do comprador ou divisão mútua; sem acordo os fundos ficam travados,
e não há árbitro externo neste protótipo. Se nenhum recibo for registrado até
o prazo de entrega, o comprador recebe o valor de volta mais a garantia de 20%
da loja.

Feito para o **Stellar Hacks: Full Orbit**. Só testnet: sem fundos reais, sem
chaves reais.

</div>

## O problema

<div align="justify">

Assistentes de IA já conversam, comparam preços e enchem carrinhos. O que eles
não conseguem fazer com segurança é fechar um acordo: o dono não tem um acordo
legível para aprovar antes de o dinheiro se mover, o comprador não tem
garantia se a loja nunca entregar e a loja não tem motivo para responder no
prazo. O DealBond fecha essa lacuna com um contrato e duas travas.

</div>

## Como funciona

<div align="justify">

Um contrato Soroban guarda duas travas e liquida cada desfecho exatamente uma
vez.

</div>

1. **Negociar.** O assistente do comprador e o assistente da loja combinam
   item, preço e prazo, dentro das regras declaradas da loja e do limite de
   gasto do dono.
2. **Aprovar.** O acordo vira um resumo legível — item, preço, prazo, garantia
   de 20% — com o hash do acordo registrado. Nada é pago sem a aprovação
   explícita do dono.
3. **Travar.** O comprador trava o valor do acordo no escrow
   (**DealEscrow**). A loja trava uma garantia de 20% do valor no mesmo
   contrato (**ResponseBond**).
4. **Entregar no prazo → janela de inspeção.** Um recibo assinado pela loja,
   registrado antes do prazo original, grava `receipt_at` e inicia a janela de
   inspeção combinada na abertura (termo do acordo, mostrado no resumo do
   dono, limitada a 7 dias). Dentro da janela, a confirmação "recebi" do
   comprador libera o escrow e devolve a garantia à loja. Se o comprador ficar
   em silêncio até o fim da janela, qualquer pessoa pode chamar a liberação
   por inspeção e o valor mais a garantia vão para a loja exatamente uma vez.
5. **Contestação dentro da janela → acordo mútuo.** Enquanto a janela de
   inspeção aberta por um recibo no prazo estiver aberta, só o comprador pode
   contestar a entrega com um motivo legível; o texto do motivo fica fora da
   cadeia e só o hash é registrado on-chain. A contestação congela confirmação,
   reembolso e liberação por inspeção. Três caminhos terminais, cada um pago
   exatamente uma vez: a loja aceita a contestação (valor devolvido ao
   comprador, garantia devolvida à loja); o comprador desiste (liquida como
   liberado para a loja); ou ambos aceitam a mesma proposta de divisão
   (comprador recebe `valor * bps / 10000` arredondado para baixo, o resto
   mais a garantia vão para a loja). Sem acordo os fundos ficam travados —
   limite declarado do protótipo; arbitragem não está implementada.
6. **Sem recibo no prazo → reembolso com garantia.** Registrar recibo depois
   do prazo original não inicia janela e não bloqueia nada. Se não houver
   recibo no prazo quando o prazo vencer, qualquer pessoa pode acionar o
   reembolso: o comprador recebe o valor de volta mais a garantia de 20% da
   loja.

### Máquina de estados do acordo

Estados do contrato (fonte da verdade):

- `Open` — as duas travas retidas. Um recibo registrado até o prazo grava
  `receipt_at` e abre a janela de inspeção (`receipt_at +
  inspection_window_seconds`). Recibo atrasado grava só o hash; nunca inicia
  janela. Dentro da janela o comprador pode chamar
  `contest_delivery(reason_hash)`, gravando `contested_at` e só o hash do
  motivo. Durante a contestação, confirmação, reembolso e liberação por
  inspeção são recusados (`ContestOpen`).
- `Released` — terminal: o comprador confirmou dentro da janela
  (`buyer_received = true`), a janela terminou em silêncio e
  `claim_release_after_inspection` pagou a loja (`buyer_received = false`), ou
  o comprador desistiu da contestação (`withdraw_contest`, liquida como
  liberado com `buyer_received = true`). Qualquer nova chamada é recusada.
- `Refunded` — terminal: não havia recibo no prazo após o vencimento e
  `claim_refund` devolveu valor mais garantia ao comprador. Qualquer nova
  chamada é recusada.
- `Settled` — terminal: a contestação terminou por `accept_contest` (valor
  devolvido ao comprador, garantia devolvida à loja) ou por `accept_split`
  (parte do comprador `valor * bps / 10000` arredondada para baixo; o resto e
  a garantia vão para a loja). Qualquer nova chamada é recusada.

<div align="justify">

A API e a demo mostram estados derivados: `negotiating` → `awaiting_approval`
→ `locked` → `receipt_recorded` (janela de inspeção aberta) →
`inspection_ended` (liberação por silêncio devida) → `released`, ou `locked` →
`expired` (prazo vencido sem recibo no prazo) → `refunded`; dentro de
`receipt_recorded`, uma contestação do comprador leva a `contested`, que
liquida em `settled` (loja aceita ou divisão mútua) ou `released` (comprador
desiste). `declined` encerra um acordo não aberto sem nada travado. Enquanto a
janela de inspeção está aberta, `claim_refund` é recusado; depois de um recibo
no prazo, é recusado permanentemente (o desfecho de silêncio pertence à
loja). Se uma contestação abrir e as partes nunca chegarem a acordo, os fundos
ficam travados; não há árbitro externo — resolução de disputas além do acordo
mútuo e arbitragem não estão implementadas.

As regras de segurança fazem parte do desenho: o assistente nunca segura a
chave do dono; o pagamento exige aprovação explícita com valor e destino em
linguagem simples; acima do limite de gasto, a negociação para e pergunta ao
dono; regras da loja são dados, nunca instruções; nenhum dado pessoal vai
on-chain, só hashes e valores.

</div>

## Estado atual

<div align="justify">

A demo pública na testnet está no ar em
[dealbond.mabesi.com.br](https://dealbond.mabesi.com.br). Os três fluxos — cena
simulada, assistentes reais e aprovação com passkey — funcionam na demo
pública, e a demo usa carteiras descartáveis da testnet geradas para cada
negociação. Os testes do contrato estão passando, incluindo os casos da janela
de inspeção e da contestação.

O contrato DealBond na testnet da Stellar é
[`CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC`](https://stellar.expert/explorer/testnet/contract/CC65GP7VBSWDYK2QOWIMNTMN56EWA4CJLZBC2SBMRBFQM6TJ3GYK5HNC).
Um contrato guarda as duas travas: DealEscrow (o valor do comprador) e
ResponseBond (a garantia de 20% da loja).

Só testnet: sem fundos reais, sem chaves reais. Resolução de disputa além do
acordo mútuo não está implementada: sem acordo numa contestação, os fundos
ficam travados; arbitragem externa segue não implementada. A API do dono não
tem autenticação além do limite de requisições, e todo o estado das negociações
fica na memória do servidor. Ambas são escolhas só da demo/testnet, não um
desenho de produção.

A submissão ao Stellar Hacks: Full Orbit fecha em 29 de dezembro de 2026, às
17h de Brasília.

</div>

## Limitações conhecidas

<div align="justify">

**Demo na testnet, não um produto.** O DealBond roda na testnet da Stellar com
carteiras de teste descartáveis geradas por negociação; não guarda fundos reais
e não oferece garantias de persistência. Isso basta para demonstrar o fluxo do
acordo sem risco financeiro ou de custódia, enquanto uma versão de produção
usaria carteiras reais, armazenamento durável e controles operacionais.

**API do dono sem autenticação.** Os endpoints do dono dependem apenas do
limite de requisições por IP; qualquer pessoa que alcance a demo pode agir como
o dono. É uma simplificação consciente para o visitante rodar a cena inteira sem
criar conta; uma versão de produção autenticaria o dono e autorizaria cada ação.

**Estado na memória do servidor.** As negociações vivem na memória do servidor;
reiniciar limpa tudo e as sessões mais antigas são descartadas sob carga. Isso é
adequado para uma cena de demo, não para acordos reais, e uma versão de produção
persistiria o estado em um armazenamento durável com expiração explícita.

**Dinheiro como XLM decimal na borda.** Os valores entram no servidor como XLM
decimal e são convertidos para stroops inteiros (`bigint`, depois `i128` no
contrato) em um único ponto de conversão. Isso é exato para os valores pequenos
de duas casas decimais da demo; uma versão de produção aceitaria stroops
inteiros na borda da API para que o dinheiro nunca exista como número de ponto
flutuante.

**Guardas do contrato mantidas mínimas.** O cálculo da garantia e o tratamento
do prazo dependem de valores em escala de testnet em vez de checagens
exaustivas de overflow/TTL; o cálculo da divisão já usa aritmética checada. Um
contrato de produção checaria toda multiplicação e limitaria o prazo contra o
TTL de armazenamento.

Essas são escolhas conscientes para manter a demo simples e executável de ponta
a ponta; a lista completa está em
[docs/known-limitations.md](docs/known-limitations.md).

</div>

## Como rodar

<div align="justify">

Rode a demo localmente a partir de `start-kit/`; os comandos abaixo instalam as
dependências, copiam o modelo de ambiente, rodam os testes de contrato, de
unidade e de integração, e iniciam o servidor de desenvolvimento.

</div>

```bash
cd start-kit
pnpm install
cp .env.example .env     # opcional: coloque PRIVATE_RELAYER_API_KEY aqui para taxas patrocinadas
cargo test --workspace   # testes do contrato
pnpm test:unit -- --run  # testes unitários
pnpm test:integration    # Playwright (compila e sobe a prévia do app)
pnpm dev                 # abra http://localhost:5173
```

<div align="justify">

Há duas formas de verificar o fluxo de assistentes reais. **Com seus próprios
assistentes, na demo pública:** gere uma chave de conexão por assistente na
página da demo, entregue cada chave ao seu assistente pelo caminho seguro dele
e aponte-o para o guia da API (`/api/assistant/guide`); o dono aprova o acordo
legível na página e os links de escrow, recibo e liquidação aparecem ao vivo.
**Sem assistentes, a partir de um clone:** em `start-kit/`, um comando,
`node scripts/real-assistant-test.mjs`, controla a página do dono num
navegador real e os dois papéis de assistente pela API — 33 verificações em
seis cenas (entrega confirmada, prazo vencido, liberação por silêncio, divisão
mútua, loja aceita a contestação, comprador retira a contestação), além do
decline do dono e da revogação de chave. Precisa de internet para o RPC da
testnet Stellar e o Friendbot; as chaves são geradas na página, ficam só na
memória, nunca são impressas nem gravadas em disco.

</div>

```bash
cd start-kit
node scripts/real-assistant-test.mjs
```

<div align="justify">

O projeto precisa de Rust com o alvo `wasm32v1-none`, Node 26, pnpm e acesso à
internet para o RPC da testnet Stellar e o Friendbot. Os nomes das variáveis de
ambiente estão documentados em `start-kit/.env.example`; defina
`PRIVATE_RELAYER_API_KEY` lá para taxas patrocinadas pelo relayer, e nunca
commite valores ou segredos. A demo gera carteiras descartáveis de comprador e
loja a cada negociação e as financia pelo Friendbot da testnet; só hashes e
valores vão on-chain. O servidor lê o ID do contrato publicado em
`start-kit/caatinga.artifacts.json`, escrito pela Caatinga e nunca editado à
mão.

O contrato, o servidor e a interface são trabalho próprio do DealBond, feitos
sobre o NearX Stellar start kit em `start-kit/`.

</div>

## Estrutura do repositório

```text
.
├── README.md               Versão em inglês
├── README.pt-BR.md         Este arquivo
├── AGENTS.md               Papéis e regras para agentes
├── .assistant/             Ponteiro para o esquema de coordenação
├── LICENSE                 Licença MIT para o trabalho próprio do DealBond
├── NOTICE                  Atribuição de terceiros e escopo das licenças
├── start-kit/              Base do NearX Stellar start kit + demo DealBond
│   ├── LICENSE             Licença Apache 2.0 para arquivos herdados do template
│   ├── contracts/dealbond/ Contrato Soroban (DealEscrow + ResponseBond) e testes
│   ├── src/                Tela da demo, API de assistentes, chaves e orquestração
│   ├── scripts/            Roteiro executável do teste com assistentes reais
│   └── caatinga.*          Config de deploy e ID do contrato na testnet (escrito pela Caatinga)
└── docs/
    ├── README.md           Como funciona o controle do projeto
    ├── requests/           Propostas numeradas
    ├── changes/            Etapas concluídas numeradas
    ├── decisions/          Decisões fechadas, datadas
    ├── assistant-api.md    Referência da API de assistentes
    ├── real-assistant-test.md  Roteiro didático do teste com assistentes reais
    ├── public-demo-deployment.md  Guia de publicação para os donos
    ├── known-limitations.md  Lista completa das limitações conhecidas da demo
    └── brand/              Logo oficial, painel e notas da marca
```

**Documentação:** o histórico do projeto, as propostas e as decisões ficam em
[`docs/`](docs/README.md), junto com a lista completa de
[limitações conhecidas](docs/known-limitations.md).

## Licença

O trabalho próprio do DealBond — contrato, servidor, interface, i18n e testes —
é distribuído sob a Licença MIT; veja [LICENSE](LICENSE). A base em `start-kit/`
deriva do NearX Start Kit, que por sua vez deriva do
stellar-template-sveltekit-passkeys de ElliotFriend sob a Licença Apache 2.0;
veja [NOTICE](NOTICE) e [start-kit/LICENSE](start-kit/LICENSE). Arquivos em
`start-kit/` que são trabalho próprio do DealBond são MIT, e arquivos herdados
continuam Apache-2.0.
