# Tutorial do Autor DIVINDADE
## Registo, primeiro livro, painel e valor a receber

> Estado: preparado para a versão de desenvolvimento v20 (pagamento automático com período escolhido pelo autor), sobre a v18 (tipos/IVA) e a v17 (aprovação automática). Só fica ativo depois de publicar o Worker v20 + formulário novo em conjunto, ligar o fornecedor de email e ativar o PayPal Payouts na conta da DIVINDADE. Até lá, não prometer este fluxo como já ativo em produção.

## 1. Registo de Autor (aprovação automática)

1. Abrir a página **Autores** da DIVINDADE: https://ho1986-collab.github.io/Sites-HO_corporation_Muse/autores/
2. Preencher: nome, email, país, **tipo de autor** (obrigatório), biografia curta, título da obra, tipo de obra, língua e sinopse.
   - **Particular:** a DIVINDADE retém o IVA da venda e entrega-o ao Estado.
   - **ENI (empresário em nome individual):** indicar nome fiscal e NIF. Recebe a sua parte **com o IVA da venda incluído** e é o autor quem entrega esse IVA ao Estado.
   - **Empresa:** indicar nome fiscal e NIF. Recebe a sua parte **com o IVA da venda incluído** e é a empresa quem entrega esse IVA ao Estado.
   - Confirmar que o tipo indicado corresponde à situação fiscal. É este registo inicial que faz o dashboard calcular corretamente quem entrega o IVA.
   - **Período de pagamento automático** (obrigatório): diário, quinzenal (15 dias), mensal, trimestral ou anual.
   - **Email PayPal** (obrigatório): o email da conta PayPal que deve receber as comissões, com confirmação de que é seu. Não é preciso ligar a conta PayPal nem dar a senha — basta indicar o email de destino. Se ainda não tiver conta PayPal com esse email, crie/confirme a conta para poder reclamar o pagamento.
3. Ler as condições apresentadas, marcar o consentimento e enviar.
4. **Confirmação imediata:** ao enviar o **Registo de Autor**, aparece logo na página a caixa «✅ Registo de Autor confirmado», com o email do registo, o período de pagamento, o PayPal mascarado, a próxima data prevista e os próximos passos. A aprovação da conta é automática; guarde essa confirmação.
   - Exceção de segurança: uma conta anteriormente suspensa/rejeitada não é reativada automaticamente.
5. Recebe um email em **“DIVINDADE — Registo de Autor confirmado”** com:
   - link do painel do autor;
   - **token de acesso** pessoal, válido 90 dias.
6. Guardar o token em local seguro (gestor de senhas). Não partilhar: quem tiver o token entra no painel. Se o perder, pedir um novo à DIVINDADE — o antigo é revogado.

## 2. Entrar no painel (dashboard do cliente/autor)

1. Abrir: https://divindade-vendas.hocorporation.workers.dev/autores/painel
2. Colar o token recebido por email e tocar **Entrar**.
3. O token fica só nessa aba do browser; fechar a aba termina a sessão visual.
4. No painel vê: o seu nome/estado, **tipo de autor e quem entrega o IVA**, estado do Dropbox, os seus livros, **valor a receber (a transferir)**, valor já pago, comissões por estado e **pagamento automático** (período escolhido, email PayPal mascarado e próximo pagamento previsto). Se a situação fiscal mudar, atualizar em **Tipo fiscal** no painel — vale para vendas futuras, sem reescrever vendas passadas. Em **Pagamento automático** pode mudar o período/email ou pausar; mudar só o email mantém a data prevista, mudar o período agenda o próximo pagamento a partir da alteração.

## 3. Publicar o primeiro livro

1. Preparar dois ficheiros:
   - **PDF do livro** (ou ZIP, se for pack);
   - **capa** em JPG/PNG/WebP.
2. Guardar os ficheiros no seu **Dropbox** e, no painel, tocar **Ligar Dropbox** e autorizar. A DIVINDADE só lê os ficheiros que indicar; pode desligar quando quiser.
3. No painel, em **Nova submissão (rascunho)**, preencher:
   - título;
   - preço em euros;
   - caminho Dropbox do PDF (ex.: `/Os Meus Livros/o-meu-livro.pdf`);
   - caminho Dropbox da capa (ex.: `/Os Meus Livros/capa.jpg`).
