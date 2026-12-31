# Ponto 7 — Contratos de autores DEV (2026-12-27)

**Estado: desenvolvimento local. Nada publicado. Produção não alterada.**
Worker dev: `worker-ho-grupo-v16-dev.js` (base v15 pontos 5+6).
Evidência: `testes/evidencia-testes.txt` — **209 OK, 0 falhas**
(32 ponto 7 + 37 pontos 5+6 + 30 P1 + 32 P0 + 15 autores + 24 dashboard
+ 39 regressão).

## Lacunas encontradas no v15 e corrigidas
- **Submissão aceitava qualquer `contrato_versao`** sem verificar contrato
  ativo nem aceite registado. Agora: sem contrato ativo 409, versão
  desatualizada 409 (indica a ativa), sem aceite registado 422; a data
  gravada é a do aceite original.
- **Publicar/checklist** só viam `contrato_aceite_at` preenchido. Agora
  exigem aceite da **versão ativa** (`contrato_versao_atual` +
  `contrato_aceite` no checklist; publicar sem isso 422).
- **Aceite duplicado devolvia data nova** (idempotente no registo, errado
  na resposta). Agora devolve o aceite original com `ja_aceite:true`.
- **Ativar/retirar sem transições**: dava para reativar retirado, retirar
  rascunho e reescrever versão ativa (upsert silencioso). Agora 409.

## Implementado (v16 dev)
- **Análise do texto ao criar rascunho**: placeholders, campos por definir,
  falta de 80%/20% ou base sem IVA = críticos e **bloqueiam a ativação**
  (422); prazos/reembolsos/RGPD em falta = avisos. Só hash+tamanho+avisos
  na BD; `url_texto` https para o texto integral.
- **Ativação**: só de rascunho, exige revisão jurídica confirmada **e**
  referência da revisão (quem/quando/documento); substitui a versão ativa
  anterior e **notifica autores aprovados** via outbox
  (`contrato_nova_versao`); retirar só de ativo, com motivo e notificação.
- **Histórico do contrato** (`contratos_historico`: rascunho, ativado,
  substituído, retirado, aceite) incluído no backup (19 tabelas; backups
  antigos continuam verificáveis).
- **Autor**: `GET /autores/contrato` com `pendente_aceite` e url do texto;
  aceite regista método `checkbox` + IP em HMAC e gera confirmação na
  outbox; **comprovativo** em `/autores/contrato/comprovativo?versao=`
  (autor, versão, hash, data, método, 80/20 sem IVA) — cláusula 15.3.
- **Admin**: lista de contratos com avisos e nº de aceites;
  `/admin/contratos/:versao/aceites|pendentes|historico`; fila editorial
  passa a mostrar versão ativa e nº de autores pendentes de aceite.

## Contrato v1.0 (rascunho) — estado real
Verificado: 80/20 sem IVA presente, mas **9 placeholders** por preencher
(entidade/NIF/morada/email e campos do autor) — o sistema bloquearia a
ativação, como deve ser. Checklist de decisões/revisão em
`revisao-contrato-autores-checklist.md`. **Nada foi ativado.**

## Não feito / depende de Hugo
- Aprovar publicar v13→v16 e flags; produção intacta.
- Preencher entidade/NIF/morada/email, prazos/método de pagamento 80/20,
  IVA restantes obras/UE, faturação e reembolsos — depois revisão
  jurídica/fiscal e só então ativar a v1.0 (com referência da revisão).
- Publicar o texto integral do contrato (url_texto) no site.
- Fornecedor de email para as notificações saírem da outbox.

## Resultado (produção atual, inalterada)
https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
