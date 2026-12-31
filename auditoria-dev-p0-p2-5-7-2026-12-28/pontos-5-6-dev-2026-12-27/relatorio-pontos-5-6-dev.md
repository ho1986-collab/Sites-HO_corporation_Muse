# Pontos 5 + 6 DEV — Grupo HO Corporation (2026-12-27)

**Estado: desenvolvimento local. Nada publicado. Produção não alterada.**
Worker dev: `worker-ho-grupo-v15-dev.js` (base P1 v14).
Evidência: `testes/evidencia-testes.txt` — **177 OK, 0 falhas**
(37 pontos 5+6 + 32 P0 + 30 P1 + 15 autores + 24 dashboard + 39 regressão).

## Ponto 5 — Entrega DIVINDADE
- Estado final **`falhado`** após `ENTREGAS_MAX_TENTATIVAS` (defeito 8):
  para de tentar, marca venda e cria alerta `entrega_falhada` (antes tentava
  para sempre com backoff).
- **`POST /admin/entregas/:tx/reenviar`** — novo ciclo (tentativas a zero,
  contador de reenvios, nova chave de idempotência); recusa sem email (422)
  ou sem ficheiro (422).
- **`POST /admin/entregas/:tx/cancelar`** {motivo} — p.ex. reembolso; enviado
  não cancela (409).
- **`POST /admin/entregas/:tx/reparar`** {dropbox_path, titulo?} — entrega
  `sem_ficheiro_mapeado` volta a `pendente` com caminho validado (sem
  traversal/extensão errada).
- **`GET /admin/entregas?estado=`** minimizada: email mascarado, sem link de
  entrega nem caminho Dropbox. **`GET /admin/entregas/:tx/historico`** com
  tabela `entregas_historico` (enviado/falha/falhado/reenvio/cancelado/reparado).
- **Idempotência de email**: `idempotency-key` Resend (e no webhook de
  entrega) estável nas retentativas do mesmo ciclo, nova a cada reenvio —
  evita email duplicado se a resposta do fornecedor se perder.
- **Email no idioma do livro** (PT/EN/DE/ES/FR/IT pelo título da variante;
  PT por defeito).
- Backup passa a incluir `entregas_historico` + `autores_historico`
  (18 tabelas; backups antigos continuam verificáveis).

Continua atrás de `ENTREGAS_AUTOMATICAS=true` e **não provado em produção**:
falta fornecedor de email configurado, token/links Dropbox e compra PayPal
Live controlada de outra conta.

## Ponto 6 — Gestão de autores
- **Transições validadas**: pendente→aprovado/rejeitado,
  aprovado→suspenso, suspenso→aprovado/rejeitado, rejeitado→pendente
  (`reabrir`); inválidas devolvem 409 (antes qualquer salto era aceite).
- **Histórico de decisões** (`autores_historico`: anterior/novo/nota/ator),
  incluído no detalhe do autor; nota guardada em `notas_admin`.
- **Suspender/rejeitar tem efeitos**: revoga tokens do autor e inativa os
  livros ativos (comissão/entrega deixam de mapear); resposta indica quantos.
- **Notificação ao autor** da decisão via outbox `notificacoes`
  (tipo `autor_decisao`; `notificar:false` desliga) — só envia quando houver
  fornecedor configurado, nunca marca enviado sem ele.
- **`GET /admin/autores/fila`** — contagens e mais antigo por estado
  (autores, submissões, comissões, entregas) para a fila editorial.
- **`GET /admin/submissoes/:id/checklist`** — autor aprovado, PDF, capa,
  preço, SKU, língua, contrato ativo + aceite, estado publicável;
  `pronto_publicar` e passos manuais restantes (página loja, link PayPal,
  capa loja).

## Não feito / depende de Hugo
- Publicar v13→v14→v15 e flags — aprovação expressa; produção intacta.
- Fornecedor de email transacional + remetente; modelo/token Dropbox;
  compra PayPal Live controlada (prova entrega real ponta-a-ponta).
- Revisão jurídica do contrato de autores; prazos/método de pagamento 80/20.
- Página na loja + link PayPal por livro de autor continuam manuais.

## Resultado (produção atual, inalterada)
https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
