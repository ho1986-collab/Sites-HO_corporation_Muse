# Registo de Autor + confirmação + área admin + privacidade — 29 dez 2026

## Publicado em produção
- **Página Autores (GitHub, 2 repos):** linguagem «candidatura avaliada manualmente» substituída por **Registo de Autor**; botão «Registar como autor»; caixa de confirmação imediata «✅ Registo de Autor confirmado» com email do registo e próximos passos. Commits público `89d7d0bb`, privado `8ffdfc6e`.
  - https://ho1986-collab.github.io/Sites-HO_corporation_Muse/autores/
- **Privacidade (GitHub, 2 repos):** nova secção Registo de Autor — dados (nome/email/país/tipo particular-ENI-empresa/nome fiscal+NIF/obra/email PayPal/período), aprovação automática, painel, comissões 80/20 sem IVA com IVA por tipo, pagamento automático, confirmação por email, token só em hash, área admin protegida, terceiros Cloudflare/Dropbox/PayPal, conservação e encerramento de conta. Data atualizada 29 dez 2026. Commits público `7623c2a7`, privado `3dba56d1`.
  - https://ho1986-collab.github.io/Sites-HO_corporation_Muse/privacidade/
- **Worker produção v12 (patch mínimo, sem arrastar dev v13–v20):** endpoint novo `POST /autores/registo` (alias antigo mantido), resposta 202 com `confirmacao` estruturada, `GET /admin/autores?estado=todos|pendente|aprovado|rejeitado|suspenso&q=` com contagens, dashboard com secção **Autores registados** (todos, filtro por estado, pesquisa nome/email/obra, ações aprovar/suspender/rejeitar). Bindings/segredos/D1 preservados (`keep_bindings`, 12 bindings reverificados), cron horário intacto, `/health` OK v12.
  - Área administrativa: https://divindade-vendas.hocorporation.workers.dev/admin/dashboard (ADMIN_TOKEN do Hugo)
  - Honesto: produção continua sem aprovação automática/tipos/PayPal do dev — a confirmação de produção diz «registo recebido e guardado» + próximos passos, sem prometer aprovação automática.

## Desenvolvimento v20 (não publicado)
- Base v19 + Registo de Autor em toda a linguagem pública, confirmação estruturada completa (aprovado automaticamente, email/PayPal mascarado/período/próxima data/painel), email «DIVINDADE — Registo de Autor confirmado», admin todos/filtro/pesquisa/ações incl. reabrir, formulário e tutorial atualizados, privacidade incluída.
- Publicar v20 + formulário em conjunto continua a exigir decisão do Hugo (email transacional, PayPal Payouts, contrato).

## Testes
- **94 OK, 0 falhas**: 21 novos (registo/confirmação/admin/dashboard/linguagem, dev+prod) + 29 pagamento + 34 tipos/IVA + 10 aprovação automática (regressões v19 sobre v20). Evidência em `testes/evidencia-testes.txt`.

## Verificação ao vivo
- Site autores e privacidade já servem os textos novos; dashboard já serve «Autores registados»; painel do autor com logótipo/botões intacto; health v12 OK.
