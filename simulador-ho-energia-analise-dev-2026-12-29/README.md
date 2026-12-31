# Simulador HO Energia — análise + comparação (dev, 2026-12-29)

Estado: **desenvolvimento local, não publicado**. Canva oficial e GitHub
Pages de produção intactos.

> ⚠️ **TABELAS SIMULADAS (2026-12-29, a pedido do Hugo):** as 9 empresas
> vêm pré-preenchidas com preços de exemplo em `tabelas-simuladas.js`
> para testar o cruzamento. Não são preços reais nem da Master Vantagem,
> não apresentar a clientes. Hugo altera depois pelos valores validados.

## O que resolve (pedido do Hugo, print do Canva)
O formulário Uni-Fatura do Canva só recolhe dados — o Canva não calcula
nem compara. Esta página faz as duas partes que faltavam:
1. **Análise** após inserires os dados do cliente: consumo total e
   kWh/dia, repartição ponta/cheia/vazio (ou fora de vazio/vazio, ou
   total no simples), custo atual repartido energia/potência/TAR/outros,
   €/kWh médio efetivo, mês equivalente e observações (perfil de vazio,
   peso da ponta, peso da potência contratada).
2. **Comparação** com as 9 comercializadoras do site Canva — Audax
   Energia, Galp, Plenitude, Yes Energy, Acciona, Axpo, MEO Energia,
   ZUG Power, Luzboa — em ranking do mais barato para o mais caro:
   período, mês equivalente, ano e diferença €/% vs. atual. Poupança
   só é mostrada quando é positiva.

## Campos (iguais ao teu formulário)
Particulares/Empresas · Simples/Bi-Horário/Tri-Horário · Potência kVA ·
Dias · IVA da fatura · Consumo Ponta/Cheia/Vazio · Preço Potência
(€/kVA/dia ou €/dia) · TAR (incluída nos preços, €/kWh, €/kVA/dia ou
€ no período — para nunca contar a TAR duas vezes) · Preço kWh
Ponta/Cheia/Vazio · desconto % · outros custos do período (IEC/CAV/taxas).

## Tarifas das empresas — ⚠️ simuladas por agora
Pré-preenchidas com tabelas simuladas (ponta/cheia/vazio + potência
€/kVA/dia, TAR incluída, desconto 0–5%), marcadas em todo o lado:
banner no topo, aviso na secção 3, “⚠️ TABELA SIMULADA” em cada empresa,
“⚠️ simulada” no ranking, nota do resultado e prefixo no resumo
WhatsApp. Ao alterares um valor, a empresa passa a “alterada, por
validar”. Botões **Repor tabelas simuladas** e **Limpar preços**.
Preços validados (Master Vantagem): **Guardar** fica no browser,
**Exportar/Importar JSON** reutiliza noutro aparelho (o JSON leva a
marca `simulada`). Empresa sem preços completos fica fora do ranking.

## Ficheiros / testes
- `index.html` — página (servir por HTTP local; importa o módulo).
- `simulador-analise.js` — cálculo puro, sem rede.
- `tabelas-simuladas.js` — ⚠️ preços de exemplo das 9 (alterar depois).
- `testes/simulador-analise.test.js` — **10 testes OK**.
  Exemplo dos testes: tri 100/150/50 kWh, 6,9 kVA, 30 dias, IVA 23%,
  atual 0,30/0,20/0,12 €/kWh + potência 0,30 €/kVA/dia + TAR
  0,05 €/kWh = **176,01 €** no período.

## Ligação ao Canva (quando aprovares publicar)
1. Publicar esta página no GitHub (simulador-ho-energia) com o logótipo
   original no caminho de assets do site.
2. No Canva, os botões **Particulares/Empresas** passam a ligar para o
   simulador; o formulário Uni-Fatura fica como pedido de contacto/
   envio de fatura. Texto sugerido junto ao formulário:
   “Queres a análise na hora? Abre o simulador, insere os dados da tua
   fatura e compara as comercializadoras.”
3. Resumo por WhatsApp (+351 911 168 607) é manual, nada é enviado
   automaticamente.

## Falta / decisões do Hugo
- Substituir as tabelas simuladas pelos preços reais validados das 9
  (particular/empresa, por ciclo, campanhas e validade) — até lá, o
  ranking é só teste interno dos vendedores, nunca proposta ao cliente.
- Confirmar como lês a TAR na fatura (unidade) e se os preços que
  recebes da Master Vantagem já a incluem.
- IVA/taxas por segmento a aplicar por omissão, se quiseres.
- Aprovação para publicar e ligar os botões do Canva.
