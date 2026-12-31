# P2 DEV — Grupo HO Corporation (2026-12-27)

**Estado: desenvolvimento local. Nada publicado. Produção não alterada.**
Âmbito: itens 13–15 da auditoria (SEO/conversões, imagens, uniformização),
aplicados a cópia dev de 11 páginas representativas montada das fontes locais
mais recentes (menu 6 áreas, Consultoria+Insights, DIVINDADE/Autores/Blog,
loja). Não é o repositório completo — ao publicar, aplicar as mesmas
transformações às restantes páginas (Energia, contactos, pedidos, legal,
simulador, loja EN/grátis, livros) e regenerar o sitemap completo.

## 13. SEO e conversões
- Todas as 11 páginas: `lang="pt-PT"`, canonical, Open Graph completo
  (type/title/description/url/image), Twitter card, robots, theme-color e
  JSON-LD válido (WebPage/Organization; schema específico existente mantido).
- Auditoria antes/depois (`auditoria-seo.json`, 18 verificações/página):
  falhas antes 3–9 por página → **0 depois** em todas.
- `sitemap.xml` dev regenerado (11 URLs, lastmod, sem `/gestao/`) e
  `robots.txt` com Disallow `/gestao/` + sitemap declarado.
- Conversões sem dados pessoais (`repo/assets/analytics.js`, GoatCounter
  `hocorporation`): eventos `conversao/whatsapp`, `conversao/paypal_checkout`
  (35 botões da loja marcados, links PayPal intactos), `conversao/formulario`,
  `conversao/simulador`. Nenhum campo de formulário é lido.
- Search Console/GA: não ligados (exigem conta/verificação de Hugo; sem
  gasto). GoatCounter mantém-se como medição gratuita.

## 14. Imagens e capas
- 37 imagens otimizadas em cópia dev (`imagens-otimizadas/`, WebP, capas
  ≤800px q80, logótipos ≤640px q85, só redimensionar/comprimir — desenho
  dos logótipos intacto): **6.534.968 → 3.457.728 bytes (−47%)**.
  Detalhe em `imagens-otimizadas.csv`. Originais não tocados.
- Nas páginas: `loading=lazy` (1ª imagem eager/fetchpriority para LCP),
  `decoding=async`, `alt` garantido, CSS `img{max-width:100%;height:auto}`.
- Ao publicar: substituir referências JPG→WebP com fallback ou `<picture>`,
  confirmar capas duplicadas na raiz do repo real antes de apagar qualquer
  ficheiro (nada foi apagado).

## 15. Uniformização de conteúdo e identidade
- Menu das 6 áreas presente nas 11 páginas (barra `grupo-nav` onde faltava:
  Consultoria, Insights, Autores, DIVINDADE, Blog, Loja), com
  `aria-current`, alvos ≥48px e scroll horizontal em mobile.
- Posicionamento corrigido: removida “Consultoria geral, energia e
  inovação” (homepage e Corporation) → consultoria estratégica, gestão
  empresarial, transformação digital, inovação e otimização de custos;
  schema da Consultoria alinhado (energia só dentro da otimização de custos).
- Entrega DIVINDADE uniformizada: “por email após confirmação do
  pagamento” (sem promessa de entrega automática até prova real).
- Segurança honesta: autenticação reforçada indicada como preparada em
  desenvolvimento, a anunciar só após publicação/teste do P0.
- Acessibilidade/mobile: skip-link em todas, `:focus-visible`, botões
  aninhados `<a><button>` convertidos em links estilizados,
  `prefers-reduced-motion` respeitado.
- Sem casos/testemunhos inventados; conteúdos regulares SEO continuam a
  depender de calendário editorial de Hugo.

## Evidências
`testes/evidencia-testes.txt` — **30 OK, 0 falhas** (SEO/acessibilidade por
página, JSON-LD válido, PayPal preservado, analytics sem leitura de campos,
sitemap/robots, imagens −47%).

## Não feito / depende de Hugo
- Publicar P2 (e antes P0/P1) — aprovação expressa; aplicar às páginas fora
  desta cópia dev e regenerar sitemap completo (39 URLs atuais).
- Search Console (verificação manual), decisão GA vs só GoatCounter.
- Substituir imagens em produção e confirmar duplicados antes de apagar.
- Casos/testemunhos reais e calendário de conteúdos.

## Resultado (produção atual, inalterada)
https://ho1986-collab.github.io/Sites-HO_corporation_Muse/
