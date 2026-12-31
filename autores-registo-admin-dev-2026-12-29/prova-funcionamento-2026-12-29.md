# Prova de funcionamento DIVINDADE + Autores — 29 dez 2026

Executado hoje, não reutilizado: suite completa corrida de novo + verificações ao vivo só leitura.

## 1. Testes corridos agora (dev v20 + patch produção v12)
- testes-registo-admin-v20: **21 OK, 0 falhas**
- testes-pagamento-automatico-v19-v20: **29 OK, 0 falhas**
- testes-regressao-tipos-iva-v19-v20: **34 OK, 0 falhas**
- testes-regressao-aprovacao-v19-v20: **10 OK, 0 falhas**
- **Total: 94 OK, 0 falhas**

## 2. Percurso provado passo a passo (com mocks de D1/PayPal/email)
| Passo | Prova |
|---|---|
| Registo de Autor | válido → aprovado automaticamente; confirmação clara na resposta; duplicado/2.ª obra sem novo token; suspenso não reativado |
| Email/token | token só no email de confirmação, nunca na resposta pública; na BD só o hash |
| Tipos/IVA 6% | particular 6,35€ → autor 4,79€, DIVINDADE retém IVA 0,36€; ENI/empresa → autor 5,15€ e entrega o IVA; soma fecha 6,35€; NIF PT validado |
| Painel do autor | tipo fiscal, valor a receber/a transferir, período de pagamento (diário/quinzenal/mensal/trimestral/anual), mudar email mantém data, mudar período reagenda, pausar |
| Comissão 80/20 | sobre preço sem IVA, snapshot do tipo por venda |
| Pagamento automático | motor desligado não chama PayPal; ligado: payout ENI mensal 2 vendas = 10,30€; abaixo do mínimo acumula; sem snapshot bloqueia; UNCLAIMED não duplica; FAILED liberta; retry usa mesmo lote/referência |
| Admin | todos os autores + contagens por estado, filtro, pesquisa, sem token recusado, dashboard com ações |
| Linguagem | site dev e produção: «Registo de Autor», sem avaliação manual, caixa de confirmação, endpoint /autores/registo |

## 3. Produção ao vivo (só leitura, hoje)
- Worker /health: 200, versão 12
- Painel do Autor: 200, logótipo + botões voltar
- Página Autores: 200, «Registo de Autor» + «Amostra»
- Loja DIVINDADE: 200
- D1 (verificação 12:10): 0 vendas reais, 0 entregas, só o mock sandbox conhecido

## 4. O que a prova NÃO cobre (honesto)
- Nenhuma compra PayPal Live real: webhook→entrega→comissão nunca correu com dinheiro real.
- Email com token nunca saiu (sem fornecedor transacional ligado): registo→email→painel por provar fora dos mocks.
- PayPal Payouts nunca chamado a sério (não ativado/aprovado).
- Dropbox de autor nunca testado com autor real; contrato nunca aceite (rascunho, 9 placeholders).
- Dev v20 não publicado: produção continua v12 com aprovação manual; a confirmação de produção não promete automático.

## Conclusão
O funcionamento está provado em testes ponta a ponta do percurso do autor (registo→confirmação→painel→comissão→pagamento) e a produção responde ao vivo. Falta a prova com dinheiro/autor reais: ligar email, publicar v20+formulário, sandbox Payouts, e uma compra controlada por terceiro.
