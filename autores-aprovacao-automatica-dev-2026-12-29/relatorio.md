# Aprovação automática de autores — dev v17 (não publicado)

Decisão Hugo (2026-12-29): nos novos registos, a aprovação é automática.

## Implementado (Worker dev v17, base v16)
- `POST /autores/candidatura` válido cria autor já `aprovado` (com `decidido_at`) e candidatura `aprovada`; autor antigo `pendente` é aprovado no novo registo.
- Histórico registado (`autores_historico`, ator `sistema`, nota “Aprovacao automatica no registo”).
- Token de painel gerado na aprovação: na D1 só o hash SHA-256, validade 90 dias; valor claro apenas na notificação para o email do autor, nunca na resposta HTTP.
- Duplicado (mesmo email+título) e 2.ª obra de autor já aprovado: sem novo token.
- Segurança: conta `suspenso`/`rejeitado` não é reativada automaticamente (resposta genérica `em_analise`, sem candidatura/token).
- Interruptor: `AUTORES_APROVACAO_AUTOMATICA='false'` volta ao fluxo manual `pendente_aprovacao_manual`.
- Painel do autor passa a mostrar **Valor a receber** (comissões pendentes) e **Pago**, lidos de `/autores/extrato`; cálculo 80/20 sem IVA já era automático no webhook.

## Testes
10 OK, 0 falhas (ver `testes/evidencia-testes.txt`).

## Tutorial
`tutorial-autor-divindade.md`: registo com aprovação automática → email com token → painel → ligar Dropbox → rascunho PDF/capa/preço → aceitar contrato → submeter → publicado na loja → ver valor a receber, com exemplo 6,35 € → 4,79 € para o autor.

## Não publicado / depende de Hugo
- Publicar v17 (produção continua v12, aprovação manual).
- Ligar fornecedor de email transacional para a notificação com token sair de facto (outbox já regista; sem fornecedor não marca enviado).
- Contrato ativo (revisão jurídica) para submissão/publicação de livros; colocação na loja/PayPal continua passo operacional.
- Prazos/método de pagamento das comissões por definir no contrato.

Produção atual: https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