4. Tocar **Guardar rascunho**. Pode guardar e rever antes de submeter.
5. Ler e **aceitar o contrato de autores** ativo no painel (versão e comprovativo ficam registados).
6. **Submeter para análise.** Estados possíveis: `rascunho → submetido → em análise → correções/aprovado → publicado`.
   - Se forem pedidas correções, ajustar PDF/capa/preço e voltar a submeter.
7. Quando estiver `publicado`, a DIVINDADE coloca o livro na loja com o botão de pagamento PayPal e o livro passa a gerar comissões nas vendas confirmadas.
   - Nota honesta atual: a colocação na loja/link PayPal ainda é um passo operacional da DIVINDADE e a submissão exige contrato ativo; o contrato aguarda revisão jurídica antes de ser ativado. A aprovação automática é da **conta de autor**, não dispensa a verificação do livro/contrato antes de vender.

## 4. Ver quanto tem a receber

1. Entrar no painel (passo 2).
2. Ver **“Valor a receber: X €”** — é a soma das comissões `pendente`.
3. Ver também **Pago** e a tabela de comissões por estado (`pendente`, `paga`, `reembolsada`, `anulada`).

### Como o cálculo é feito (automático)
- Em cada venda PayPal confirmada, o sistema regista a venda, guarda o **tipo de autor dessa altura** e calcula logo a comissão:
  - **80% para o autor, 20% para a DIVINDADE, sobre o preço sem IVA**, nos três tipos. O que muda é quem detém e entrega o IVA.
  - Exemplo, livro de colorir a 6,35 € com IVA de 6%: preço sem IVA = 5,99 €; IVA = 0,36 €; autor 80% = **4,79 €**; DIVINDADE 20% = 1,20 €.
  - **Particular:** recebe **4,79 €**. A DIVINDADE retém os 0,36 € de IVA e entrega-os ao Estado.
  - **ENI/empresa:** recebe **5,15 €** (4,79 € + 0,36 € de IVA) e entrega os 0,36 € de IVA ao Estado. A DIVINDADE fica com a comissão de 1,20 €.
- No painel, **Valor a receber** é o valor a transferir: para particular é os 80% sem IVA; para ENI/empresa inclui o IVA a entregar pelo autor. O painel mostra as duas parcelas separadas.
- Reembolsos/anulações retiram a comissão correspondente.
- O **pagamento é automático** no período que escolheu: no fim de cada período (diário, quinzenal de 15 dias, mensal, trimestral ou anual, contado do registo/última data prevista), o sistema soma as comissões pendentes elegíveis e envia o total para o **email PayPal indicado**, via PayPal Payouts. Recebe aviso por email quando o PayPal confirma.
- A comissão só passa a `paga` depois de o PayPal confirmar o pagamento. Se o PayPal recusar/devolver, o valor volta a ficar a receber para o período seguinte e é avisado. Se o pagamento ficar por reclamar (email sem conta PayPal confirmada), não é enviado um segundo pagamento: confirme a conta com esse email.
- Se o total do período estiver abaixo do mínimo definido pela DIVINDADE (quando existir), acumula automaticamente para o período seguinte, sem perder valor.

## 5. Perguntas frequentes

- **Não recebi o email do token.** Verificar spam; confirmar que o email do registo está certo; pedir reenvio/novo token à DIVINDADE.
- **O token expirou (90 dias).** Pedir um novo; o anterior deixa de servir.
- **Mudei de particular para ENI/empresa (ou o contrário).** Atualizar o tipo fiscal no painel antes das próximas vendas. Comissões já registadas mantêm o tratamento da altura da venda.
- **Quero receber mais/menos vezes, ou mudar o email PayPal.** No painel, em **Pagamento automático**, escolha o novo período (diário/quinzenal/mensal/trimestral/anual) e/ou email, confirme e guarde. Também pode pausar; ao retomar, o próximo pagamento é agendado a partir da retoma. Lotes já enviados não mudam.
- **Preciso de ligar o PayPal ou dar a senha?** Não. Só é preciso indicar o email da conta PayPal que recebe. Nunca partilhe a senha do PayPal com a DIVINDADE.
- **Posso publicar vários livros?** Sim: repetir o passo 3 por livro, com a mesma conta/token.
- **Posso retirar um livro?** Sim, pedir à DIVINDADE; o livro sai de venda e as comissões já geradas mantêm-se no extrato.
- **Quem vê os meus dados?** Só vê os seus livros/comissões. O token nunca deve ser partilhado.
