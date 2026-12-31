# Redesign institucional HO Corporation — DEV (não publicado)

Produção intacta: https://ho1986-collab.github.io/Sites-HO_corporation_Muse/

## Antes / depois
- Antes: fundo azul, menu/botões das 6 áreas em pé de igualdade, secção "Seis áreas, responsabilidades claras".
- Depois: preto/laranja institucionais + branco/cinzento claro, hero institucional com logótipo original, hierarquia clara grupo → 3 empresas.
- Imagem: antes-depois.jpg (comparação esquemática gerada a partir do layout real antes/depois; sem browser disponível nesta sessão para captura fiel — validar visualmente antes de publicar).

## Alterações
1. Identidade: logótipo original intacto (ficheiro copiado sem redesenho), preto #111110 / laranja #e85d04 (texto/botões #c24e02 por contraste), branco e cinzento claro, tipografia system moderna, sem efeitos excessivos, responsivo (grelha 3→1 coluna ≤820px).
2. Estrutura: HO Corporation = grupo; HO Consultoria, HO Energia, DIVINDADE = empresas; Autores = área operacional DIVINDADE; Segurança/privacidade = transversais. Removida a apresentação como seis empresas/áreas iguais.
3. Secções: 1 Apresentação institucional (hero), 2 Quem somos (texto oficial Hugo/IPCA verbatim), 3 Visão e missão, 4 Empresas do grupo, 5 Cartões individuais das 3 empresas com logótipos originais, 6 Valores corporativos (6 valores de Hugo), 7 Parcerias e oportunidades, 8 Contactos.
4. Navegação: topo fixo, botão Empresas (dropdown mantido, ordem Consultoria/Energia/DIVINDADE/Corporação), âncoras Quem somos/Empresas/Valores.
5. SEO: title/description/OG revistos, canonical mantido, JSON-LD Organization com subOrganization.
6. CSS novo isolado (assets/institucional.css) — style.css de produção não tocado; publicar = trocar index.html + adicionar este CSS.

## Testes
- Links: todos os 17 href de produção preservados (0 em falta, verificado por script; assets/style.css substituído pelo novo CSS isolado).
- Secções/hierarquia/texto Hugo: presentes (script).
- Contraste WCAG: branco/preto 18,89; laranja-escuro/branco 4,79; cinza-texto/branco 8,89 — AA. Botão laranja corrigido de 3,5 para 4,79.
- Acessibilidade: foco visível, aria-labels, alt nos logótipos, alvos ≥44px, prefers-reduced-motion.
- Não testado: captura visual real desktop/mobile (sem browser nesta sessão), fotografias profissionais substituídas por logótipos originais a pedido de Hugo (2026-12-29): Quem somos, Visão e missão, caixa hierarquia, faixa de 4 logótipos em Valores, 3 logótipos ligados em Parcerias e Contactos; 16 imagens no total, todas com alt e ficheiro existente, object-fit:contain sem corte, formulários (página inicial não tem formulário; contactos/pedidos/WhatsApp só ligados, não alterados).

## Problemas encontrados
- Produção apresentava 6 áreas como iguais (contradiz hierarquia pedida) — corrigido no dev.
- Logótipo de produção é "Ho Corporation 3D.png"; no dev foi usado o original HO-Corporation.jpg para pré-visualização local — ao publicar, confirmar qual o ficheiro oficial a manter (og:image mantém o 3D).

## Não alterado
- Nenhuma funcionalidade removida; dropdown Empresas, WhatsApp, contactos, pedidos, loja, amostra, blog, autores, segurança, privacidade, termos, simulador — todos ligados como antes.
- Páginas das empresas, loja, Worker, analytics.js — intactos. Nada publicado.

## Cabeçalho institucional (dev, 2026-12-29, auditoria — não publicado)
- Ficheiros: `repo/index.html` + `repo/assets/style.css` (o index passou a ligar `assets/style.css`; `assets/institucional.css` fica como cópia anterior do redesign). Nenhuma outra página alterada, nenhum conteúdo eliminado, produção intacta.
- Identidade azul-escuro (#071a33) → preto, branco e laranja; faixa laranja inferior.
- Logótipo original HO Corporation à esquerda, em painel branco, clicável para a página inicial (`./`), com nome e «Grupo empresarial».
- Navegação horizontal: **O Grupo** (#quem-somos) · **Empresas** (dropdown: HO Consultoria, HO Energia, DIVINDADE, HO Corporation; Autores e Segurança no fundo) · **Os nossos valores** (#valores) · **Contacto** (botão laranja, `contactos/`).
- Dropdown fecha ao tocar fora e com Esc (script existente preservado); seta roda ao abrir; foco visível; alvos ≥44px; link «Saltar para o conteúdo».
- Telemóvel (≤860px): marca em cima, navegação horizontal completa e tocável por baixo (nada escondido), dropdown a toda a largura útil; âncoras com scroll-margin para o cabeçalho fixo.
- Testes: 0 ligações em falta face ao index anterior (18 hrefs antes, todos preservados); HTML sem tags por fechar; contraste branco/azul-escuro 17,43, branco/preto 19,8, branco/laranja-escuro do botão 4,79, laranja-claro/azul-escuro 9,88 (AA).
- Imagem: `cabecalho-institucional.jpg` (pré-visualização esquemática desktop/telemóvel com o logótipo original composto; sem browser nesta sessão para captura fiel — validar visualmente antes de publicar).

## Linguagem formal (29 dez 2026, dev)
- Regra aplicada à página inicial em desenvolvimento: tratamento formal/institucional, sem formas de "tu" e sem coloquialismos; CTAs no infinitivo formal.
- Exemplos: "Falar no WhatsApp" → "Contactar via WhatsApp"; "Pedir proposta" → "Solicitar proposta"; "Ver a loja" → "Consultar o catálogo"; "Vamos construir em conjunto?" → "Parcerias e oportunidades de colaboração"; "Fale connosco" → "Contacte-nos".
- Mantidos: texto oficial do Grupo (Hugo/IPCA) verbatim, slogan "Decisões claras. Resultados duradouros." e grafia "Energia em acção!".
- Produção não alterada nem publicada.
