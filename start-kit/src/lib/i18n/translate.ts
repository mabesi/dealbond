import { STORE_RULES } from '#lib/dealbond/rules.js';

export type DemoOutcome = {
    capXlm: number;
    scenario: 'delivered' | 'missed' | 'silence' | 'contest';
    priceXlm: number;
    guaranteeXlm: number;
    deadlineSeconds: number;
    deadlineLabel: string;
    inspectionWindowSeconds: number;
    inspectionWindowLabel: string;
};

export type DemoApproval = {
    amountXlm: string;
    guaranteeXlm: string;
    destinationLabel: string;
    destinationAddress: string;
    deadlineLabel: string;
    inspectionWindowSeconds: number;
    inspectionWindowLabel: string;
    plainLines: string[];
};

function shortAddress(address: string): string {
    return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function xlm(value: number): string {
    return value.toFixed(2).replace(/\.?0+$/, '');
}

function duration(seconds: number): string {
    if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} minutos`;
    return `${seconds} segundos`;
}

export function itemLabel(item: string, pt: boolean): string {
    if (pt && item === STORE_RULES.item) return 'Teclado mecânico tátil';
    return item;
}

/** Off-chain demo conversation text in Portuguese (English keeps server text). */
export function localizedDemoMessages(
    outcome: DemoOutcome,
): { from: 'buyer' | 'store'; text: string }[] | null {
    const cap = outcome.capXlm;
    const price = outcome.priceXlm;
    const guarantee = outcome.guaranteeXlm;
    const item = itemLabel(STORE_RULES.item, true);
    const list = xlm(STORE_RULES.listPriceXlm);
    const floor = xlm(STORE_RULES.floorPriceXlm);
    const opening = xlm(Math.min(STORE_RULES.openingOfferXlm, cap));
    const priceTxt = xlm(price);
    const capTxt = xlm(cap);
    const guaranteeTxt = xlm(guarantee);
    const windowTxt = duration(outcome.inspectionWindowSeconds);
    const messages: { from: 'buyer' | 'store'; text: string }[] = [];

    messages.push({
        from: 'store',
        text: `Assistente da loja: "Vendemos o ${item}. O preço de tabela é ${list} XLM; meu menor preço é ${floor} XLM. Todo acordo carrega uma garantia de ${STORE_RULES.guaranteePercent}% da loja."`,
    });

    if (cap < STORE_RULES.floorPriceXlm) {
        messages.push({
            from: 'buyer',
            text: `Assistente do comprador: "O teto de gasto do meu dono para esta compra é ${capTxt} XLM, abaixo do menor preço da loja, ${floor} XLM. Não vou ofertar acima do teto — vou parar e perguntar ao meu dono."`,
        });
        return messages;
    }

    messages.push({
        from: 'buyer',
        text: `Assistente do comprador: "Estou autorizado até ${capTxt} XLM nesta compra. Você aceitaria ${opening} XLM pelo ${item}?"`,
    });

    messages.push({
        from: 'store',
        text: `Assistente da loja: "${opening} XLM fica abaixo do meu menor preço, ${floor} XLM. Consigo fazer ${priceTxt} XLM, entregue dentro do prazo combinado, com a garantia de 20% travada na abertura."`,
    });

    if (price > cap) {
        messages.push({
            from: 'buyer',
            text: `Assistente do comprador: "O melhor preço da loja é ${priceTxt} XLM, acima do teto de ${capTxt} XLM do meu dono. Um preço acima do teto nunca é executado sozinho — vou parar aqui e perguntar ao meu dono."`,
        });
        return messages;
    }

    messages.push({
        from: 'buyer',
        text: `Assistente do comprador: "${priceTxt} XLM está dentro do teto de ${capTxt} XLM do meu dono. Acordo fechado: ${item} por ${priceTxt} XLM, com garantia de ${guaranteeTxt} XLM (${STORE_RULES.guaranteePercent}%) da loja e uma janela de inspeção de ${windowTxt} após um recibo no prazo. Vou preparar o resumo legível para meu dono aprovar."`,
    });
    return messages;
}

export function localizedDeadlineLabel(outcome: DemoOutcome): string {
    return ptDeadlineLabel(outcome.scenario, outcome.deadlineSeconds);
}

export function localizedInspectionLabel(outcome: DemoOutcome): string {
    return ptInspectionLabel(outcome.inspectionWindowSeconds);
}

export function localizedDestinationLabel(pt: boolean): string {
    return pt ? 'a carteira do assistente da loja' : "the store assistant's wallet";
}

function ptDeadlineLabel(scenario: DemoOutcome['scenario'], seconds: number): string {
    if (scenario === 'missed')
        return `${seconds} segundos após sua aprovação (prazo curto de demonstração)`;
    return `${Math.round(seconds / 60)} minutos após sua aprovação`;
}

function ptInspectionLabel(seconds: number): string {
    if (seconds === STORE_RULES.silenceInspectionWindowSeconds) {
        return `${seconds} segundos após um recibo no prazo (janela curta de demonstração)`;
    }
    return `${duration(seconds)} após um recibo no prazo`;
}

export function localizedApprovalLines(approval: DemoApproval, outcome: DemoOutcome): string[] {
    const price = approval.amountXlm;
    const guarantee = approval.guaranteeXlm;
    const item = itemLabel(STORE_RULES.item, true);
    const deadlineLabel = ptDeadlineLabel(outcome.scenario, outcome.deadlineSeconds);
    const inspectionLabel = ptInspectionLabel(outcome.inspectionWindowSeconds);
    return [
        `Você está aprovando um pagamento de ${price} XLM pelo ${item}.`,
        `O dinheiro vai para a carteira do assistente da loja (${shortAddress(approval.destinationAddress)}).`,
        `O assistente da loja trava ${guarantee} XLM (${STORE_RULES.guaranteePercent}%) como garantia no mesmo escrow.`,
        `Prazo de entrega: ${deadlineLabel}.`,
        `Janela de inspeção: ${inspectionLabel}. Se a loja registrar a entrega no prazo, você tem ${duration(outcome.inspectionWindowSeconds)} para confirmar ou contestar a entrega; o silêncio depois disso libera o pagamento e a garantia para a loja.`,
        `Quando a entrega é confirmada com o recibo assinado da loja e sua confirmação "recebi" dentro da janela, a loja recebe ${price} XLM e recupera sua garantia de ${guarantee} XLM.`,
        `Se a loja não registrar um recibo até o prazo de entrega, você recebe ${price} XLM de volta mais a garantia de ${guarantee} XLM da loja.`,
    ];
}

const DEMO_ERRORS_PT: Record<string, string> = {
    'The deal amount is not valid. Please start a new negotiation.':
        'O valor do acordo não é válido. Comece uma nova negociação.',
    'The delivery deadline is not valid. Please try again.':
        'O prazo de entrega não é válido. Tente novamente.',
    "We couldn't find this deal. Please start a new negotiation.":
        'Não encontramos este acordo. Comece uma nova negociação.',
    "This deal is already closed, so that action can't be done again.":
        'Este acordo já foi encerrado, então essa ação não pode ser repetida.',
    'The delivery deadline has already passed, so this deal can no longer be completed.':
        'O prazo de entrega já passou, então este acordo não pode mais ser concluído.',
    "The deadline hasn't passed yet. Wait for the countdown to finish.":
        'O prazo ainda não venceu. Aguarde a contagem regressiva terminar.',
    "The store hasn't delivered a signed receipt yet.":
        'A loja ainda não entregou um recibo assinado.',
    'The store has already submitted a receipt for this deal.':
        'A loja já registrou um recibo para este acordo.',
    "The store's receipt is not valid. Please try again.":
        'O recibo da loja não é válido. Tente novamente.',
    'The inspection window term is not valid. Please start a new negotiation.':
        'O prazo da janela de inspeção não é válido. Comece uma nova negociação.',
    'The inspection window is still open. Wait for the countdown to finish.':
        'A janela de inspeção ainda está aberta. Aguarde a contagem regressiva terminar.',
    'The inspection window has ended, so the buyer can no longer confirm. The payment is released to the store instead.':
        'A janela de inspeção terminou, então o comprador não pode mais confirmar. O pagamento é liberado para a loja.',
    'The store delivered on time, so the buyer refund is no longer available. Silence releases the payment to the store when the inspection window ends.':
        'A loja entregou no prazo, então o reembolso ao comprador não está mais disponível. O silêncio libera o pagamento para a loja quando a janela de inspeção termina.',
    'No on-time delivery was recorded, so the inspection release is not available. Claim the refund instead.':
        'Não houve entrega registrada no prazo, então a liberação por inspeção não está disponível. Peça o reembolso.',
    'This delivery is already contested.': 'Esta entrega já está contestada.',
    'There is no contest open for this deal.': 'Não há contestação aberta para este acordo.',
    'The inspection window has ended, so the delivery can no longer be contested.':
        'A janela de inspeção terminou, então a entrega não pode mais ser contestada.',
    'Only a delivery receipt recorded on time opens the inspection window and allows a contest.':
        'Só um recibo de entrega registrado no prazo abre a janela de inspeção e permite contestação.',
    'The split must keep the buyer share between 0% and 100%.':
        'A divisão deve manter a parte do comprador entre 0% e 100%.',
    'That split proposal was replaced by a newer one. Accept the latest proposal instead.':
        'Essa proposta de divisão foi substituída por uma mais nova. Aceite a proposta mais recente.',
    'The side that proposed the split cannot accept its own proposal.':
        'O lado que propôs a divisão não pode aceitar a própria proposta.',
    'This delivery is contested: confirm, refund and inspection release are frozen until the contest is settled.':
        'Esta entrega está contestada: confirmação, reembolso e liberação por inspeção ficam congelados até a contestação ser resolvida.',
    'The contest reason is not valid. Describe the problem in a short sentence.':
        'O motivo da contestação não é válido. Descreva o problema em uma frase curta.',
    'Only the buyer or the store of this deal can do that.':
        'Só o comprador ou a loja deste acordo podem fazer isso.',
    'No split has been proposed yet.': 'Nenhuma divisão foi proposta ainda.',
    'Enter a spending cap between 0.01 and 10,000 XLM.':
        'Informe um teto de gasto entre 0,01 e 10.000 XLM.',
    'Choose one of the three demo outcomes.': 'Escolha um dos quatro desfechos da demo.',
    'Start the negotiation first, then approve the deal.':
        'Inicie a negociação primeiro e depois aprove o acordo.',
    'The owner has to approve the readable agreement before anything is locked. Nothing was paid.':
        'O dono precisa aprovar o acordo legível antes de qualquer trava. Nada foi pago.',
    'The approved terms do not match the agreement shown. Nothing was paid — please run the negotiation again.':
        'Os termos aprovados não correspondem ao acordo exibido. Nada foi pago — faça a negociação novamente.',
    'The agreed price is above your spending cap, so nothing was paid. Raise the cap and run the negotiation again if you want to continue.':
        'O preço combinado está acima do seu teto de gasto, então nada foi pago. Aumente o teto e faça a negociação novamente se quiser continuar.',
    'This deal has already been opened.': 'Este acordo já foi aberto.',
    'There is no open deal yet. Start the negotiation first.':
        'Ainda não há acordo aberto. Inicie a negociação primeiro.',
    'This deal is already closed.': 'Este acordo já foi encerrado.',
    'In the missed-deadline scene the store does not deliver. Use the refund when the countdown ends.':
        'Na cena do prazo vencido a loja não entrega. Use o reembolso quando a contagem terminar.',
    'The store has already submitted the receipt.': 'A loja já registrou o recibo.',
    'A timely delivery receipt is needed to start the inspection window.':
        'É preciso um recibo de entrega no prazo para iniciar a janela de inspeção.',
    'Describe the problem with the delivery in a short sentence (up to 300 characters).':
        'Descreva o problema com a entrega em uma frase curta (até 300 caracteres).',
    'That split proposal is no longer the current one. Accept the latest proposal instead.':
        'Essa proposta de divisão não é mais a atual. Aceite a proposta mais recente.',
    'This demo session has expired. Start a new negotiation.':
        'Esta sessão da demo expirou. Comece uma nova negociação.',
    'The test network faucet is busy right now, so the demo wallets could not be funded. Please try again in a moment.':
        'A torneira da rede de teste está ocupada agora, então as carteiras da demo não puderam ser financiadas. Tente novamente em instantes.',
    'The test network could not process the transaction right now. Nothing was lost — please try again.':
        'A rede de teste não conseguiu processar a transação agora. Nada foi perdido — tente novamente.',
    'Something went wrong while talking to the test network. Nothing was lost — please try again.':
        'Algo deu errado ao falar com a rede de teste. Nada foi perdido — tente novamente.',
    'Something went wrong while talking to the demo server. Please try again.':
        'Algo deu errado ao falar com o servidor da demo. Tente novamente.',
    'The negotiation could not start. Please try again.':
        'A negociação não pôde começar. Tente novamente.',
    'The deal could not be opened. Nothing was paid.':
        'O acordo não pôde ser aberto. Nada foi pago.',
    'The store could not deliver the receipt. Please try again.':
        'A loja não conseguiu entregar o recibo. Tente novamente.',
    'The payment could not be released. Nothing was lost.':
        'O pagamento não pôde ser liberado. Nada foi perdido.',
    'The delivery could not be contested. Please try again.':
        'A entrega não pôde ser contestada. Tente novamente.',
    'The split proposal could not be recorded. Please try again.':
        'A proposta de divisão não pôde ser registrada. Tente novamente.',
    'The split could not be accepted. Please try again.':
        'A divisão não pôde ser aceita. Tente novamente.',
    'The inspection release could not be claimed yet. Please try again.':
        'A liberação por inspeção ainda não pôde ser pedida. Tente novamente.',
    'The refund could not be claimed yet. Please try again.':
        'O reembolso ainda não pôde ser pedido. Tente novamente.',
    'The key could not be generated.': 'A chave não pôde ser gerada.',
    'The key could not be generated. Please try again.':
        'A chave não pôde ser gerada. Tente novamente.',
    'The key could not be regenerated.': 'A chave não pôde ser gerada novamente.',
    'The key could not be regenerated. Please try again.':
        'A chave não pôde ser gerada novamente. Tente novamente.',
    'The key could not be revoked.': 'A chave não pôde ser revogada.',
    'The key could not be revoked. Please try again.':
        'A chave não pôde ser revogada. Tente novamente.',
    'Assistant name must be between 1 and 60 characters.':
        'O nome do assistente deve ter entre 1 e 60 caracteres.',
    'Enter an assistant name.': 'Informe um nome de assistente.',
    'Choose the role buyer or store.': 'Escolha o papel comprador ou loja.',
    'Assistant not found.': 'Assistente não encontrado.',
    'This negotiation is not waiting for owner approval.':
        'Esta negociação não está aguardando aprovação do dono.',
    'Owner declined the agreement. Nothing was locked.':
        'O dono recusou o acordo. Nada foi travado.',
    'The delivery deadline passed before approval, so nothing was locked. Ask the assistants to negotiate again.':
        'O prazo de entrega venceu antes da aprovação, então nada foi travado. Peça aos assistentes para negociar novamente.',
    'The approved terms do not match the agreement shown. Nothing was paid — ask the assistants to negotiate again.':
        'Os termos aprovados não correspondem ao acordo exibido. Nada foi pago — peça aos assistentes para negociar novamente.',
    'The delivery is contested: automatic inspection release is frozen until the contest is settled.':
        'A entrega está contestada: a liberação automática por inspeção fica congelada até a contestação ser resolvida.',
    'The delivery is contested: confirmation is frozen until the contest is settled.':
        'A entrega está contestada: a confirmação fica congelada até a contestação ser resolvida.',
    'The delivery is contested: confirm, refund and automatic release are frozen until the contest is settled.':
        'A entrega está contestada: confirmação, reembolso e liberação automática ficam congelados até a contestação ser resolvida.',
    'There is no open deal yet.': 'Ainda não há acordo aberto.',
    'The store assistant has not joined with its rules yet.':
        'O assistente da loja ainda não entrou com as regras.',
    'The connection key is not valid. Check that it was copied correctly.':
        'A chave de conexão não é válida. Verifique se foi copiada corretamente.',
    'The connection key is not valid or was revoked. Ask the owner for a new key.':
        'A chave de conexão não é válida ou foi revogada. Peça uma nova chave ao dono.',
    'A connection key is required. Send it as "Authorization: Bearer <key>".':
        'É necessária uma chave de conexão. Envie-a como "Authorization: Bearer <chave>".',
    'An assistant cannot accept its own proposal; the other side must accept it.':
        'Um assistente não pode aceitar a própria proposta; o outro lado precisa aceitá-la.',
    'That action could not be completed. Nothing was lost — please try again.':
        'Não foi possível concluir essa ação. Nada foi perdido — tente novamente.',
};

export function translateDemoError(message: string | null | undefined): string {
    if (!message)
        return DEMO_ERRORS_PT[
            'Something went wrong while talking to the test network. Nothing was lost — please try again.'
        ];
    return (
        DEMO_ERRORS_PT[message] ??
        'Algo deu errado ao falar com a rede de teste. Nada foi perdido — tente novamente.'
    );
}

const REAL_ERRORS_PT: Record<string, string> = {
    INVALID_NAME: 'Informe um nome de assistente.',
    INVALID_ROLE: 'Escolha o papel comprador ou loja.',
    ASSISTANT_NOT_FOUND: 'Assistente não encontrado.',
    INVALID_ITEM: 'O item deve ser um texto não vazio de até 120 caracteres.',
    INVALID_SPENDING_CAP: 'O teto de gasto deve ser um número positivo de até 10.000 XLM.',
    INVALID_STORE_RULES:
        'As regras da loja estão ausentes ou inválidas: list price, lowest price, prazo e garantia de 20% (janela de inspeção entre 1s e 7 dias).',
    ALREADY_JOINED: 'Um assistente da loja já entrou nesta negociação.',
    INVALID_PROPOSAL: 'O preço proposto deve ser um número positivo.',
    INVALID_DEADLINE: 'O prazo deve ser um número inteiro de segundos entre 1 e 86400.',
    ABOVE_SPENDING_CAP: 'O preço proposto está acima do teto de gasto do comprador.',
    BELOW_STORE_MINIMUM: 'O preço proposto está abaixo do menor preço da loja.',
    DEADLINE_OUT_OF_RULES: 'O prazo proposto está acima do máximo aceito pela loja.',
    PROPOSAL_NOT_FOUND: 'Proposta não encontrada nesta negociação.',
    CANNOT_ACCEPT_OWN_PROPOSAL:
        'Um assistente não pode aceitar a própria proposta; o outro lado precisa aceitá-la.',
    WRONG_ROLE: 'Este papel não pode fazer essa ação.',
    NOT_PARTICIPANT: 'Este assistente não faz parte desta negociação.',
    INVALID_STATE: 'Essa ação não é permitida no estado atual da negociação.',
    NO_NEGOTIATION: 'Inicie a negociação primeiro e depois aprove o acordo.',
    NO_DEAL: 'Ainda não há acordo aberto. Inicie a negociação primeiro.',
    OWNER_APPROVAL_REQUIRED:
        'O dono precisa aprovar o acordo legível antes de qualquer trava. Nada foi pago.',
    APPROVAL_MISMATCH:
        'Os termos aprovados não correspondem ao acordo exibido. Nada foi pago — faça a negociação novamente.',
    DEADLINE_PASSED: 'O prazo de entrega já passou.',
    OWNER_APPROVAL: 'O dono precisa aprovar o acordo legível.',
    FRIENDBOT_BUSY: 'A torneira da rede de teste está ocupada agora. Tente novamente em instantes.',
    RECEIPT_ALREADY_RECORDED: 'A loja já registrou um recibo para este acordo.',
    REFUND_BLOCKED_BY_RECEIPT:
        'A loja registrou um recibo no prazo, então o reembolso ao comprador não está mais disponível.',
    INSPECTION_RELEASE_UNAVAILABLE: 'Não houve recibo no prazo para iniciar a janela de inspeção.',
    INSPECTION_WINDOW_ENDED:
        'A janela de inspeção terminou, então o comprador não pode mais confirmar. O pagamento é liberado para a loja.',
    CONTEST_ALREADY_OPEN: 'Esta entrega já está contestada.',
    CONTEST_NOT_OPEN: 'Não há contestação aberta para este acordo.',
    CONTEST_WINDOW_CLOSED:
        'A janela de inspeção terminou, então a entrega não pode mais ser contestada.',
    NO_TIMELY_RECEIPT:
        'Só um recibo de entrega registrado no prazo abre a janela de inspeção e permite contestação.',
    INVALID_SPLIT: 'A divisão deve manter a parte do comprador entre 0% e 100%.',
    INVALID_CONTEST_REASON:
        'Descreva o problema com a entrega em uma frase curta (até 300 caracteres).',
    CONTEST_OPEN:
        'Esta entrega está contestada: confirmação, reembolso e liberação por inspeção ficam congelados até a contestação ser resolvida.',
    STALE_SPLIT_PROPOSAL:
        'Essa proposta de divisão foi substituída por uma mais nova. Aceite a proposta mais recente.',
    CANNOT_ACCEPT_OWN_SPLIT: 'O lado que propôs a divisão não pode aceitar a própria proposta.',
    SPLIT_PROPOSAL_MISSING: 'Nenhuma divisão foi proposta ainda.',
    NOT_DEAL_PARTY: 'Só o comprador ou a loja deste acordo podem fazer isso.',
    STORE_NOT_JOINED: 'O assistente da loja ainda não entrou com as regras.',
    NEGOTIATION_NOT_FOUND: 'Negociação não encontrada.',
    CONTEST_NOT_SIMULATED: 'Esta cena não simula contestação.',
    RATE_LIMITED: 'Muitas requisições. Aguarde alguns segundos e tente novamente.',
    TOO_MANY_OPEN_NEGOTIATIONS:
        'A demo pública atingiu o limite de negociações abertas. Aguarde alguns minutos e tente novamente.',
    PAYLOAD_TOO_LARGE: 'A requisição é grande demais para a API.',
    INTERNAL_ERROR:
        'Algo deu errado ao falar com a rede de teste. Nada foi perdido — tente novamente.',
    MISSING_KEY: 'É necessária uma chave de conexão válida.',
    INVALID_KEY: 'A chave de conexão não é válida ou foi revogada.',
    CONTRACT_ERROR_1: 'O valor do acordo não é válido. Comece uma nova negociação.',
    CONTRACT_ERROR_2: 'O prazo de entrega não é válido. Tente novamente.',
    CONTRACT_ERROR_3: 'Não encontramos este acordo. Comece uma nova negociação.',
    CONTRACT_ERROR_4: 'Este acordo já foi encerrado, então essa ação não pode ser repetida.',
    CONTRACT_ERROR_5:
        'O prazo de entrega já passou, então este acordo não pode mais ser concluído.',
    CONTRACT_ERROR_6: 'O prazo ainda não venceu. Aguarde a contagem regressiva terminar.',
    CONTRACT_ERROR_7: 'A loja ainda não entregou um recibo assinado.',
    CONTRACT_ERROR_8: 'A loja já registrou um recibo para este acordo.',
    CONTRACT_ERROR_9: 'O recibo da loja não é válido. Tente novamente.',
    CONTRACT_ERROR_10: 'O prazo da janela de inspeção não é válido. Comece uma nova negociação.',
    CONTRACT_ERROR_11:
        'A janela de inspeção ainda está aberta. Aguarde a contagem regressiva terminar.',
    CONTRACT_ERROR_12:
        'A janela de inspeção terminou, então o comprador não pode mais confirmar. O pagamento é liberado para a loja.',
    CONTRACT_ERROR_13:
        'A loja entregou no prazo, então o reembolso ao comprador não está mais disponível. O silêncio libera o pagamento para a loja quando a janela de inspeção termina.',
    CONTRACT_ERROR_14:
        'Não houve entrega registrada no prazo, então a liberação por inspeção não está disponível. Peça o reembolso.',
    CONTRACT_ERROR_15: 'Esta entrega já está contestada.',
    CONTRACT_ERROR_16: 'Não há contestação aberta para este acordo.',
    CONTRACT_ERROR_17:
        'A janela de inspeção terminou, então a entrega não pode mais ser contestada.',
    CONTRACT_ERROR_18: 'Só um recibo no prazo permite contestação.',
    CONTRACT_ERROR_19: 'A divisão deve manter a parte do comprador entre 0% e 100%.',
    CONTRACT_ERROR_20: 'Essa proposta de divisão foi substituída por uma mais nova.',
    CONTRACT_ERROR_21: 'O lado que propôs a divisão não pode aceitar a própria proposta.',
    CONTRACT_ERROR_22: 'A entrega está contestada: os desfechos automáticos estão congelados.',
    CONTRACT_ERROR_23: 'O motivo da contestação não é válido.',
    CONTRACT_ERROR_24: 'Só o comprador ou a loja deste acordo podem fazer isso.',
    CONTRACT_ERROR_25: 'Nenhuma divisão foi proposta ainda.',
    ALREADY_OPENED: 'Este acordo já foi aberto.',
    CAP_BLOCKED:
        'O preço combinado está acima do seu teto de gasto, então nada foi pago. Aumente o teto e faça a negociação novamente se quiser continuar.',
    DEAL_NOT_OPEN: 'Este acordo já foi encerrado.',
    DELIVERY_NOT_SIMULATED:
        'Na cena do prazo vencido a loja não entrega. Use o reembolso quando a contagem terminar.',
    INSPECTION_NOT_STARTED:
        'É preciso um recibo de entrega no prazo para iniciar a janela de inspeção.',
    INVALID_CAP: 'Informe um teto de gasto entre 0,01 e 10.000 XLM.',
    INVALID_REASON: 'Descreva o problema com a entrega em uma frase curta (até 300 caracteres).',
    INVALID_SCENARIO: 'Escolha um dos quatro desfechos da demo.',
    RECEIPT_ALREADY_SUBMITTED: 'A loja já registrou o recibo.',
    RECEIPT_MISSING: 'A loja ainda não entregou um recibo assinado.',
    SESSION_EXPIRED: 'Esta sessão da demo expirou. Comece uma nova negociação.',
    SUBMIT_FAILED:
        'A rede de teste não conseguiu processar a transação agora. Nada foi perdido — tente novamente.',
};

export function translateRealError(code: string | null | undefined, fallback?: string): string {
    if (code && REAL_ERRORS_PT[code]) return REAL_ERRORS_PT[code];
    if (fallback && DEMO_ERRORS_PT[fallback]) return DEMO_ERRORS_PT[fallback];
    return 'Não foi possível concluir essa ação. Nada foi perdido — tente novamente.';
}
