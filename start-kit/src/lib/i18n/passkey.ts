/** Portuguese (pt-BR) messages for the passkey approval flow and relayer errors. */

const RELAYER_ERRORS_PT: Record<string, string> = {
    FORBIDDEN_ORIGIN: 'Esta rota só aceita requisições da página do DealBond.',
    INVALID_PAYLOAD_SHAPE:
        'Esta rota só aceita um payload assinado de aprovação com passkey do DealBond, com a função de contrato e suas entradas de autorização.',
    INVALID_PAYLOAD_XDR: 'O payload de aprovação não é um XDR Stellar válido.',
    INVALID_PAYLOAD_TARGET: 'Esta rota só aceita chamadas open_deal para o contrato do DealBond.',
    INVALID_PAYLOAD_TERMS:
        'A aprovação não corresponde ao resumo com passkey: 10 XLM, garantia de 2 XLM da loja, prazo de 1 hora, janela de inspeção de 2 minutos e este contrato.',
    UNSIGNED_PAYLOAD:
        'O payload de aprovação não está assinado pela passkey do comprador e pela conta da loja.',
    INVALID_PAYLOAD_AUTH:
        'O payload de aprovação precisa trazer exatamente uma entrada de autorização assinada para a conta passkey do comprador e uma para a conta da loja, correspondendo à chamada open_deal.',
    RELAYER_NOT_CONFIGURED:
        'A relayer não está configurada neste servidor, então nada foi enviado.',
    RELAYER_UNAUTHORIZED:
        'As credenciais da relayer do servidor foram rejeitadas pela OpenZeppelin. Nada foi enviado.',
    RELAYER_BUSY:
        'A relayer OpenZeppelin está ocupada agora. Nada foi enviado; tente novamente em instantes.',
    RELAYER_REJECTED: 'A relayer OpenZeppelin rejeitou a aprovação. Nada foi enviado.',
    RELAYER_UNAVAILABLE:
        'A relayer OpenZeppelin está indisponível agora. Nada foi enviado; tente novamente em instantes.',
    RATE_LIMITED: 'Muitas requisições. Aguarde alguns segundos e tente novamente.',
    PAYLOAD_TOO_LARGE: 'O payload de aprovação é grande demais.',
};

const CONTRACT_REASON_PT: Record<string, string> = {
    'the deal amount is not valid': 'o valor do acordo não é válido',
    'the delivery deadline is not valid because it is not in the future':
        'o prazo de entrega não é válido porque não está no futuro',
    'the deal was not found on Stellar testnet': 'o acordo não foi encontrado na testnet Stellar',
    'the deal is already closed': 'o acordo já foi encerrado',
    'the delivery deadline has already passed': 'o prazo de entrega já passou',
    'the delivery deadline has not passed yet': 'o prazo de entrega ainda não passou',
    'the store has not recorded a signed receipt yet':
        'a loja ainda não registrou um recibo assinado',
    'the store has already recorded a receipt': 'a loja já registrou um recibo',
    'the delivery receipt is not valid': 'o recibo de entrega não é válido',
    'the inspection window is not valid': 'a janela de inspeção não é válida',
    'the inspection window is still open': 'a janela de inspeção ainda está aberta',
    'the inspection window has already ended': 'a janela de inspeção já terminou',
    'the buyer refund is blocked because the store delivered on time':
        'o reembolso ao comprador está bloqueado porque a loja entregou no prazo',
    'the inspection release is not available without a timely receipt':
        'a liberação por inspeção não está disponível sem um recibo no prazo',
    'the delivery is already contested': 'a entrega já está contestada',
    'there is no open contest for this deal': 'não há contestação aberta para este acordo',
    'the inspection window has ended, so the delivery can no longer be contested':
        'a janela de inspeção terminou, então a entrega não pode mais ser contestada',
    'a timely delivery receipt is required before contesting':
        'é preciso um recibo de entrega no prazo antes de contestar',
    'the split must keep the buyer share between 0% and 100%':
        'a divisão deve manter a parte do comprador entre 0% e 100%',
    'the split proposal was replaced by a newer one':
        'a proposta de divisão foi substituída por uma mais nova',
    'the side that proposed the split cannot accept its own proposal':
        'o lado que propôs a divisão não pode aceitar a própria proposta',
    'the delivery is contested, so automatic outcomes are frozen':
        'a entrega está contestada, então os desfechos automáticos estão congelados',
    'the contest reason is not valid': 'o motivo da contestação não é válido',
    'only the buyer or the store of this deal can do that':
        'só o comprador ou a loja deste acordo podem fazer isso',
    'no split has been proposed yet': 'nenhuma divisão foi proposta ainda',
};

