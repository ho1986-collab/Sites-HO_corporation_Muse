# Revisão do contrato de autores — checklist (ponto 7, dev)

Contrato atual: rascunho v1.0 em
`workspace/goals/automatiza-o-das-vendas-divindade/files/contrato-autores-divindade-v1-rascunho.md`
— **não publicar**. O sistema v16 dev bloqueia a ativação enquanto houver
placeholders/campos por definir ou faltar a base 80/20 sem IVA.

## Verificação automática do rascunho v1.0 (2026-12-27)
- Placeholders por preencher: `[Nome da entidade]`, `[NIF]`, `[Morada]`,
  `[Email oficial]` (plataforma) e campos do autor — **crítico, bloqueia**.
- Repartição 80% autor / 20% DIVINDADE sobre preço sem IVA: presente ✅
  (decisão Hugo 2026-12-27; IVA 6% livros de colorir).

## Decisões de Hugo antes da revisão jurídica
1. Denominação legal, NIF, morada e email oficial da entidade DIVINDADE.
2. Prazos de pagamento das comissões: periodicidade, valor mínimo, método
   (transferência/PayPal) e documento exigido ao autor (recibo/fatura).
3. Taxa de IVA das obras que não são livros de colorir e vendas UE (OSS).
4. Quem emite a fatura ao comprador e como o autor documenta os 80%.
5. Política de reembolsos e prazo de ajuste das comissões (cláusula 7.2).
6. Método de aceitação: caixa de confirmação eletrónica com registo
   data/hora/versão/hash (implementado em dev) é suficiente, ou assinatura
   qualificada para autores/obras acima de certo valor?
7. Prazo de conservação de dados e contacto RGPD (alinhar privacidade).

## Para a revisão jurídica/fiscal confirmar
- Licença não exclusiva e âmbito territorial/temporal (cláusula 4).
- Cláusula 6.3 (split automático PayPal): retirar ou condicionar — não
  está implementado; comissões são registadas e pagas pela plataforma.
- Suspensão/cessação e efeitos sobre obras publicadas e compras anteriores.
- Lei aplicável/foro para autores fora de Portugal.
- Texto corresponder ao que a plataforma faz (área de autor, Dropbox).

## Fluxo quando estiver revisto (dev v16, por publicar)
1. `POST /admin/contratos` {versao, texto, url_texto} → hash + avisos.
2. `POST /admin/contratos/:versao/ativar`
   {revisao_juridica_confirmada:true, revisao_referencia:"..."} →
   substitui versão anterior e notifica autores aprovados (outbox).
3. Autor aceita em `/autores/contrato/aceitar`; comprovativo em
   `/autores/contrato/comprovativo?versao=...`.
4. Sem aceite da versão ativa: não submete nem publica.
5. `GET /admin/contratos/:versao/pendentes` mostra quem falta aceitar.
