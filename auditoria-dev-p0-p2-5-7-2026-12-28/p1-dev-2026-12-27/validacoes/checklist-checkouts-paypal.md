# Checklist — validação controlada dos checkouts PayPal DIVINDADE (P1 dev)

> Não abrir nenhum checkout sem autorização do Hugo para esta validação.
> Compra live ainda não provada; entrega continua assistida até esta
> checklist passar com uma compra real controlada.
> Nenhum link PayPal completo consta deste documento (SKU + preço esperado).

## Regras da validação

- Quem compra é **outra conta/pessoa** (o Hugo não compra a si próprio),
  com consentimento e reembolso combinado antes de pagar.
- **Fase A — inspeção sem pagar** (34 checkouts, quando autorizado abrir):
  confirmar título, total, moeda e IVA de cada um e abandonar sem concluir.
  Se algum total divergir do esperado: não pagar, registar e parar esse item.
- **Fase B — compra controlada** (1 variante individual barata; depois,
  se passar, 1 pack): pagar de verdade e seguir a venda até à entrega
  e ao reembolso.
- Registar evidência sem dados pessoais nem de cartão; IDs de transação só
  mascarados (últimos 4). Capturas de ecrã sem dados de pagamento.
- Preço esperado = total da fonte de verdade. Alguns checkouts podem mostrar
  base + imposto: o que tem de bater é a **soma final**. Exemplo conhecido:
  Pack Português PT — base 29,95 € + imposto no checkout = 31,75 € total.
  IVA de referência indicado pelo Hugo: 6% nos livros de colorir; confirmar
  o que cada checkout discrimina em vez de assumir.

## O que verificar em cada checkout (Fase A)

- [ ] Título do produto corresponde ao SKU (produto + língua/edição certos).
- [ ] Total final = preço esperado da tabela, ao cêntimo.
- [ ] Moeda EUR, quantidade 1, sem portes nem extras inesperados.
- [ ] IVA/imposto: discriminado ou incluído de forma coerente com o total;
      registar base + imposto quando o checkout os mostrar separados.
- [ ] Email do comprador pedido e editável antes de pagar.
- [ ] Abandonar sem pagar não gera venda nem email de entrega.

## Compra controlada ponta a ponta (Fase B)

- [ ] Pagamento concluído e página de sucesso coerente (produto/total).
- [ ] Email de confirmação PayPal recebido pelo comprador (remetente, total,
      moeda, produto).
- [ ] Webhook recebido uma vez, assinatura válida, venda registada uma só
      vez (sem duplicado) com SKU/preço/email corretos.
- [ ] Email de entrega recebido; ficheiro é o da variante comprada
      (nome/língua; pack: conteúdo completo) e abre/descarrega bem.
- [ ] Duplicado: reenvio/replay do mesmo evento não duplica venda nem entrega.
- [ ] Reembolso total processado; estado da venda atualizado; decidir e
      registar o que acontece ao acesso de entrega após reembolso.
- [ ] Comprador confirma receção; tempos registados (pagamento → webhook →
      entrega) sem dados pessoais no registo.
- [ ] Critério de passagem: só depois disto a entrega automática se diz
      provada; até lá, assistida.

## Tabela das 34 variantes (preencher na validação)

