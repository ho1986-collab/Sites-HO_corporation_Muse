# HO Consultoria — Auditoria de marketing implementada em DESENVOLVIMENTO

Data: 2026-12-27. **Nada publicado em produção** (GitHub Pages, Canva e Worker intactos), conforme instrução da auditoria. Backup da produção em `backup/` (index 17.018 bytes + style.css, SHA-256 registados na sessão).

## Implementado em dev (`repo/sites/ho-consultoria/`)
1. **Posicionamento** — slogan mantido “Decisões claras. Resultados duradouros.”; mensagem comercial adotada: “Ajudamos empresas a tomar melhores decisões, otimizar recursos e identificar oportunidades de crescimento.”; público-alvo explícito no hero (PME, empresários/empreendedores, redução de custos, modernização).
2. **Serviços comercializáveis (5)** — Diagnóstico Empresarial (entrada), Otimização de Custos, Transformação Digital, Consultoria Estratégica, Gestão e Otimização Energética (HO Energia). Cada um com cartão (benefícios + Pedir proposta) e **página própria** em `servicos/<slug>/` com descrição, benefícios, processo de contratação, CTA e schema Service (SEO: consultoria empresarial em Portugal/PME/custos/energia/digital na meta).
3. **Especialização** — intro dos serviços assume a preferência da auditoria: otimização de custos/eficiência energética como especialização, estratégica/digital complementares. **Decisão final é de Hugo.**
4. **Processo** — Diagnóstico → Proposta personalizada → Implementação → Acompanhamento de resultados.
5. **Captação** — formulário com nome, empresa, email, telefone, serviço (5+Outro), dimensão da empresa (opcional), mensagem, consentimento + link Privacidade; mantém WhatsApp. Backend dev em `dev-backend/leads-consultoria-dev.js`: validação, honeypot, schema D1 `leads_consultoria`+histórico, estados Novo→Contactado→Em análise→Proposta enviada→Ganho/Perdido, lembrete de seguimento, admin com ADMIN_TOKEN.
6. **Confiança/grupo** — responsável Hugo Oliveira (fiscalidade IPCA), metodologia, FAQ, testemunhos honestos sem inventar, “Empresa do Grupo HO Corporation”, DIVINDADE não misturada. Logótipo original e premium azul-escuro/dourado preservados.

## Testes
- Página dev 12/12 OK (slogan, mensagem, público, 5 serviços, CTA, dimensão, sem “durarouros”, sem testemunho inventado, grupo, 5 páginas, schema válido, âncoras).
- Leads dev 5/5 OK (válido, email, consentimento, honeypot, estados).
- Sem teste mobile/desktop real nem formulários live (dev não publicado).

## Pendente de configuração externa / decisão
- Publicar dev (aprovação expressa), integrar leads no Worker + fila confirmação cliente/notificação (Muse Mail), Search Console/Google Analytics (sem ID/conta; GoatCounter mantém-se), fotografias profissionais, estudos de caso/testemunhos reais, confirmar especialização e as 5 áreas como oferta oficial, corrigir “durarouros” e publicar Canva.


## Ajuste de posicionamento (2026-12-27, dev, sem publicar)
- HO Consultoria como **empresa de consultoria**, não página de energia nem extensão da HO Energia; identidade própria dentro do Grupo HO Corporation (empresa-mãe), sem misturar marcas (link HO Energia removido do rodapé).
- Posicionamento: “Decisões claras. Resultados duradouros.” + apoiar empresários, empreendedores e organizações na análise, planeamento e resolução de desafios empresariais; conhecimento, análise, confiança e competência.
- **5 áreas:** Consultoria Estratégica; Gestão Empresarial; Transformação Digital; Inovação e Desenvolvimento; Otimização de Custos — cada uma com cartão, benefícios e página própria (`gestao-empresarial/` e `inovacao-e-desenvolvimento/` criadas; `gestao-otimizacao-energetica/` removida de dev).
- Energia apenas como oportunidade dentro da otimização de custos; especialização energética retirada de meta/schema/hero/serviços/FAQ/formulário.
- Diagnóstico empresarial mantido como pedido/ponto de partida (página + CTA + opção do formulário), não como área.
- Secção **Metodologia de intervenção** e **Estudos de caso** honestos (publicar só com autorização, sem inventar); responsável/qualificações e acompanhamento comercial (leads dev) mantidos.
- Testes: posicionamento/áreas/metodologia/casos/schema/âncoras/páginas OK; sem “Gestão e Otimização Energética” nem “durarouros”. Produção intacta.
