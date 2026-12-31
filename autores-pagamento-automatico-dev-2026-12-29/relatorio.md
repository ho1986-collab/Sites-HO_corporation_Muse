# Pagamento automático de autores — dev v19 (não publicado)

Decisão Hugo (2026-12-29): mudar para **pagamento automático**, com o
**período definido pelo autor** — diário, quinzenal, mensal, trimestral
ou anual. À pergunta anterior: o autor **não liga a conta PayPal nem dá
senha**; indica no registo o **email da conta PayPal** que recebe
(PayPal Payouts, `recipient_type=EMAIL`) e confirma que é seu.

## Como fica o fluxo

1. **Registo inicial** (formulário dev + API): além do tipo de autor/IVA
   da v18, são obrigatórios **período de pagamento** e **email PayPal**
   com confirmação. Aprovação automática mantém-se; o email do token
   indica período, email PayPal e próximo pagamento previsto.
2. **Período rolante** a partir do registo/alteração/última data devida:
   diário +1 dia, quinzenal +15 dias, mensal +1 mês, trimestral +3
   meses, anual +1 ano (mesmo dia do mês, limitado ao último dia).
   Ex.: registo mensal a 29 dez → primeiro pagamento previsto 29 jan.
3. **Painel do autor**: secção **Pagamento automático** com período,
   email PayPal mascarado, próximo pagamento, mínimo/hold quando
   configurados; pode mudar período/email ou **pausar/retomar**
   (`POST /autores/pagamento-automatico`). Mudar só o email mantém a
   data; mudar período/retomar reagenda a partir da alteração. A
   alteração gera histórico e aviso por email ao autor. Re-registo sem
   autenticação **nunca** muda email PayPal/período de uma conta
   existente (só preenche se estiver em falta) — anti-desvio.
4. **Motor** (cron horário do Worker + botão admin
   `POST /admin/comissoes/pagamentos-automaticos/processar`):
   - Na data devida, soma as comissões `pendente` elegíveis até ao fim
     do período (vendas depois do corte ficam para o período seguinte),
     por moeda, com as parcelas da v18: particular recebe 80% sem IVA;
     ENI/empresa recebe 80% sem IVA + IVA da venda.
   - Reserva o lote na D1 antes de chamar o PayPal e envia via
     **PayPal Payouts** (`POST /v1/payments/payouts`) para o email
     indicado, com `sender_batch_id`/`PayPal-Request-Id` estáveis por
     lote e chave de idempotência por autor+período+moeda: **retry
     nunca duplica** o pagamento.
   - Comissão só fica `paga` com item **SUCCESS** confirmado no PayPal
     (consulta imediata + reconciliação horária); autor é avisado.
   - **FAILED/DENIED/RETURNED/REFUNDED**: lote anulado, comissões
     libertadas para o período seguinte, alerta + aviso ao autor.
   - **UNCLAIMED/BLOCKED/ONHOLD/PENDING**: não duplica nem liberta;
     alerta e, em UNCLAIMED, aviso para confirmar a conta PayPal.
   - Erro de envio: retry com backoff (1h/4h/12h/24h, máx. 5 por
     omissão) no mesmo lote; esgotado, alerta para intervenção admin.
   - Sem comissões elegíveis ou **abaixo do mínimo** configurado
     (`COMISSOES_PAGAMENTO_MINIMO`): acumula para o período seguinte.
   - Comissão sem snapshot tipo/IVA: **bloqueia** sem avançar o período
     (não paga errado), com alerta.
   - Hold opcional de elegibilidade: `COMISSOES_PAGAMENTO_HOLD_DIAS`
     (por omissão 0; decidir face a reembolsos/chargebacks).
5. **Dashboard admin**: tabela de pagamentos (origem, período, estado
   PayPal, total; email só mascarado) e detalhe do autor com a
   configuração de pagamento. Checklist de publicação passa a exigir
   pagamento automático configurado.

## Segurança do dinheiro (desligado por omissão)

O motor só corre com **as duas flags** no Cloudflare:
`PAGAMENTOS_AUTOMATICOS_AUTORES='true'` **e**
`PAYPAL_PAYOUTS_ATIVO='true'`, com `PAYPAL_ENV` live/sandbox e
credenciais (`PAYPAL_PAYOUTS_CLIENT_ID/SECRET` próprios ou, em falta,
`PAYPAL_CLIENT_ID/SECRET` da app existente). Sem isso, o cron não
chama o PayPal nem cria lotes. Migrações D1 aditivas (colunas em
`autores` e `comissoes_pagamentos`); pagamento manual admin da v18
mantém-se.

## Testes

73 OK, 0 falhas (mock D1 + mock PayPal, sem dinheiro real):

- 29 novos v19: períodos/datas, validação, registo, anti-desvio,
  painel mudar/pausar, motor desligado, payout mensal ENI 10,30 €
  (2×5,15 com IVA) com payload/idempotência, abaixo do mínimo acumula,
  sem snapshot bloqueia, UNCLAIMED sem duplicar, FAILED liberta,
  erro HTTP com retry no mesmo lote.
- 34 regressão tipos/IVA v18 adaptada + 10 regressão aprovação
  automática v17 adaptada.

Ver `testes/evidencia-testes.txt`.

## Não publicado / depende de Hugo

- Publicar **Worker v19 + formulário novo em conjunto** (produção
  continua v12; formulário novo sem Worker novo perdia período/PayPal,
  Worker novo sem formulário recusava registos sem eles).
- **Ativar PayPal Payouts** na conta/app PayPal da DIVINDADE (pode
  exigir aprovação do PayPal) e garantir **saldo** suficiente; testar
  primeiro em **sandbox** e depois um payout real controlado de valor
  pequeno. Só então ligar as duas flags.
- **Taxas Payouts**: o PayPal cobra taxa ao remetente por payout
  (confirmar a tabela de merchant fees de Portugal da conta). No
  desenho atual o autor recebe o total integral e a taxa sai do saldo
  da DIVINDADE — confirmar se é assim ou se a taxa é descontada, e
  definir **mínimo** de pagamento (diário com valores pequenos pode
  não compensar) e **hold** face a reembolsos.
- Contrato de autores: cláusulas de periodicidade à escolha, email
  PayPal, taxas, mínimo, hold, pagamentos não reclamados/devolvidos e
  faturas/recibos por tipo (revisão jurídica/fiscal pendente).
- Fornecedor de email para token/avisos, como nas v17/v18.

Produção atual: https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