| # | SKU | Produto | Língua | Preço esperado | Título OK (S/N) | Total/moeda/IVA OK (S/N) | Resultado/data/notas |
|---:|---|---|---|---:|---|---|---|
| 1 | HISTORIAS-DE-JUBATUS-1-PT | Histórias de Jubatus — 1ª | PT | 4,49 € |  |  |  |
| 2 | HISTORIAS-DE-JUBATUS-1-DE | Histórias de Jubatus — 1ª | DE | 4,49 € |  |  |  |
| 3 | HISTORIAS-DE-JUBATUS-2-PT | Histórias de Jubatus — 2ª | PT | 4,49 € |  |  |  |
| 4 | HISTORIAS-DE-JUBATUS-3-PT | Histórias de Jubatus — 3ª | PT | 4,49 € |  |  |  |
| 5 | HISTORIAS-DE-JUBATUS-4-PT | Histórias de Jubatus — 4ª | PT | 10,60 € |  |  |  |
| 6 | ANIMAIS-SELVAGENS-PT | Animais Selvagens | PT | 6,35 € |  |  |  |
| 7 | ANIMAIS-SELVAGENS-DE | Animais Selvagens | DE | 6,35 € |  |  |  |
| 8 | ANIMAIS-SELVAGENS-ES | Animais Selvagens | ES | 6,35 € |  |  |  |
| 9 | ANIMAIS-SELVAGENS-FR | Animais Selvagens | FR | 6,35 € |  |  |  |
| 10 | ANIMAIS-SELVAGENS-IT | Animais Selvagens | IT | 6,35 € |  |  |  |
| 11 | ANIMAIS-SELVAGENS-EN | Animais Selvagens | EN | 6,35 € |  |  |  |
| 12 | ANIMAIS-AQUATICOS-1-EDICAO-PT | Animais Aquáticos — 1ª edição | PT | 6,35 € |  |  |  |
| 13 | ANIMAIS-AQUATICOS-1-EDICAO-EN | Animais Aquáticos — 1ª edição | EN | 6,35 € |  |  |  |
| 14 | ANIMAIS-AQUATICOS-2-EDICAO-PT | Animais Aquáticos — 2ª edição | PT | 6,35 € |  |  |  |
| 15 | A-MINHA-QUINTA-PT | A Minha Quinta | PT | 6,35 € |  |  |  |
| 16 | A-MINHA-QUINTA-DE | A Minha Quinta | DE | 6,35 € |  |  |  |
| 17 | A-MINHA-QUINTA-ES | A Minha Quinta | ES | 6,35 € |  |  |  |
| 18 | A-MINHA-QUINTA-FR | A Minha Quinta | FR | 6,35 € |  |  |  |
| 19 | A-MINHA-QUINTA-IT | A Minha Quinta | IT | 6,35 € |  |  |  |
| 20 | A-MINHA-QUINTA-EN | A Minha Quinta | EN | 6,35 € |  |  |  |
| 21 | HALLOWEEN-PT | Halloween | PT | 6,35 € |  |  |  |
| 22 | HALLOWEEN-DE | Halloween | DE | 6,35 € |  |  |  |
| 23 | HALLOWEEN-ES | Halloween | ES | 6,35 € |  |  |  |
| 24 | HALLOWEEN-FR | Halloween | FR | 6,35 € |  |  |  |
| 25 | HALLOWEEN-IT | Halloween | IT | 6,35 € |  |  |  |
| 26 | HALLOWEEN-EN | Halloween | EN | 6,35 € |  |  |  |
| 27 | OS-MEUS-CARROS-PT | Os Meus Carros | PT | 10,00 € |  |  |  |
| 28 | PACK-LIVROS-DE-COLORIR-PORTUGUES-PT | Pack Livros de Colorir — Português | PT | 31,75 € |  |  |  |
| 29 | PACK-LIVROS-DE-COLORIR-ALEMAO-DE | Pack Livros de Colorir — Alemão | DE | 19,05 € |  |  |  |
| 30 | PACK-LIVROS-DE-COLORIR-ESPANHOL-ES | Pack Livros de Colorir — Espanhol | ES | 19,05 € |  |  |  |
| 31 | PACK-LIVROS-DE-COLORIR-FRANCES-FR | Pack Livros de Colorir — Francês | FR | 19,05 € |  |  |  |
| 32 | PACK-LIVROS-DE-COLORIR-ITALIANO-IT | Pack Livros de Colorir — Italiano | IT | 19,05 € |  |  |  |
| 33 | PACK-LIVROS-DE-COLORIR-INGLES-EN | Pack Livros de Colorir — Inglês | EN | 25,40 € |  |  |  |
| 34 | PACK-TODOS-OS-LIVROS-DE-COLORIR-TODAS-AS-LINGUAS-COLECAO-2025-TODAS | Pack Todos os Livros de Colorir (todas as línguas) — Coleção 2025 | TODAS | 133,34 € |  |  |  |

## Resumo a preencher no fim

- Fase A: ___/34 títulos OK · ___/34 totais OK · divergências: ___
- Fase B: variante testada ___ · webhook ___ · entrega ___ · duplicado ___ · reembolso ___
- Decisão: entrega automática provada / continua assistida (riscar o que não se aplica)
