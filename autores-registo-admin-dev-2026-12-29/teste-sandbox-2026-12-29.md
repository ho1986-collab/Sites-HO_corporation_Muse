# Teste sandbox DIVINDADE Autores — 29 dez 2026

Corrido de novo nesta sessão.

## Sandbox local (dev v20, mocks D1/PayPal/email) — 94 OK, 0 falhas
- Pagamento automático: 29 OK — payout ENI mensal 10,30 €, mínimo acumula, sem snapshot IVA bloqueia, UNCLAIMED não duplica, FAILED liberta, retry mesmo lote.
- Registo/admin: 21 OK — confirmação, alias, admin todos/filtro/pesquisa, sem token recusado, linguagem Registo de Autor.
- Aprovação automática: 10 OK — aprovado automático, token só por email, hash ≠ claro, duplicado sem novo token, suspenso não reativado.
- Tipos/IVA 6%: 34 OK — particular 4,79 €, ENI/empresa 5,15 € (livro 6,35 €), NIF validado, painel tipo/valor a transferir.

## Produção ao vivo (só leitura)
- Worker /health 200 v12, Painel do Autor 200, página Autores GitHub 200.

## Não provado / não feito
- PayPal Sandbox real (developer.paypal.com) NÃO foi chamado: exige credenciais sandbox do Hugo inseridas por ele nos painéis e Payouts aprovado — segredos nunca pelo chat.
- Email transacional real, compra Live, Dropbox autor real e contrato aceite continuam por provar.
- Dev v20 não publicado; produção v12 aprovação manual.

Conclusão: sandbox local ponta-a-ponta OK. Prova PayPal Sandbox real é o próximo passo com Hugo a colar credenciais sandbox no Cloudflare (guiado), sem gastar dinheiro.
