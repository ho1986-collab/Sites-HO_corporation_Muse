# Tipos de autor e IVA — dev v18 (não publicado)

Decisão Hugo (2026-12-29): existem 3 tipos de autores e o formulário inicial
tem de o saber para o dashboard ficar correto.

- **Particular** — a DIVINDADE retém o IVA e entrega-o ao Estado.
- **ENI e empresa** — no ato da venda o autor recebe o valor com IVA e a
  DIVINDADE recebe a comissão; o ónus de entregar o IVA ao Estado é do
  ENI/empresa.

## Modelo de cálculo adotado (confirmar com Hugo/revisão fiscal)

A divisão económica mantém-se **80% autor / 20% DIVINDADE sobre o preço sem
IVA** nos três tipos; muda quem detém/entrega o IVA e o valor a transferir:

Exemplo 6,35 € com IVA 6% (sem IVA 5,99 €, IVA 0,36 €):

| Tipo | Autor 80% sem IVA | IVA | A transferir ao autor | DIVINDADE 20% | Quem entrega o IVA |
|---|---:|---:|---:|---:|---|
| Particular | 4,79 € | 0,36 € retido DIVINDADE | **4,79 €** | 1,20 € | DIVINDADE |
| ENI | 4,79 € | 0,36 € com o autor | **5,15 €** | 1,20 € | Autor (ENI) |
| Empresa | 4,79 € | 0,36 € com o autor | **5,15 €** | 1,20 € | Autor (empresa) |

Pressuposto explícito: ENI/empresa recebe os 80% sem IVA **mais todo o IVA
da venda**. Se Hugo queria dizer 80% do preço com IVA (5,08 €), é uma linha
de cálculo a trocar — mas isso mudaria a base 80/20 sem IVA já decidida.

Não assumido (revisão jurídica/fiscal do contrato): IVA sobre a comissão da
DIVINDADE, quem fatura ao cliente em cada tipo, faturas/recibos autor↔DIVINDADE,
retenções na fonte, regime de isenção de IVA do autor (ex. art. 53.º),
autores fora de Portugal e prazos de pagamento. O contrato tem de ganhar
cláusulas por tipo de autor antes de ativar.

## Implementado (Worker dev v18, base v17; formulário dev)

### Registo inicial
- Formulário `site/autores/index.html` (dev): **tipo de autor obrigatório**
  (particular/ENI/empresa) com explicação do IVA por opção; ENI/empresa
  pedem **nome fiscal + NIF** (validação de checksum PT); confirmação de que
  o tipo corresponde à situação fiscal.
- API `POST /autores/candidatura`: valida tipo/confirmação/dados fiscais,
  guarda `tipo_autor/nome_fiscal/nif/tipo_confirmado_at`, aprovação
  automática mantida, email do token explica o tratamento de IVA do tipo.
- Autor antigo sem tipo: preenche no novo registo. Tipo já registado **não**
  muda por registo sem autenticação (evitar mudar o IVA de outra pessoa só
  com o email): muda no painel autenticado ou por admin.

### Dashboard do autor (`/autores/painel`, `/autores/eu`, `/autores/extrato`)
- Mostra tipo, quem entrega o IVA, **Valor a receber = a transferir**
  (particular sem IVA; ENI/empresa com IVA), parcelas 80% sem IVA /
  IVA a entregar por si / IVA retido DIVINDADE, pago transferido e tabela
  por estado com as mesmas parcelas. NIF só mascarado para o autor.
- Secção **Tipo fiscal** para atualizar a situação (vale para vendas
  futuras) via `POST /autores/tipo-fiscal`, com histórico.

### Dashboard de gestão (admin)
- Cartões: autor 80% sem IVA, DIVINDADE 20%, **a transferir autores**,
  IVA autor, IVA DIVINDADE. Quebra por autor com tipo e parcelas; CSV de
  vendas e extrato com tipo/responsabilidade/parcelas de IVA.
- Lista/detalhe de autores com tipo (detalhe admin inclui nome fiscal/NIF
  para faturação); fila e checklist exigem tipo indicado para publicar.
- `POST /admin/autores/:id/tipo-fiscal` para Hugo corrigir, com histórico
  e auditoria.
- Lotes de pagamento transferem o valor correto por tipo e guardam
  `total_sem_iva_autor/total_iva_autor/total_iva_retido_divindade/
  total_transferencia`. Comissão sem snapshot de tipo/IVA **bloqueia** o
  lote (422) em vez de pagar errado.

### Dados
- Migração aditiva D1: `autores.tipo_autor/nome_fiscal/nif/
  tipo_confirmado_at`; snapshot em cada comissão (`tipo_autor`,
  `responsabilidade_iva`, `iva_retido_divindade`, `iva_a_entregar_autor`,
  `valor_a_transferir_autor`); totais de IVA nos pagamentos. Mudança de
  tipo não reescreve vendas passadas.
- Atenção: NIF fica em claro na D1 e entra no backup admin. Acesso é
  admin/editorial DIVINDADE; avaliar cifrar/restringir na revisão de
  segurança/privacidade antes de recolher NIFs reais.

## Testes

44 OK, 0 falhas: 34 novos (cálculo 3 tipos, validação fiscal/NIF, registo,
painel, mudança de tipo, lote com IVA, lote bloqueado sem snapshot,
formulário) + 10 regressão aprovação automática v17 adaptada.
Ver `testes/evidencia-testes.txt`.

## Não publicado / depende de Hugo

- Publicar **Worker v18 + formulário novo em conjunto** (produção continua
  v12; formulário novo sem Worker novo perdia o tipo, Worker novo sem
  formulário recusava registos sem tipo).
- Confirmar o pressuposto dos 5,15 € (80% sem IVA + todo o IVA) para
  ENI/empresa.
- Revisão jurídica/fiscal: cláusulas por tipo no contrato, faturas,
  IVA da comissão, retenções, regimes de isenção, autores estrangeiros.
- Ligar fornecedor de email (token) e prazos/método de pagamento, como na v17.

Produção atual: https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