const PASSKEY_MESSAGES_PT: Record<string, string> = {
    // Passkey prompt cancellation and timeouts.
    'Passkey prompt cancelled. No account was created and nothing was deployed.':
        'Prompt de passkey cancelado. Nenhuma conta foi criada e nada foi publicado.',
    'Passkey prompt cancelled. You are still logged out.':
        'Prompt de passkey cancelado. Você continua desconectado.',
    'Passkey prompt cancelled. The approval was not signed and nothing was submitted.':
        'Prompt de passkey cancelado. A aprovação não foi assinada e nada foi enviado.',
    'Passkey prompt cancelled. Nothing was changed.':
        'Prompt de passkey cancelado. Nada foi alterado.',
    'The passkey prompt timed out. No account was created and nothing was deployed.':
        'O prompt de passkey expirou. Nenhuma conta foi criada e nada foi publicado.',
    'The passkey prompt timed out. You are still logged out.':
        'O prompt de passkey expirou. Você continua desconectado.',
    'The passkey prompt timed out. The approval was not signed and nothing was submitted.':
        'O prompt de passkey expirou. A aprovação não foi assinada e nada foi enviado.',
    'The passkey prompt timed out. Nothing was changed.':
        'O prompt de passkey expirou. Nada foi alterado.',
    // Browser / WebAuthn.
    'This browser does not support this passkey method. Use Chrome for a device passkey or QR code, or connect a physical security key.':
        'Este navegador não suporta este método de passkey. Use o Chrome para uma passkey de dispositivo ou código QR, ou conecte uma chave de segurança física.',
    'This device already has a passkey for this test. Use "Log back in with passkey" or choose a different passkey name.':
        'Este dispositivo já tem uma passkey para este teste. Use "Entrar novamente com passkey" ou escolha outro nome de passkey.',
    'The browser blocked the passkey prompt on this address. Open the test page at http://localhost:5173/passkey-test.':
        'O navegador bloqueou o prompt de passkey neste endereço. Abra a página de teste em http://localhost:5173/passkey-test.',
    'The authenticator could not create the passkey with the requested settings.':
        'O autenticador não conseguiu criar a passkey com as configurações pedidas.',
    'The passkey request failed before the device could complete it.':
        'A solicitação de passkey falhou antes de o dispositivo concluir.',
    // Smart Account Kit.
    'No smart account is connected. Create the disposable account first or log back in.':
        'Nenhuma smart account está conectada. Crie a conta descartável primeiro ou entre novamente.',
    'This passkey belongs to more than one smart account, so this test cannot choose one automatically.':
        'Esta passkey pertence a mais de uma smart account, então este teste não consegue escolher uma automaticamente.',
    'This passkey is not a signer on the connected smart account.':
        'Esta passkey não é signatária da smart account conectada.',
    'The smart account creation could not be verified on Stellar testnet.':
        'Não foi possível verificar a criação da smart account na testnet Stellar.',
    'The smart account runs contract code this test does not accept.':
        'A smart account roda um código de contrato que este teste não aceita.',
    'No passkey credential was found for this smart account.':
        'Nenhuma credencial de passkey foi encontrada para esta smart account.',
    'The passkey is not a signer on this smart account.':
        'A passkey não é signatária desta smart account.',
    'This test cannot sign for this smart account contract version.':
        'Este teste não consegue assinar para esta versão do contrato da smart account.',
    'The smart account contract rejected the action.':
        'O contrato da smart account rejeitou a ação.',
    'The authorization entry does not belong to the connected smart account.':
        'A entrada de autorização não pertence à smart account conectada.',
    'The signing request did not include the smart account context rule ID.':
        'A solicitação de assinatura não incluiu o ID da regra de contexto da smart account.',
    'No passkey credential is selected for signing.':
        'Nenhuma credencial de passkey está selecionada para assinar.',
    'The authorization entry was already signed with a different context rule ID.':
        'A entrada de autorização já foi assinada com outro ID de regra de contexto.',
    'This authorization entry type is not supported by passkey signing.':
        'Este tipo de entrada de autorização não é suportado pela assinatura com passkey.',
    'The smart account simulation failed before anything was submitted.':
        'A simulação da smart account falhou antes de qualquer envio.',
    'The transaction was not submitted.': 'A transação não foi enviada.',
    'The action failed without an error message.': 'A ação falhou sem mensagem de erro.',
    // Page flow messages.
    'The test client is not ready yet.': 'O cliente de teste ainda não está pronto.',
    'Create the disposable passkey account and stay logged in before approving the deal.':
        'Crie a conta descartável com passkey e continue conectado antes de aprovar o acordo.',
    'No existing smart account was found for that passkey. Create the disposable passkey account first.':
        'Nenhuma smart account existente foi encontrada para essa passkey. Crie primeiro a conta descartável com passkey.',
    'The simulation returned an unexpected authorization entry. Nothing was signed or submitted.':
        'A simulação retornou uma entrada de autorização inesperada. Nada foi assinado ou enviado.',
    'Could not check whether the relayer is configured. Nothing will be submitted until the server answers.':
        'Não foi possível verificar se a relayer está configurada. Nada será enviado até o servidor responder.',
    'Could not reach the DealBond server to submit the approval. Nothing was submitted; check the connection and try again.':
        'Não foi possível alcançar o servidor do DealBond para enviar a aprovação. Nada foi enviado; verifique a conexão e tente novamente.',
    'The approval was submitted to Stellar testnet but the transaction failed on-chain. No deal opened.':
        'A aprovação foi enviada à testnet Stellar, mas a transação falhou on-chain. Nenhum acordo foi aberto.',
    'The relayer accepted the approval, but Stellar testnet did not confirm it within 45 seconds. Check the transaction link before trying again.':
        'A relayer aceitou a aprovação, mas a testnet Stellar não a confirmou em 45 segundos. Confira o link da transação antes de tentar novamente.',
    'The OpenZeppelin relayer answered without a valid transaction hash. Nothing was submitted.':
        'A relayer OpenZeppelin respondeu sem um hash de transação válido. Nada foi enviado.',
    'The simulation failed the authorization check. The buyer or store authorization was not accepted. Nothing was signed or submitted.':
        'A simulação falhou na verificação de autorização. A autorização do comprador ou da loja não foi aceita. Nada foi assinado ou enviado.',
    'The simulation rejected the open_deal call because its arguments did not match the contract. Nothing was signed or submitted.':
        'A simulação rejeitou a chamada open_deal porque os argumentos não correspondem ao contrato. Nada foi assinado ou enviado.',
    'The simulation needed an account or contract entry that does not exist on Stellar testnet yet. Nothing was signed or submitted.':
        'A simulação precisou de uma conta ou entrada de contrato que ainda não existe na testnet Stellar. Nada foi assinado ou enviado.',
    'The test network rejected the simulation without an error message. Nothing was signed or submitted.':
        'A rede de teste rejeitou a simulação sem mensagem de erro. Nada foi assinado ou enviado.',
    'Could not reach Stellar testnet to simulate open_deal. Nothing was signed or submitted.':
        'Não foi possível alcançar a testnet Stellar para simular open_deal. Nada foi assinado ou enviado.',
    // Server relayer messages.
    'This route only accepts requests from the DealBond page.':
        'Esta rota só aceita requisições da página do DealBond.',
    'Send the approval payload as a JSON object.':
        'Envie o payload de aprovação como um objeto JSON.',
    'This route accepts only one signed DealBond passkey approval payload with a contract function and its authorization entries.':
        'Esta rota só aceita um payload assinado de aprovação com passkey do DealBond, com a função de contrato e suas entradas de autorização.',
    'The approval payload has no signed authorization entries.':
        'O payload de aprovação não tem entradas de autorização assinadas.',
    "The approval payload's authorization entries are not valid Stellar XDR.":
        'As entradas de autorização do payload de aprovação não são XDR Stellar válido.',
    'The approval payload is not valid Stellar XDR.':
        'O payload de aprovação não é um XDR Stellar válido.',
    'This route only accepts open_deal calls to the DealBond contract.':
        'Esta rota só aceita chamadas open_deal para o contrato do DealBond.',
    'The approval does not match the passkey deal summary: 10 XLM, 2 XLM store guarantee, 1-hour deadline, 2-minute inspection window and this contract.':
        'A aprovação não corresponde ao resumo com passkey: 10 XLM, garantia de 2 XLM da loja, prazo de 1 hora, janela de inspeção de 2 minutos e este contrato.',
    'Source-account authorization is not accepted on this route; use signed address authorization entries.':
        'Autorização source-account não é aceita nesta rota; use entradas de autorização de endereço assinadas.',
    'The approval payload must carry exactly one signed authorization entry for the buyer passkey account and one for the store account, matching the open_deal call.':
        'O payload de aprovação precisa trazer exatamente uma entrada de autorização assinada para a conta passkey do comprador e uma para a conta da loja, correspondendo à chamada open_deal.',
    'The approval payload is not signed by both the buyer passkey and the store account.':
        'O payload de aprovação não está assinado pela passkey do comprador e pela conta da loja.',
    'The approval payload authorizations do not match the open_deal call.':
        'As autorizações do payload de aprovação não correspondem à chamada open_deal.',
    'The approval payload must carry exactly one signed authorization entry for the buyer passkey account and one for the store account.':
        'O payload de aprovação precisa trazer exatamente uma entrada de autorização assinada para a conta passkey do comprador e uma para a conta da loja.',
    'The relayer is not configured on this server, so nothing was submitted.':
        'A relayer não está configurada neste servidor, então nada foi enviado.',
    'Approval signed with the passkey. The relayer is not configured on this server, so nothing was submitted and no deal opened.':
        'Aprovação assinada com a passkey. A relayer não está configurada neste servidor, então nada foi enviado e nenhum acordo foi aberto.',
    'Approval signed with the passkey. The relayer status could not be confirmed, so nothing was submitted and no deal opened.':
        'Aprovação assinada com a passkey. O status da relayer não pôde ser confirmado, então nada foi enviado e nenhum acordo foi aberto.',
    "The server's relayer credentials were rejected by OpenZeppelin. Nothing was submitted.":
        'As credenciais da relayer do servidor foram rejeitadas pela OpenZeppelin. Nada foi enviado.',
    'The OpenZeppelin relayer is busy right now. Nothing was submitted; try again in a moment.':
        'A relayer OpenZeppelin está ocupada agora. Nada foi enviado; tente novamente em instantes.',
    'The OpenZeppelin relayer rejected the approval payload as invalid. Nothing was submitted.':
        'A relayer OpenZeppelin rejeitou o payload de aprovação como inválido. Nada foi enviado.',
    'The OpenZeppelin relayer could not simulate the approval, so it was not submitted.':
        'A relayer OpenZeppelin não conseguiu simular a aprovação, então ela não foi enviada.',
    'The OpenZeppelin relayer reported that the approval failed on-chain. No deal opened.':
        'A relayer OpenZeppelin informou que a aprovação falhou on-chain. Nenhum acordo foi aberto.',
    'The OpenZeppelin relayer rejected the approval because its time bounds had expired. Nothing was submitted.':
        'A relayer OpenZeppelin rejeitou a aprovação porque o prazo dela expirou. Nada foi enviado.',
    'The OpenZeppelin relayer rejected the approval because the network fee exceeded its limit. Nothing was submitted.':
        'A relayer OpenZeppelin rejeitou a aprovação porque a taxa de rede passou do limite. Nada foi enviado.',
    'The OpenZeppelin relayer is unavailable right now. Nothing was submitted; try again in a moment.':
        'A relayer OpenZeppelin está indisponível agora. Nada foi enviado; tente novamente em instantes.',
    'Could not reach the OpenZeppelin relayer. Nothing was submitted; check the connection and try again.':
        'Não foi possível alcançar a relayer OpenZeppelin. Nada foi enviado; verifique a conexão e tente novamente.',
    'The OpenZeppelin relayer answered with an unexpected response. Nothing was submitted.':
        'A relayer OpenZeppelin respondeu de forma inesperada. Nada foi enviado.',
};

