# P0 DEV — Grupo HO Corporation (2026-12-27)

**Estado: desenvolvimento local. Nada publicado. Produção não alterada nesta tarefa.**
Worker dev: `worker-ho-grupo-v13-dev.js` (base v12 de produção + P0).
Evidência completa: `testes/evidencia-testes.txt` — **110 OK, 0 falhas**
(32 P0 + 15 autores + 39 regressão + 24 dashboard/vendas).

## P0 executado em dev

### 1. Dashboard protegido + autenticação por papéis
- Nova página-shell `/admin/gestao` sem dados nem token no HTML; dados só via API autenticada (CSP nonce, noindex, no-store). Substitui em dev o `/gestao/` localStorage quando Hugo aprovar publicar.
- `ADMIN_TOKEN` continua admin principal (bootstrap). Novos tokens por papel criados por `POST /admin/tokens` (comercial/editorial/leitura, empresas permitidas, expiração 1–365 dias), guardados **só como hash SHA-256**, revogáveis (`POST /admin/tokens/:id/revogar`), token em claro mostrado uma única vez.
- Autorização por rota e por empresa: comercial de Consultoria não vê Energia, vendas, backup nem tokens (403 testado). Papel leitura não escreve.
- `admin_audit`: ator, papel, ação, alvo, IP apenas como HMAC, data.

### 2. Base de dados central + 3. CRM do grupo
- Novas tabelas D1 (migração idempotente em `ensureSchema`): `leads`, `leads_historico`, `admin_tokens`, `admin_audit`, `notificacoes` + coluna `entregas.next_attempt_at`.
- `POST /leads` público atrás de flag `LEADS_ATIVOS=true`: validação, honeypot, consentimento obrigatório, rate-limit 5/hora IP e 3/dia email (chaves HMAC, sem PII em claro), referência `HO-AAAAMMDD-XXXXXXXX`, origem, empresa (consultoria/energia/corporation/divindade), serviço, dimensão, mensagem.
- Estados: novo → contactado → em_analise → proposta_enviada → ganho/perdido (reabrir só para em_analise), responsável, próximo seguimento, nota; cada mudança grava histórico + auditoria.
- `GET /admin/leads` com filtros empresa/estado/pesquisa, âmbito por empresa, CSV anti formula-injection.
- Notificações outbox: confirmação ao cliente + aviso interno (`LEADS_NOTIFY_EMAIL`) ficam `pendente` até haver fornecedor; envio via Resend (`RESEND_API_KEY`+`EMAIL_FROM`) ou webhook (`NOTIFICACOES_WEBHOOK_URL`), retry com backoff, máximo 8 tentativas. **Nunca marca enviado sem envio real.**

### 4. Confirmação PayPal + 5. Entrega automática DIVINDADE
- Mantido da v12: assinatura PayPal obrigatória, idempotência por evento/transação, catálogo 34 variantes, comissão 80/20 sem IVA.
- Novo motor `processarEntregasAutomaticas`: atrás de `ENTREGAS_AUTOMATICAS=true`; obtém link Dropbox (reutiliza `delivery_link`, ou cria/lista shared link via API com `DROPBOX_ACCESS_TOKEN`), envia por Resend ou `DELIVERY_WEBHOOK_URL`, marca `enviado` em entregas+vendas só após sucesso, retry com backoff e `last_error`. Sem link/fornecedor fica pendente com motivo — não finge entrega.
- Disparo: após webhook de venda (`waitUntil`), no cron horário e manual `POST /admin/entregas/processar`.
- Teste ponta-a-ponta com mocks: webhook assinado → venda → link Dropbox → email → estado enviado; duplicado ignorado (1 só venda).

### Backup (apoio P0/P1)
- `GET /admin/backup` (só admin): export JSON das 12 tabelas operacionais, contagens e checksum SHA-256; **sem hashes de tokens**.
- `POST /admin/backup/verificar`: valida formato/checksum/contagens em dry-run, sem escrever. Restauro destrutivo **não** é automático.
- Backup automático agendado (03:00 UTC) só com `BACKUP_AUTOMATICO=true` + `BACKUP_WEBHOOK_URL` (+token opcional), com auditoria.

## Inconsistências — correções preparadas (dev, não publicadas)
1. Homepage: «Consultoria geral, energia e inovação» → «Consultoria estratégica, gestão e inovação» (separa Consultoria de Energia).
2. DIVINDADE: uniformizar para «entrega digital por email após confirmação do pagamento» até a entrega automática estar provada em produção; só depois «entrega automática por email».
3. Segurança: «áreas reservadas protegidas por acesso autorizado» só passa a ser verdade após publicar v13 e substituir `/gestao/`; até lá manter texto condicional.
4. Formulários dos sites: ligar a `POST /leads` (guia em `integracao-formularios-dev.md`), mantendo WhatsApp como canal alternativo, não único registo.

## O que continua a faltar (honesto)
- **Publicação**: v13, flag `LEADS_ATIVOS`, substituição de `/gestao/` e ligação dos formulários exigem aprovação expressa de Hugo.
- **Fornecedores/segredos a decidir por Hugo** (valores nunca no chat): email transacional (Resend ou webhook/Muse Mail), `DROPBOX_ACCESS_TOKEN` com âmbito mínimo ou links partilhados das 34 variantes, destino de backup automático. Sem isto, notificações/entregas ficam em fila — por desenho.
- **Prova real**: compra PayPal Live controlada (outra conta) continua por fazer; testes usam mocks de assinatura/Dropbox/email.
- Restauro de backup testado em ambiente isolado, revisão jurídica privacidade/termos/contrato autores, simulador HO Energia com cálculo (P1), estudos de caso/testemunhos reais.
- Verificação live do Worker de produção por fetch devolveu 403 nesta sessão; não foi repetida. A afirmação «produção não alterada» baseia-se em nenhuma ação de publicação/deploy ter sido executada nesta tarefa.

## Ordem sugerida após aprovação
1. Publicar v13 com flags desligadas → smoke test health/admin.
2. Ligar `LEADS_ATIVOS`, ligar 1 formulário (Consultoria), testar lead real.
3. Configurar email + Dropbox, `ENTREGAS_AUTOMATICAS=true`, compra controlada.
4. Substituir `/gestao/` pela área protegida; só então divulgar.
