# P1 DEV — Grupo HO Corporation (2026-12-27)

**Estado: desenvolvimento local. Nada publicado. Produção não alterada.**
Worker dev: `worker-ho-grupo-v14-dev.js` (base P0 v13).
Evidência: `testes/evidencia-testes.txt` — **140 OK, 0 falhas**
(30 P1 + 32 P0 + 15 autores + 24 dashboard + 39 regressão),
mais simulador 9/9 e validador de catálogo exit 0.

## P1 executado em dev (itens 6–12 da auditoria)

### 6. Gestão de autores
- `GET /admin/autores/:id/detalhe`: autor, candidaturas, livros, submissões,
  resumo de comissões, aceites de contrato, pagamentos e estado Dropbox
  (sem tokens). `GET /admin/autores/:id/extrato` JSON/CSV.
- Autor: `GET /autores/extrato` (só os seus dados).

### 7. Contratos de autores
- Tabelas `contratos_autores` + `autor_contrato_aceites`. Admin regista
  versão em **rascunho** guardando só hash SHA-256 + tamanho (texto integral
  fora da BD). Ativar exige `revisao_juridica_confirmada: true` (senão 422) —
  o rascunho v1.0 continua por rever juridicamente, não foi ativado nada real.
- Autor consulta contrato ativo e aceita (`POST /autores/contrato/aceitar`),
  aceite registado com hash da versão e IP em HMAC, idempotente.

### 8. Comissões 80/20 — cálculo e pagamento
- Cálculo já existia (80% autor / 20% DIVINDADE sobre preço sem IVA).
- Novo: lotes de pagamento `POST /admin/comissoes/pagamentos` (todas as
  pendentes ou IDs escolhidos, moeda única, mínimo opcional
  `COMISSOES_PAGAMENTO_MINIMO`), `.../pago` só com referência externa da
  transferência (marca comissões `paga`), `.../anular` liberta comissões.
  **Nenhuma transferência é feita pelo sistema** — registo e prova apenas.
  Prazos/método de pagamento continuam decisão de Hugo.

### 9. Partilhas Dropbox
- Tabela `dropbox_partilhas` sincronizada do catálogo do Worker
  (`/admin/dropbox-partilhas/sincronizar`, listagem sem links/caminhos,
  criar em lote atrás de `DROPBOX_ACCESS_TOKEN`, mock testado).
- Validação real das fontes: links conhecidos **5/34**, públicos utilizáveis
  **3**, `no_one` 2, sem link 29 → **31/34 sem link público utilizável**.
  Plano A/B/C em `validacoes/plano-dropbox-partilhas.md` (recomendado B/C:
  link por comprador do P0 ou híbrido). Nenhum link real criado.

### 10. Validação de checkouts PayPal
- Offline: **34/34** variantes, SKU e IDs PayPal únicos e formato OK,
  preços coerentes entre fontes 34/34, entrega mapeada 34/34, 0 erros,
  9 avisos (ambiguidade 1ª História PT, duplicado Aquáticos 1ª PT,
  arredondamento Coleção −0,01 €, nomes de ficheiro com anomalias).
- Título/total dentro de cada checkout **não verificado** (exige abrir os
  checkouts): checklist Fase A/B em `validacoes/checklist-checkouts-paypal.md`.
  Compra live continua não provada.

### 11. Simulador HO Energia com cálculo real
- `simulador/simulador.js`: função pura, atual vs proposta com valores
  introduzidos (kWh, dias, kVA, €/kWh, termo potência, custos fixos,
  IVA parametrizável), total/mensal/anual, diferença €/%, poupança só se
  positiva. Página dev responsiva + WhatsApp com resumo (nada automático).
- **Sem tarifas de comercializadoras inventadas**: faltam tarifas reais
  validadas por Hugo/Master Vantagem antes de ligar à página pública.

### 12. Backups e recuperação
- Backup passa a incluir as 4 tabelas P1 (16 tabelas); backups antigos
  pré-P1 continuam verificáveis.
- `POST /admin/backup/restauro-simulado` (só admin): verifica checksum e
  devolve plano por tabela **sem escrever**. Restauro real continua a exigir
  BD isolada + aprovação; destino de backup automático por configurar.

## Não feito / depende de Hugo
- Publicar v14 (e antes v13/P0), flags, substituir `/gestao/`, ligar
  formulários/simulador — aprovação expressa.
- Revisão jurídica/fiscal do contrato autores e prazos de pagamento.
- Confirmar PDF final 1ª História PT; escolher modelo de partilha Dropbox;
  token Dropbox âmbito mínimo se modelo A/C.
- Checklist PayPal Fase A/B e compra controlada outra conta.
- Tarifas reais HO Energia; fornecedor email; destino backup.

## Resultado (produção atual, inalterada)
https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