export function translatePasskeyMessage(message: string | null | undefined): string {
    if (!message) return '';
    const trimmed = message.trim();
    if (PASSKEY_MESSAGES_PT[trimmed]) return PASSKEY_MESSAGES_PT[trimmed];

    let match = trimmed.match(
        /^The smart account was deployed at (.+), but Friendbot did not fund it on Stellar testnet\. The account cannot pay the 10 XLM deal amount yet\.$/,
    );
    if (match) {
        return `A smart account foi publicada em ${match[1]}, mas a Friendbot não a financiou na testnet Stellar. A conta ainda não pode pagar os 10 XLM do acordo.`;
    }
    match = trimmed.match(
        /^Friendbot answered HTTP (\d+) while funding the disposable (deployer|store)\./,
    );
    if (match) {
        return match[2] === 'deployer'
            ? `A Friendbot respondeu HTTP ${match[1]} ao financiar o deployer descartável. A smart account não foi criada.`
            : `A Friendbot respondeu HTTP ${match[1]} ao financiar a loja descartável. A aprovação não foi assinada nem enviada.`;
    }
    match = trimmed.match(
        /^The disposable (deployer|store) did not appear on Stellar testnet after Friendbot funding\./,
    );
    if (match) {
        return match[1] === 'deployer'
            ? 'O deployer descartável não apareceu na testnet Stellar após o financiamento da Friendbot. A smart account não foi criada.'
            : 'A loja descartável não apareceu na testnet Stellar após o financiamento da Friendbot. A aprovação não foi assinada nem enviada.';
    }
    match = trimmed.match(
        /^The simulation succeeded but returned no authorization entry for the buyer smart account (.+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        return `A simulação teve sucesso, mas não retornou entrada de autorização para a smart account do comprador ${match[1]}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(
        /^The simulation returned no authorization entry for the store account (.+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        return `A simulação não retornou entrada de autorização para a conta da loja ${match[1]}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(
        /^The contract rejected the simulation because the (.+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        const reason = CONTRACT_REASON_PT[`the ${match[1]}`] ?? `the ${match[1]}`;
        return `O contrato rejeitou a simulação porque ${reason}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(
        /^The contract rejected the simulation with error code #(\d+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        return `O contrato rejeitou a simulação com o código de erro #${match[1]}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(
        /^The test network rejected the simulation: (.+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        return `A rede de teste rejeitou a simulação: ${match[1]}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(
        /^Could not reach Stellar testnet to simulate open_deal: (.+)\. Nothing was signed or submitted\.$/,
    );
    if (match) {
        return `Não foi possível alcançar a testnet Stellar para simular open_deal: ${match[1]}. Nada foi assinado ou enviado.`;
    }
    match = trimmed.match(/^The smart account deployment failed on Stellar testnet: (.+)$/);
    if (match) {
        return `A publicação da smart account falhou na testnet Stellar: ${match[1]}`;
    }
    if (trimmed === 'The smart account deployment failed on Stellar testnet.') {
        return 'A publicação da smart account falhou na testnet Stellar.';
    }
    if (
        trimmed ===
        'The smart account deployment failed on Stellar testnet without an error detail. Nothing was funded.'
    ) {
        return 'A publicação da smart account falhou na testnet Stellar sem detalhe de erro. Nada foi financiado.';
    }
    match = trimmed.match(/^The smart account contract rejected the action \((.+)\)\.$/);
    if (match) {
        return `O contrato da smart account rejeitou a ação (${match[1]}).`;
    }
    match = trimmed.match(/^The passkey request failed: (.+)$/);
    if (match) {
        return `A solicitação de passkey falhou: ${match[1]}`;
    }
    match = trimmed.match(/^The smart account simulation failed: (.+)$/);
    if (match) {
        return `A simulação da smart account falhou: ${match[1]}`;
    }
    match = trimmed.match(/^The transaction was not submitted: (.+)$/);
    if (match) {
        return `A transação não foi enviada: ${match[1]}`;
    }
    match = trimmed.match(/^The action failed \((.+)\)\.$/);
    if (match) {
        return `A ação falhou (${match[1]}).`;
    }
    match = trimmed.match(/^Too many requests\. Please wait (\d+) seconds and try again\.$/);
    if (match) {
        return `Muitas requisições. Aguarde ${match[1]} segundos e tente novamente.`;
    }
    match = trimmed.match(/^The approval payload is too large\. Keep it under (\d+) bytes\.$/);
    if (match) {
        return `O payload de aprovação é grande demais. Mantenha-o abaixo de ${match[1]} bytes.`;
    }
    match = trimmed.match(
        /^The OpenZeppelin relayer rejected the approval \(HTTP (\d+)\)\. Nothing was submitted\.$/,
    );
    if (match) {
        return `A relayer OpenZeppelin rejeitou a aprovação (HTTP ${match[1]}). Nada foi enviado.`;
    }
    return trimmed;
}

export function translateRelayerError(code: string | null | undefined, fallback?: string): string {
    const translated = translatePasskeyMessage(fallback);
    if (translated && translated !== fallback?.trim()) return translated;
    if (code && RELAYER_ERRORS_PT[code]) return RELAYER_ERRORS_PT[code];
    if (fallback) return translated;
    return 'Não foi possível enviar a aprovação. Nada foi enviado — tente novamente.';
}
