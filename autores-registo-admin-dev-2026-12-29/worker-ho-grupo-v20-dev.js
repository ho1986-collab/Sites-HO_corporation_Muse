// ho-grupo v19 DEV NAO PUBLICADO (pagamento automatico autores; base v18 tipos/IVA)
// v20 (2026-12-29, Registo de Autor + confirmacao clara + area admin de todos os autores, NAO publicado):
// - Linguagem publica 'Registo de Autor' (sem 'candidatura sujeita a avaliacao manual');
//   endpoint novo /autores/registo (alias compativel /autores/candidatura mantido).
// - Resposta 202 traz confirmacao estruturada (titulo/mensagem/proximos passos/painel).
// - Admin: GET /admin/autores?estado=todos|pendente|aprovado|rejeitado|suspenso&q=...
//   com contagens por estado; dashboard lista TODOS os autores registados com
//   filtro/pesquisa e acoes aprovar/rejeitar/suspender/reabrir.
// v19 (2026-12-29, decisao Hugo): pagamento automatico com periodo escolhido
// pelo autor: diario, quinzenal (15 dias), mensal, trimestral ou anual.
// O autor indica no registo o email PayPal de destino (sem senha/OAuth) e
// pode mudar periodo/email/pausar no painel autenticado. O cron horario cria
// o lote na data devida e envia via PayPal Payouts (recipient_type=EMAIL),
// com sender_batch_id/PayPal-Request-Id idempotentes; comissoes so ficam
// 'paga' apos item SUCCESS confirmado no PayPal. Desligado por omissao:
// so corre com PAGAMENTOS_AUTOMATICOS_AUTORES='true' E
// PAYPAL_PAYOUTS_ATIVO='true' (app PayPal com Payouts aprovado + saldo).
// Abaixo do minimo configurado ou sem comissoes elegiveis, acumula para o
// periodo seguinte. Producao continua v12; nada disto foi publicado.
// ho-grupo v18 DEV NAO PUBLICADO (tipos de autor e IVA; base v17 aprovacao automatica)
// v18 (2026-12-29, decisao Hugo): 3 tipos de autor no registo inicial.
// particular: DIVINDADE retem o IVA da venda e entrega-o ao Estado.
// eni/empresa: autor recebe a sua parte COM o IVA da venda e e ele quem
// entrega esse IVA ao Estado; DIVINDADE fica com a comissao. A divisao
// economica mantem-se 80/20 sobre o preco SEM IVA nos 3 tipos; muda quem
// detem/entrega o IVA e o valor a transferir ao autor. Snapshot do tipo
// em cada comissao (mudanca futura nao reescreve vendas passadas).
// ho-grupo v13 DEV NAO PUBLICADO (base divindade-vendas v12) — webhook PayPal + registo D1 idempotente + fila de entregas
// 2026-12-27 v5: corrige mapeamento de língua (antes variantes não-PT caíam no
// PDF PT porque o fragmento genérico casava primeiro). Agora: fragmento
// específico mais longo ganha; genérico só serve de omissão PT/título único;
// códigos de 2 letras exigem maiúsculas no nome original (evita "de" = DE).
// URL: https://divindade-vendas.hocorporation.workers.dev/webhook/paypal
// 2026-12-27: acrescenta tabela `entregas` (outbox). Cada venda concluída cria
// uma entrega pendente; o envio do email é feito via Muse Mail
// (ho-corporation-muse@muse.ai) com link Dropbox restrito ao comprador,
// porque o Worker não tem acesso ao Muse Mail nem ao Dropbox.
// Ponte Worker <-> Muse: endpoints /admin/* protegidos por env.ADMIN_TOKEN
// (segredo definido no Cloudflare, nunca no código):
//   GET  /admin/entregas-pendentes            -> lista para o Muse tratar
//   POST /admin/entregas/:transaction_id/enviado {delivery_link}
//                                             -> marca enviado (idempotente)
// Sem ADMIN_TOKEN definido, /admin/* devolve 503 (nada fica exposto).
// v6 (segurança): assinatura PayPal OBRIGATÓRIA. PAYPAL_ENV tem de ser
// explicitamente 'live' ou 'sandbox'; sem PAYPAL_CLIENT_ID,
// PAYPAL_CLIENT_SECRET e PAYPAL_WEBHOOK_ID, ou sem os cabeçalhos de
// transmissão do PayPal, o webhook é rejeitado sem registar nada.
// Só verification_status === 'SUCCESS' é aceite. Restante v5 preservado:
// D1, catálogo 34 variantes, idempotência, fila de entregas e /admin/*.

// v7 (2026-12-27, alertas + dashboard seguro, 0 EUR):
// - /health publico MINIMO: so {ok, service, version}. Sem contagens de
//   vendas/entregas, sem catalogo, sem ambiente/flags (antes expunha
//   vendas_registadas/entregas_pendentes a qualquer pessoa).
// - Dashboard central em /admin/dashboard + GET /admin/resumo e
//   /admin/alertas, atras do mesmo ADMIN_TOKEN (Bearer, comparacao em
//   tempo constante, token nunca no URL; pagina pede-o e guarda-o so em
//   sessionStorage). Sem ADMIN_TOKEN, tudo /admin/* continua 503.
//   O resumo NAO devolve emails de compradores, delivery_link nem
//   dropbox_path: so contagens, titulos, estados e alertas.
// - Cron do Worker (scheduled, horario): deteta falhas de entrega
//   (pendente/erro >2h, sem_ficheiro_mapeado, a_enviar >24h,
//   attempts>=3, venda orfa pendente >2h) e regista alertas
//   deduplicados na tabela D1 `alertas` (sem PII). O cron Muse de 2h
//   le `alertas` e avisa o Hugo uma vez por alerta novo. Opcional: se o
//   Hugo definir os segredos ALERT_WEBHOOK_URL (+ ALERT_WEBHOOK_TOKEN)
//   no Cloudflare, o Worker faz POST so com contagens/tipos quando
//   surgem alertas novos. Sem esses segredos, nada sai do Worker.
// - Cabecalhos de seguranca/no-store/noindex em todas as respostas.
//
// v8 (2026-12-27, autores fase 1, NAO publicado): candidatura fechada por
// omissao, aprovacao manual admin, livro->autor 80/20 sobre preco sem IVA
// (IVA 6% livros de colorir definido por Hugo em TAXA_IVA_PADRAO).
//
// v9 (2026-12-27, autores fase 2, codigo apenas, NAO publicado):
// - Token de autor emitido pelo admin (guardado so o hash SHA-256,
//   revogavel, com expiracao) para painel/API do autor aprovado.
// - Submissao de livros com metadados + caminhos Dropbox (PDF/capa),
//   maquina de estados rascunho->submetido->em_analise->correcoes/
//   aprovado->publicado->retirado, contrato aceite registado.
// - Dropbox OAuth (offline) FECHADO sem DROPBOX_APP_KEY/
//   DROPBOX_APP_SECRET/DROPBOX_REDIRECT_URI/TOKEN_ENCRYPTION_KEY no
//   Cloudflare; refresh token guardado cifrado AES-GCM, nunca devolvido.
// - Publicacao admin ativa livros_autores (80/20 sem IVA) e o webhook
//   passa a mapear livros publicados de autores para entrega/comissao.
//   Criar pagina na loja + link PayPal continua passo manual/admin.
// - Paineis: /admin/dashboard (autores/submissoes/comissoes) e
//   /autores/painel (token do autor, so os seus dados).
//
// v10 (2026-12-27, abrir candidaturas autores com seguranca):
// - CORS restrito a origem do site GitHub Pages (formulario autores/).
// - Rate-limit D1: 5 tentativas/hora por IP e 3/dia por email, chaves
//   HMAC-SHA256 (pepper ADMIN_TOKEN se existir; IP/email nunca em claro
//   na tabela de limites), janelas fixas, limpeza >2 dias, 429 +
//   Retry-After. Honeypot e limite 20KB mantidos.
// - Duplicado pendente mesmo email+titulo: 202 generico sem nova linha.
//
// v11 (2026-12-27, dashboard de vendas com atribuicao):
// - GET /admin/vendas (Bearer ADMIN_TOKEN): filtros periodo/autor/produto/
//   pesquisa, KPIs por moeda, quebra por autor, por produto e por dia,
//   vendas recentes e exportacao CSV. Atribuicao: comissao registada >
//   livro_autor ativo > DIVINDADE sem autor > por_atribuir (sem titulo).
// - Nunca devolve nome/email do comprador, delivery_link nem dropbox_path.
// - Dashboard com filtros, cartoes KPI, tabelas e botao Sair (limpa o
//   token da sessao). Token continua so em sessionStorage, nunca no URL.

const COMPLETED = new Set([
  'PAYMENT.SALE.COMPLETED',
  'PAYMENT.CAPTURE.COMPLETED',
]);

// Catálogo produto -> ficheiro de entrega no Dropbox.
// Só entra aqui o que o Hugo confirmar como PDF final de entrega.
// Chave: fragmento normalizado do nome do produto vindo do PayPal.
const CATALOGO = [
  {
    "match": [
      "Coleção 2025 / Pack Todos todas",
      "Coleção 2025 / Pack Todos"
    ],
    "titulo": "Coleção 2025 / Pack Todos (todas)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Todos os Livros de Colorir.zip"
  },
  {
    "match": [
      "Animais Aquáticos 1ª edição PT",
      "Animais Aquáticos 1ª edição"
    ],
    "titulo": "Animais Aquáticos 1ª edição (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Aquáticos/1ª Edição Animais Aquáticos PT .pdf"
  },
  {
    "match": [
      "Animais Aquáticos 1ª edição EN",
      "Animais Aquáticos 1ª edição"
    ],
    "titulo": "Animais Aquáticos 1ª edição (EN)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Aquáticos/1ª Edição Animais Aquáticos ENG .pdf"
  },
  {
    "match": [
      "Animais Aquáticos 2ª edição PT",
      "Animais Aquáticos 2ª edição"
    ],
    "titulo": "Animais Aquáticos 2ª edição (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Aquáticos/2ª Edição Animais Aquáticos PT.pdf"
  },
  {
    "match": [
      "Histórias de Jubatus 1ª PT",
      "Histórias de Jubatus 1ª"
    ],
    "titulo": "Histórias de Jubatus 1ª (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/As Hitórias de Jubatus/1ª Histórias de Jubatus/PT/1ª História de Jubatus PT.pdf"
  },
  {
    "match": [
      "Histórias de Jubatus 1ª DE",
      "Histórias de Jubatus 1ª"
    ],
    "titulo": "Histórias de Jubatus 1ª (DE)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/As Hitórias de Jubatus/1ª Histórias de Jubatus/GER/1ª História do Jubatus GER.pdf"
  },
  {
    "match": [
      "Histórias de Jubatus 2ª PT",
      "Histórias de Jubatus 2ª"
    ],
    "titulo": "Histórias de Jubatus 2ª (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/As Hitórias de Jubatus/2ª Hitória de Jubatus/PT/2ª  História de Jubatus e Chita Branca.pdf"
  },
  {
    "match": [
      "Histórias de Jubatus 3ª PT",
      "Histórias de Jubatus 3ª"
    ],
    "titulo": "Histórias de Jubatus 3ª (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/As Hitórias de Jubatus/3ª HItória de Jubatus/PT/Terceira História de Jubatus.pdf"
  },
  {
    "match": [
      "Histórias de Jubatus 4ª PT",
      "Histórias de Jubatus 4ª"
    ],
    "titulo": "Histórias de Jubatus 4ª (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/As Hitórias de Jubatus/4ª História de Jubatus/PT/4ª História de Jubatus.pdf"
  },
  {
    "match": [
      "Animais Selvagens PT",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais Selvagens PT.pdf"
  },
  {
    "match": [
      "Animais Selvagens DE",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (DE)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais selvagens GER.pdf"
  },
  {
    "match": [
      "Animais Selvagens ES",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (ES)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais Selvagens ES.pdf"
  },
  {
    "match": [
      "Animais Selvagens FR",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (FR)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais selvagens FR.pdf"
  },
  {
    "match": [
      "Animais Selvagens IT",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (IT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais selvagens IT.pdf"
  },
  {
    "match": [
      "Animais Selvagens EN",
      "Animais Selvagens"
    ],
    "titulo": "Animais Selvagens (EN)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Animais Selvagens/Animais selvagens ENG.pdf.pdf"
  },
  {
    "match": [
      "A Minha Quinta PT",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta PT.pdf"
  },
  {
    "match": [
      "A Minha Quinta DE",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (DE)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta GER.pdf"
  },
  {
    "match": [
      "A Minha Quinta ES",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (ES)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta ES.pdf"
  },
  {
    "match": [
      "A Minha Quinta FR",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (FR)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta FR.pdf"
  },
  {
    "match": [
      "A Minha Quinta IT",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (IT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta IT.pdf"
  },
  {
    "match": [
      "A Minha Quinta EN",
      "A Minha Quinta"
    ],
    "titulo": "A Minha Quinta (EN)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/A minha Quinta/Livro Quinta ENG.pdf"
  },
  {
    "match": [
      "Os Meus Carros PT",
      "Os Meus Carros"
    ],
    "titulo": "Os Meus Carros (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Carros/A5 Livro colorir carro - Final.pdf"
  },
  {
    "match": [
      "Pack Português PT",
      "Pack Português"
    ],
    "titulo": "Pack Português (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir PT.zip"
  },
  {
    "match": [
      "Pack Espanhol ES",
      "Pack Espanhol"
    ],
    "titulo": "Pack Espanhol (ES)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir ES.zip"
  },
  {
    "match": [
      "Pack Italiano IT",
      "Pack Italiano"
    ],
    "titulo": "Pack Italiano (IT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir IT.zip"
  },
  {
    "match": [
      "Pack Francês FR",
      "Pack Francês"
    ],
    "titulo": "Pack Francês (FR)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir FR.zip"
  },
  {
    "match": [
      "Pack Inglês EN",
      "Pack Inglês"
    ],
    "titulo": "Pack Inglês (EN)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir ENG.zip"
  },
  {
    "match": [
      "Pack Alemão DE",
      "Pack Alemão"
    ],
    "titulo": "Pack Alemão (DE)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Pack Livros/Pack - Livros de Colorir GER.zip"
  },
  {
    "match": [
      "Halloween PT",
      "Halloween"
    ],
    "titulo": "Halloween (PT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween PT.pdf"
  },
  {
    "match": [
      "Halloween DE",
      "Halloween"
    ],
    "titulo": "Halloween (DE)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween GER.pdf"
  },
  {
    "match": [
      "Halloween ES",
      "Halloween"
    ],
    "titulo": "Halloween (ES)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween ES.pdf"
  },
  {
    "match": [
      "Halloween FR",
      "Halloween"
    ],
    "titulo": "Halloween (FR)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween FR.pdf"
  },
  {
    "match": [
      "Halloween IT",
      "Halloween"
    ],
    "titulo": "Halloween (IT)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween IT.pdf"
  },
  {
    "match": [
      "Halloween EN",
      "Halloween"
    ],
    "titulo": "Halloween (EN)",
    "dropbox_path": "/A Hugo Oliveira/Divindade/Livros Colorir/Versão Digital 2025/Halloween/Livro halloween ENG.pdf"
  }
];

function normalizar(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ª/g, 'a')
    .replace(/º/g, 'o')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

// Aliases de língua aceites depois do título (ex.: "Animais Selvagens GER",
// "A Minha Quinta English", "Halloween Francês").
const ALIASES_LINGUA = {
  pt: ['pt', 'portugues', 'portuguese'],
  de: ['de', 'ger', 'alemao', 'german', 'deutsch'],
  es: ['es', 'espanhol', 'espanol', 'spanish'],
  fr: ['fr', 'frances', 'french', 'francais'],
  it: ['it', 'italiano', 'italian'],
  en: ['en', 'eng', 'ingles', 'english'],
  todas: ['todas', 'todos'],
};
// Aliases longos podem aparecer em qualquer posição ("... versão em inglês");
// códigos curtos (de/es/...) são palavras comuns, só contam junto ao título
// e em maiúsculas no nome original.
const ALIASES_LONGOS = new Set([
  'portugues', 'portuguese', 'ger', 'alemao', 'german', 'deutsch',
  'espanhol', 'espanol', 'spanish', 'frances', 'french', 'francais',
  'italiano', 'italian', 'eng', 'ingles', 'english',
]);
const CODIGOS_CURTOS = new Set(['pt', 'de', 'es', 'fr', 'it', 'en']);

function mapearProduto(product) {
  const original = String(product || '');
  const pNorm = normalizar(original);
  if (!pNorm) return null;
  const p = ` ${pNorm} `;
  const tokens = new Set(pNorm.split(' '));
  const tokensOriginais = new Set(original.split(/[^A-Za-zÀ-ÿ0-9]+/).filter(Boolean));

  const entradas = CATALOGO.map((c) => {
    const m = c.titulo.match(/\(([^)]*)\)\s*$/);
    return {
      c,
      lingua: normalizar(m ? m[1] : ''),
      base: normalizar(c.titulo.replace(/\s*\([^)]*\)\s*$/, '')),
    };
  });
  for (const e of entradas) {
    e.baseUnica = entradas.filter((x) => x.base === e.base).length === 1;
  }

  // Fase 1: fragmento específico (título + língua) contíguo; o mais longo ganha.
  let melhor = null;
  let melhorScore = -1;
  let empate = false;
  for (const e of entradas) {
    const fragmentos = new Set(e.c.match.map(normalizar));
    for (const alias of ALIASES_LINGUA[e.lingua] || []) {
      fragmentos.add(`${e.base} ${alias}`);
    }
    for (const f of fragmentos) {
      if (!f || f === e.base) continue; // genérico tratado na fase 3
      const ultimo = f.split(' ').pop();
      if (CODIGOS_CURTOS.has(ultimo) && !tokensOriginais.has(ultimo.toUpperCase())) {
        continue; // "de" minúsculo é preposição, não alemão
      }
      if (!p.includes(` ${f} `)) continue;
      if (f.length > melhorScore) {
        melhor = e.c; melhorScore = f.length; empate = false;
      } else if (f.length === melhorScore && melhor !== e.c) {
        empate = true;
      }
    }
  }
  if (melhor) return empate ? null : melhor;

  // Fase 2: título presente + nome da língua em qualquer posição.
  const fase2 = entradas.filter((e) =>
    p.includes(` ${e.base} `) &&
    (ALIASES_LINGUA[e.lingua] || []).some((a) => ALIASES_LONGOS.has(a) && tokens.has(a)));
  if (fase2.length === 1) return fase2[0].c;
  if (fase2.length > 1) return null; // ambíguo: não entregar ficheiro errado

  // Fase 3: só o título genérico — omissão PT, ou título que só existe numa língua.
  const fase3 = entradas.filter((e) =>
    p.includes(` ${e.base} `) && (e.baseUnica || e.lingua === 'pt'));
  if (fase3.length === 1) return fase3[0].c;
  return null;
}


const CABECALHOS_ASSINATURA = [
  'paypal-auth-algo', 'paypal-cert-url', 'paypal-transmission-id',
  'paypal-transmission-sig', 'paypal-transmission-time',
];

function configuracaoPayPalValida(env) {
  return (env.PAYPAL_ENV === 'live' || env.PAYPAL_ENV === 'sandbox') &&
    Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET && env.PAYPAL_WEBHOOK_ID);
}

async function verificarAssinaturaPayPal(request, rawBody, env) {
  if (env.PAYPAL_ENV !== 'live' && env.PAYPAL_ENV !== 'sandbox') {
    return { ok: false, estado: 'paypal_env_invalido', http: 503 };
  }
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET || !env.PAYPAL_WEBHOOK_ID) {
    return { ok: false, estado: 'credenciais_em_falta', http: 503 };
  }
  if (CABECALHOS_ASSINATURA.some((h) => !request.headers.get(h))) {
    return { ok: false, estado: 'cabecalhos_assinatura_em_falta', http: 401 };
  }
  const base = env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  try {
    const tokRes = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        authorization: 'Basic ' + btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`),
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (!tokRes.ok) return { ok: false, estado: 'token_falhou' };
    const tok = await tokRes.json();
    const verRes = await fetch(`${base}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        auth_algo: request.headers.get('paypal-auth-algo'),
        cert_url: request.headers.get('paypal-cert-url'),
        transmission_id: request.headers.get('paypal-transmission-id'),
        transmission_sig: request.headers.get('paypal-transmission-sig'),
        transmission_time: request.headers.get('paypal-transmission-time'),
        webhook_id: env.PAYPAL_WEBHOOK_ID,
        webhook_event: JSON.parse(rawBody),
      }),
    });
    if (!verRes.ok) return { ok: false, estado: 'verificacao_falhou' };
    const ver = await verRes.json();
    return { ok: ver.verification_status === 'SUCCESS', estado: ver.verification_status || 'desconhecido' };
  } catch (e) {
    return { ok: false, estado: 'erro_verificacao' };
  }
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS paypal_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT,
      resource_id TEXT,
      resource_status TEXT,
      received_at TEXT NOT NULL,
      raw_json TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS vendas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT NOT NULL UNIQUE,
      event_id TEXT UNIQUE,
      event_type TEXT,
      status TEXT,
      buyer_name TEXT,
      buyer_email TEXT,
      product TEXT,
      amount TEXT,
      currency TEXT,
      paypal_created_at TEXT,
      received_at TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'pendente',
      commission_amount TEXT,
      commission_status TEXT NOT NULL DEFAULT 'por_definir'
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS entregas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT NOT NULL UNIQUE,
      buyer_email TEXT,
      product TEXT,
      titulo TEXT,
      dropbox_path TEXT,
      delivery_link TEXT,
      status TEXT NOT NULL DEFAULT 'pendente',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sent_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS alertas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chave TEXT NOT NULL UNIQUE,
      tipo TEXT NOT NULL,
      transaction_id TEXT,
      detalhe TEXT,
      occurrences INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      resolved_at TEXT
    )`),

    db.prepare(`CREATE TABLE IF NOT EXISTS autores (
      id TEXT PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      pais TEXT, bio TEXT, tipo_autor TEXT
        CHECK (tipo_autor IS NULL OR tipo_autor IN ('particular','eni','empresa')),
      nome_fiscal TEXT, nif TEXT, tipo_confirmado_at TEXT,
      periodo_pagamento TEXT
        CHECK (periodo_pagamento IS NULL OR periodo_pagamento IN
          ('diario','quinzenal','mensal','trimestral','anual')),
      paypal_email TEXT, pagamento_automatico_ativo INTEGER NOT NULL DEFAULT 1,
      proximo_pagamento_at TEXT, ultimo_pagamento_at TEXT,
      pagamento_configurado_at TEXT,
      estado TEXT NOT NULL DEFAULT 'pendente'
        CHECK (estado IN ('pendente','aprovado','rejeitado','suspenso')),
      consentimento_at TEXT NOT NULL, notas_admin TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, decidido_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autor_candidaturas (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      titulo_obra TEXT NOT NULL, tipo TEXT, lingua TEXT, sinopse TEXT,
      estado TEXT NOT NULL DEFAULT 'pendente'
        CHECK (estado IN ('pendente','aprovada','rejeitada')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS livros_autores (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      sku TEXT, titulo TEXT NOT NULL UNIQUE,
      percentagem_autor REAL NOT NULL DEFAULT 80,
      percentagem_divindade REAL NOT NULL DEFAULT 20,
      base_calculo TEXT NOT NULL DEFAULT 'preco_sem_iva',
      estado TEXT NOT NULL DEFAULT 'ativo' CHECK (estado IN ('ativo','inativo')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS comissoes (
      id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL UNIQUE,
      autor_id TEXT NOT NULL REFERENCES autores(id), livro_id TEXT,
      titulo TEXT, moeda TEXT NOT NULL DEFAULT 'EUR',
      preco_total REAL NOT NULL, taxa_iva REAL, valor_iva REAL,
      preco_sem_iva REAL, valor_autor REAL, valor_divindade REAL,
      tipo_autor TEXT, responsabilidade_iva TEXT,
      iva_retido_divindade REAL, iva_a_entregar_autor REAL,
      valor_a_transferir_autor REAL,
      percentagem_autor REAL NOT NULL DEFAULT 80,
      percentagem_divindade REAL NOT NULL DEFAULT 20,
      estado TEXT NOT NULL DEFAULT 'pendente'
        CHECK (estado IN ('pendente','por_definir_iva','paga','reembolsada','anulada')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, paga_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autor_tokens (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL,
      expira_at TEXT NOT NULL, revogado_at TEXT, ultimo_uso_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS dropbox_ligacoes (
      autor_id TEXT PRIMARY KEY REFERENCES autores(id),
      estado TEXT NOT NULL DEFAULT 'desligado'
        CHECK (estado IN ('ligado','desligado','erro')),
      dropbox_account_id TEXT, scopes TEXT, refresh_token_cifrado TEXT,
      ligado_at TEXT, desligado_at TEXT, updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS dropbox_oauth_estados (
      estado_hash TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      expira_at TEXT NOT NULL, usado_at TEXT, created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autor_livros_submissoes (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      titulo TEXT NOT NULL, sku TEXT, descricao TEXT, categoria TEXT,
      lingua TEXT, faixa_etaria TEXT, preco REAL, moeda TEXT NOT NULL DEFAULT 'EUR',
      capa_dropbox_path TEXT, pdf_dropbox_path TEXT,
      pdf_file_id TEXT, pdf_rev TEXT, pdf_tamanho INTEGER,
      estado TEXT NOT NULL DEFAULT 'rascunho'
        CHECK (estado IN ('rascunho','submetido','em_analise','correcoes',
          'aprovado','publicado','rejeitado','retirado')),
      notas_admin TEXT, contrato_versao TEXT, contrato_aceite_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, publicado_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidaturas_rate (
      chave TEXT NOT NULL, janela TEXT NOT NULL,
      contagem INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
      PRIMARY KEY (chave, janela)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_autores_estado ON autores(estado, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_submissoes_estado ON autor_livros_submissoes(estado, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_submissoes_autor ON autor_livros_submissoes(autor_id, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_comissoes_autor_estado ON comissoes(autor_id, estado, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_status_created
      ON entregas(status, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_vendas_received
      ON vendas(received_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_alertas_resolved
      ON alertas(resolved_at, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_vendas_moeda_received
      ON vendas(currency, received_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_comissoes_titulo
      ON comissoes(titulo, created_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_livros_autores_autor
      ON livros_autores(autor_id, estado)`),

    db.prepare(`CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT, referencia TEXT UNIQUE NOT NULL,
      empresa TEXT NOT NULL CHECK (empresa IN ('consultoria','energia','corporation','divindade')),
      nome TEXT NOT NULL, empresa_cliente TEXT, email TEXT NOT NULL, telefone TEXT,
      servico TEXT, dimensao_empresa TEXT, mensagem TEXT, origem TEXT,
      estado TEXT NOT NULL DEFAULT 'novo' CHECK (estado IN ('novo','contactado','em_analise','proposta_enviada','ganho','perdido')),
      responsavel TEXT, proximo_seguimento TEXT, consentimento_em TEXT NOT NULL,
      criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS leads_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id INTEGER NOT NULL REFERENCES leads(id),
      estado_anterior TEXT, estado_novo TEXT NOT NULL, nota TEXT, autor TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_tokens (
      id TEXT PRIMARY KEY, ator TEXT NOT NULL, papel TEXT NOT NULL, empresas_json TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE, criado_em TEXT NOT NULL, expira_at TEXT NOT NULL,
      revogado_at TEXT, ultimo_uso_at TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ator TEXT, papel TEXT, acao TEXT NOT NULL,
      alvo TEXT, ip_hash TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS notificacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, destinatario TEXT,
      assunto TEXT, mensagem TEXT, referencia TEXT, estado TEXT NOT NULL DEFAULT 'pendente',
      tentativas INTEGER NOT NULL DEFAULT 0, ultimo_erro TEXT, proxima_tentativa_at TEXT,
      criado_em TEXT NOT NULL, enviada_em TEXT)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_empresa_estado ON leads(empresa,estado,criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_leads_seguimento ON leads(proximo_seguimento)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_notificacoes_estado ON notificacoes(estado,proxima_tentativa_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_titulo
      ON entregas(titulo, created_at)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contratos_autores (
      versao TEXT PRIMARY KEY, titulo TEXT NOT NULL, texto_hash TEXT NOT NULL,
      texto_tamanho INTEGER NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'rascunho' CHECK (estado IN ('rascunho','ativo','retirado')),
      criado_em TEXT NOT NULL, ativado_em TEXT, retirado_em TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autor_contrato_aceites (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      versao TEXT NOT NULL, texto_hash TEXT NOT NULL, aceite_em TEXT NOT NULL,
      ip_hash TEXT, UNIQUE(autor_id, versao))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS comissoes_pagamentos (
      id TEXT PRIMARY KEY, autor_id TEXT NOT NULL REFERENCES autores(id),
      referencia TEXT NOT NULL UNIQUE, moeda TEXT NOT NULL DEFAULT 'EUR',
      total_autor REAL NOT NULL, total_sem_iva_autor REAL,
      total_iva_autor REAL, total_iva_retido_divindade REAL,
      total_transferencia REAL, n_comissoes INTEGER NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'registado' CHECK (estado IN ('registado','pago','anulado')),
      metodo TEXT, referencia_externa TEXT, notas TEXT,
      origem TEXT NOT NULL DEFAULT 'manual', periodo_pagamento TEXT,
      periodo_fim TEXT, paypal_email_snapshot TEXT, paypal_batch_id TEXT,
      paypal_item_id TEXT, paypal_status TEXT, idempotency_key TEXT UNIQUE,
      tentativas INTEGER NOT NULL DEFAULT 0, ultimo_erro TEXT,
      proxima_tentativa_at TEXT,
      criado_em TEXT NOT NULL, pago_em TEXT, anulado_em TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS dropbox_partilhas (
      titulo TEXT PRIMARY KEY, dropbox_path TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'em_falta' CHECK (estado IN ('em_falta','criado','verificado','erro')),
      shared_link TEXT, ultimo_erro TEXT, criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL, verificado_em TEXT)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_aceites_autor ON autor_contrato_aceites(autor_id, aceite_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_pagamentos_autor ON comissoes_pagamentos(autor_id, estado, criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_partilhas_estado ON dropbox_partilhas(estado, titulo)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS entregas_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_id TEXT NOT NULL,
      evento TEXT NOT NULL, detalhe TEXT, ator TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autores_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, autor_id TEXT NOT NULL,
      estado_anterior TEXT, estado_novo TEXT NOT NULL, nota TEXT, ator TEXT,
      criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contratos_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, versao TEXT NOT NULL,
      evento TEXT NOT NULL, detalhe TEXT, ator TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_contratos_hist ON contratos_historico(versao, criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_hist_tx ON entregas_historico(transaction_id, criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_autores_hist ON autores_historico(autor_id, criado_em)`),
  ]);

  const cols = await db.prepare(`PRAGMA table_info(entregas)`).all();
  if (!(cols.results || []).some(c => c.name === 'next_attempt_at')) {
    await db.prepare(`ALTER TABLE entregas ADD COLUMN next_attempt_at TEXT`).run();
  }
  for (const [col, tipo] of [['reenvios','INTEGER NOT NULL DEFAULT 0'],
      ['idempotency_key','TEXT'], ['cancelado_em','TEXT']]) {
    if (!(cols.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE entregas ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  const colsContratos = await db.prepare(`PRAGMA table_info(contratos_autores)`).all();
  for (const [col, tipo] of [['url_texto','TEXT'], ['revisao_referencia','TEXT'],
      ['revisao_em','TEXT'], ['avisos_json','TEXT']]) {
    if (!(colsContratos.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE contratos_autores ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  const colsAceites = await db.prepare(`PRAGMA table_info(autor_contrato_aceites)`).all();
  if (!(colsAceites.results || []).some(c => c.name === 'metodo')) {
    await db.prepare(`ALTER TABLE autor_contrato_aceites ADD COLUMN metodo TEXT`).run();
  }
  const colsCom = await db.prepare(`PRAGMA table_info(comissoes)`).all();
  if (!(colsCom.results || []).some(c => c.name === 'pagamento_id')) {
    await db.prepare(`ALTER TABLE comissoes ADD COLUMN pagamento_id TEXT`).run();
  }
  // v18: tipos de autor + snapshot IVA (migracao aditiva, sem apagar dados).
  const colsAutores = await db.prepare(`PRAGMA table_info(autores)`).all();
  for (const [col, tipo] of [['tipo_autor','TEXT'], ['nome_fiscal','TEXT'],
      ['nif','TEXT'], ['tipo_confirmado_at','TEXT']]) {
    if (!(colsAutores.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE autores ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  for (const [col, tipo] of [['tipo_autor','TEXT'], ['responsabilidade_iva','TEXT'],
      ['iva_retido_divindade','REAL'], ['iva_a_entregar_autor','REAL'],
      ['valor_a_transferir_autor','REAL']]) {
    if (!(colsCom.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE comissoes ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  const colsPag = await db.prepare(`PRAGMA table_info(comissoes_pagamentos)`).all();
  for (const [col, tipo] of [['total_sem_iva_autor','REAL'], ['total_iva_autor','REAL'],
      ['total_iva_retido_divindade','REAL'], ['total_transferencia','REAL'],
      // v19 pagamento automatico (migracao aditiva)
      ['origem',"TEXT NOT NULL DEFAULT 'manual'"], ['periodo_pagamento','TEXT'],
      ['periodo_fim','TEXT'], ['paypal_email_snapshot','TEXT'],
      ['paypal_batch_id','TEXT'], ['paypal_item_id','TEXT'],
      ['paypal_status','TEXT'], ['idempotency_key','TEXT'],
      ['tentativas','INTEGER NOT NULL DEFAULT 0'], ['ultimo_erro','TEXT'],
      ['proxima_tentativa_at','TEXT']]) {
    if (!(colsPag.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE comissoes_pagamentos ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  // v19: periodo/email PayPal do autor (migracao aditiva, sem apagar dados).
  for (const [col, tipo] of [['periodo_pagamento','TEXT'], ['paypal_email','TEXT'],
      ['pagamento_automatico_ativo','INTEGER NOT NULL DEFAULT 1'],
      ['proximo_pagamento_at','TEXT'], ['ultimo_pagamento_at','TEXT'],
      ['pagamento_configurado_at','TEXT']]) {
    if (!(colsAutores.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE autores ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  await db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_pagamentos_idempotency
    ON comissoes_pagamentos(idempotency_key) WHERE idempotency_key IS NOT NULL`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_autores_proximo_pagamento
    ON autores(estado, pagamento_automatico_ativo, proximo_pagamento_at)`).run();
}

function extract(body) {
  const r = body?.resource || {};
  const pu = Array.isArray(r.purchase_units) ? r.purchase_units[0] || {} : {};
  const item = Array.isArray(pu.items) ? pu.items[0] || {} : {};
  const payer = r.payer || body?.payer || {};
  const payerName = payer.name
    ? [payer.name.given_name, payer.name.surname].filter(Boolean).join(' ') || null
    : null;
  return {
    eventId: body?.id || null,
    eventType: body?.event_type || null,
    resourceId: r.id || null,
    status: r.status || null,
    buyerName: payerName,
    buyerEmail: payer.email_address || r.payer_email || null,
    product: r.custom_id || r.invoice_id || r.description || item.name || pu.description || pu.custom_id || null,
    amount: r.amount?.value ?? r.amount?.total ?? pu.amount?.value ?? null,
    currency: r.amount?.currency_code || r.amount?.currency || pu.amount?.currency_code || null,
    taxAmount: r.amount?.details?.tax ?? pu.amount?.breakdown?.tax_total?.value ?? null,
    createdAt: r.create_time || body?.create_time || null,
  };
}



// ---- Autores fase 1 (2026-12-27) ----
// Regra Hugo: comissao sobre preco SEM IVA. Divisao 80% autor / 20% DIVINDADE.
// Taxa IVA nao e assumida: vem do evento PayPal (taxa/valor) ou de
// env.TAXA_IVA_PADRAO definida por Hugo; sem isso fica por_definir_iva.
const arred2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// ---- v18: tipos de autor e responsabilidade pelo IVA (decisao Hugo) ----
// particular: DIVINDADE retem o IVA da venda e entrega-o ao Estado;
//   autor recebe 80% do preco sem IVA.
// eni/empresa: autor recebe 80% sem IVA + TODO o IVA da venda e e ele
//   quem entrega esse IVA ao Estado; DIVINDADE fica com 20% sem IVA.
// Assim a divisao 80/20 sem IVA nao muda; muda quem detem/entrega o IVA.
// NOTA FISCAL por confirmar na revisao juridica/fiscal: IVA sobre a
// comissao da DIVINDADE, faturas/recibos de cada parte, retencoes e
// regime do autor (isencao art. 53 etc.) nao sao assumidos aqui.
const TIPOS_AUTOR = ['particular', 'eni', 'empresa'];
function normalizarTipoAutor(v) {
  const t = String(v || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, '_');
  if (t === 'particular') return 'particular';
  if (['eni', 'empresario_em_nome_individual', 'empresario_individual'].includes(t)) return 'eni';
  if (t === 'empresa') return 'empresa';
  return null;
}
function responsabilidadeIva(tipoAutor) {
  const t = normalizarTipoAutor(tipoAutor);
  if (t === 'particular') return 'divindade';
  if (t === 'eni' || t === 'empresa') return 'autor';
  return null;
}
function rotuloTipoAutor(tipoAutor) {
  return { particular: 'Particular', eni: 'ENI (empresário em nome individual)',
    empresa: 'Empresa' }[normalizarTipoAutor(tipoAutor)] || 'Tipo por indicar';
}
function explicacaoIvaAutor(tipoAutor) {
  const t = normalizarTipoAutor(tipoAutor);
  if (t === 'particular') return 'A DIVINDADE retém o IVA da venda e entrega-o ao Estado. Recebe 80% do preço sem IVA.';
  if (t === 'eni' || t === 'empresa') return 'Recebe a sua parte com o IVA da venda incluído e é o autor quem entrega esse IVA ao Estado. A DIVINDADE fica com a comissão de 20% sobre o preço sem IVA.';
  return 'Tipo de autor por indicar: complete o tipo fiscal para o dashboard calcular quem entrega o IVA.';
}
function mascararNif(nif) {
  const v = String(nif || '').trim();
  if (!v) return null;
  return v.length <= 4 ? '****' : '*'.repeat(v.length - 4) + v.slice(-4);
}
function nifPtValido(nif) {
  const v = String(nif || '').replace(/\s/g, '');
  if (!/^\d{9}$/.test(v)) return false;
  let soma = 0;
  for (let i = 0; i < 8; i++) soma += Number(v[i]) * (9 - i);
  let controlo = 11 - (soma % 11);
  if (controlo >= 10) controlo = 0;
  return controlo === Number(v[8]);
}
// Dados fiscais do registo inicial / alteracao no painel.
// ENI/empresa: nome fiscal + NIF obrigatorios (para fatura/pagamento).
// Particular: NIF opcional nesta fase (nao recolher sem necessidade).
function validarDadosFiscaisAutor(b, pais) {
  const tipo = normalizarTipoAutor(b?.tipo_autor);
  if (!tipo) return { ok: false, erro: 'tipo_autor_invalido' };
  if (b?.confirmacao_tipo_autor !== true) {
    return { ok: false, erro: 'confirmacao_tipo_autor_em_falta' };
  }
  const nomeFiscal = String(b?.nome_fiscal || '').trim().slice(0, 160) || null;
  const nif = String(b?.nif || '').trim().toUpperCase().replace(/\s/g, '').slice(0, 20) || null;
  if (tipo !== 'particular') {
    if (!nomeFiscal || nomeFiscal.length < 2) return { ok: false, erro: 'nome_fiscal_em_falta' };
    if (!nif) return { ok: false, erro: 'nif_em_falta' };
    const paisNorm = String(pais || '').trim().toLowerCase();
    const parecePt = !paisNorm || ['portugal', 'pt', 'portuguesa'].includes(paisNorm);
    if (parecePt && /^\d+$/.test(nif) && !nifPtValido(nif)) {
      return { ok: false, erro: 'nif_invalido' };
    }
    if (!/^[A-Z0-9][A-Z0-9.-]{4,19}$/.test(nif)) return { ok: false, erro: 'nif_invalido' };
  } else if (nif && !/^[A-Z0-9][A-Z0-9.-]{4,19}$/.test(nif)) {
    return { ok: false, erro: 'nif_invalido' };
  }
  return { ok: true, dados: { tipo_autor: tipo, nome_fiscal: nomeFiscal, nif } };
}
function calcularComissao(precoTotal, taxaIva, valorIvaExplicito, tipoAutor) {
  const total = Number(precoTotal);
  if (!Number.isFinite(total) || total <= 0) return null;
  const tipo = normalizarTipoAutor(tipoAutor);
  const resp = responsabilidadeIva(tipo);
  let iva = null, taxa = null;
  if (valorIvaExplicito != null && Number.isFinite(Number(valorIvaExplicito))) {
    iva = arred2(valorIvaExplicito);
  } else if (taxaIva != null && Number.isFinite(Number(taxaIva)) && Number(taxaIva) >= 0) {
    taxa = Number(taxaIva);
    iva = arred2(total - total / (1 + taxa));
  }
  if (iva == null || iva < 0 || iva >= total) {
    return { preco_total: arred2(total), taxa_iva: taxa, valor_iva: null,
      preco_sem_iva: null, valor_autor: null, valor_divindade: null,
      tipo_autor: tipo, responsabilidade_iva: resp,
      iva_retido_divindade: null, iva_a_entregar_autor: null,
      valor_a_transferir_autor: null, estado: 'por_definir_iva' };
  }
  const semIva = arred2(total - iva);
  const autor = arred2(semIva * 0.80);
  const divindade = arred2(semIva - autor);
  // Quem detem o IVA da venda ate o entregar ao Estado:
  const ivaDivindade = resp === 'divindade' ? iva : (resp === 'autor' ? 0 : null);
  const ivaAutor = resp === 'autor' ? iva : (resp === 'divindade' ? 0 : null);
  return { preco_total: arred2(total), taxa_iva: taxa, valor_iva: iva,
    preco_sem_iva: semIva, valor_autor: autor, valor_divindade: divindade,
    tipo_autor: tipo, responsabilidade_iva: resp,
    iva_retido_divindade: ivaDivindade, iva_a_entregar_autor: ivaAutor,
    valor_a_transferir_autor: ivaAutor == null ? null : arred2(autor + ivaAutor),
    estado: 'pendente' };
}

// ---- v19: pagamento automatico, periodo escolhido pelo autor ----
// Periodo rolante a partir do registo/alteracao/ultima data devida:
// diario +1 dia, quinzenal +15 dias, mensal +1 mes, trimestral +3 meses,
// anual +1 ano (mesmo dia do mes, limitado ao ultimo dia quando preciso).
const PERIODOS_PAGAMENTO = ['diario', 'quinzenal', 'mensal', 'trimestral', 'anual'];
function normalizarPeriodoPagamento(v) {
  const t = String(v || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, '_');
  if (PERIODOS_PAGAMENTO.includes(t)) return t;
  if (['dia', 'diaria', 'todos_os_dias'].includes(t)) return 'diario';
  if (['15_dias', 'quinzena', 'bimensal'].includes(t)) return 'quinzenal';
  if (['mes', 'mensalmente'].includes(t)) return 'mensal';
  if (['trimestre', 'trimestralmente'].includes(t)) return 'trimestral';
  if (['ano', 'anualmente'].includes(t)) return 'anual';
  return null;
}
function rotuloPeriodoPagamento(periodo) {
  return { diario: 'Diário', quinzenal: 'Quinzenal (15 dias)', mensal: 'Mensal',
    trimestral: 'Trimestral', anual: 'Anual' }[normalizarPeriodoPagamento(periodo)]
    || 'Período por escolher';
}
function somarMesesUtc(data, meses) {
  const d = new Date(data.getTime());
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimoDia = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimoDia));
  return d;
}
function proximaDataPagamento(periodo, desdeIso) {
  const p = normalizarPeriodoPagamento(periodo);
  const desde = new Date(desdeIso || Date.now());
  if (!p || Number.isNaN(desde.getTime())) return null;
  let d;
  if (p === 'diario') d = new Date(desde.getTime() + 86400000);
  else if (p === 'quinzenal') d = new Date(desde.getTime() + 15 * 86400000);
  else if (p === 'mensal') d = somarMesesUtc(desde, 1);
  else if (p === 'trimestral') d = somarMesesUtc(desde, 3);
  else d = somarMesesUtc(desde, 12);
  return d.toISOString();
}
// Email PayPal de destino: nao e ligacao OAuth nem senha; e o endereco da
// conta PayPal que recebe o Payout (recipient_type=EMAIL). Confirmacao
// explicita obrigatoria para reduzir pagamentos para o email errado.
function validarPagamentoAutomatico(b) {
  const periodo = normalizarPeriodoPagamento(b?.periodo_pagamento);
  if (!periodo) return { ok: false, erro: 'periodo_pagamento_invalido' };
  const paypalEmail = String(b?.paypal_email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(paypalEmail) || paypalEmail.length > 254) {
    return { ok: false, erro: 'paypal_email_invalido' };
  }
  if (b?.confirmacao_paypal !== true) {
    return { ok: false, erro: 'confirmacao_paypal_em_falta' };
  }
  return { ok: true, dados: { periodo_pagamento: periodo, paypal_email: paypalEmail } };
}
function resumoPagamentoAutomatico(autor, env) {
  const periodo = normalizarPeriodoPagamento(autor?.periodo_pagamento);
  return {
    periodo_pagamento: periodo,
    periodo_rotulo: rotuloPeriodoPagamento(periodo),
    paypal_email: autor?.paypal_email || null,
    paypal_email_mascarado: autor?.paypal_email ? mascararEmail(autor.paypal_email) : null,
    ativo: autor?.pagamento_automatico_ativo == null
      ? Boolean(periodo && autor?.paypal_email)
      : Number(autor.pagamento_automatico_ativo) !== 0,
    configurado: Boolean(periodo && autor?.paypal_email),
    proximo_pagamento_at: autor?.proximo_pagamento_at || null,
    ultimo_pagamento_at: autor?.ultimo_pagamento_at || null,
    minimo: Number(env?.COMISSOES_PAGAMENTO_MINIMO || 0) || 0,
    hold_dias: Math.max(0, Number(env?.COMISSOES_PAGAMENTO_HOLD_DIAS || 0) || 0),
    motor_ativo: env?.PAGAMENTOS_AUTOMATICOS_AUTORES === 'true'
      && env?.PAYPAL_PAYOUTS_ATIVO === 'true',
  };
}

function validarCandidatura(b) {
  const nome = String(b?.nome || '').trim();
  const email = String(b?.email || '').trim().toLowerCase();
  const titulo = String(b?.titulo_obra || '').trim();
  if (b?.website) return { ok: false, erro: 'spam' }; // honeypot
  if (nome.length < 2 || nome.length > 120) return { ok: false, erro: 'nome_invalido' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return { ok: false, erro: 'email_invalido' };
  if (titulo.length < 2 || titulo.length > 200) return { ok: false, erro: 'titulo_obra_invalido' };
  if (b?.consentimento !== true) return { ok: false, erro: 'consentimento_em_falta' };
  const lim = (v, n) => String(v || '').trim().slice(0, n) || null;
  const pais = lim(b.pais, 80);
  const fiscal = validarDadosFiscaisAutor(b, pais);
  if (!fiscal.ok) return fiscal;
  const pagamento = validarPagamentoAutomatico(b);
  if (!pagamento.ok) return pagamento;
  return { ok: true, dados: { nome, email, titulo_obra: titulo,
    pais, bio: lim(b.bio, 1000), tipo: lim(b.tipo, 80),
    lingua: lim(b.lingua, 40), sinopse: lim(b.sinopse, 2000),
    ...fiscal.dados, ...pagamento.dados } };
}
async function registarComissaoSeAplicavel(env, x, tituloCatalogo, agoraIso) {
  if (!tituloCatalogo || x.amount == null) return null;
  const livro = await env.DB.prepare(
    `SELECT l.id, l.autor_id, l.titulo, a.tipo_autor FROM livros_autores l
       JOIN autores a ON a.id = l.autor_id
      WHERE l.titulo = ? AND l.estado = 'ativo' AND a.estado = 'aprovado' LIMIT 1`
  ).bind(tituloCatalogo).first();
  if (!livro) return null;
  const taxa = env.TAXA_IVA_PADRAO != null ? Number(env.TAXA_IVA_PADRAO) : null;
  const c = calcularComissao(x.amount, taxa, x.taxAmount, livro.tipo_autor);
  if (!c) return null;
  const ins = await env.DB.prepare(
    `INSERT OR IGNORE INTO comissoes
       (id, transaction_id, autor_id, livro_id, titulo, moeda, preco_total,
        taxa_iva, valor_iva, preco_sem_iva, valor_autor, valor_divindade,
        tipo_autor, responsabilidade_iva, iva_retido_divindade,
        iva_a_entregar_autor, valor_a_transferir_autor,
        estado, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), x.resourceId, livro.autor_id, livro.id, livro.titulo,
    x.currency || 'EUR', c.preco_total, c.taxa_iva, c.valor_iva, c.preco_sem_iva,
    c.valor_autor, c.valor_divindade, c.tipo_autor, c.responsabilidade_iva,
    c.iva_retido_divindade, c.iva_a_entregar_autor, c.valor_a_transferir_autor,
    c.estado, agoraIso, agoraIso).run();
  if ((ins.meta?.changes ?? 0) > 0 && c.valor_autor != null) {
    await env.DB.prepare(
      `UPDATE vendas SET commission_amount = ?, commission_status = 'calculada'
        WHERE transaction_id = ?`
    ).bind(String(c.valor_autor), x.resourceId).run();
  }
  return c.estado;
}

// ---- Autores fase 2: Dropbox, submissao/publicacao, paineis ----
// Nada disto abre sozinho: autor precisa de token emitido pelo admin e
// estado 'aprovado'; Dropbox OAuth precisa de segredos no Cloudflare.
function validarCaminhoDropbox(caminho, extensoes) {
  const c = String(caminho || '').trim();
  if (!c.startsWith('/') || c.length < 5 || c.length > 500) return false;
  if (c.includes('..') || c.includes('\\') || /[\u0000-\u001f]/.test(c)) return false;
  const ext = c.toLowerCase().split('.').pop();
  return extensoes.includes(ext);
}
function validarSubmissaoLivro(b) {
  const titulo = String(b?.titulo || '').trim();
  if (titulo.length < 2 || titulo.length > 200) return { ok: false, erro: 'titulo_invalido' };
  const preco = b?.preco == null ? null : Number(b.preco);
  if (preco != null && (!Number.isFinite(preco) || preco <= 0 || preco > 1000)) {
    return { ok: false, erro: 'preco_invalido' };
  }
  const pdf = b?.pdf_dropbox_path ? String(b.pdf_dropbox_path).trim() : null;
  if (pdf && !validarCaminhoDropbox(pdf, ['pdf', 'zip'])) return { ok: false, erro: 'pdf_dropbox_path_invalido' };
  const capa = b?.capa_dropbox_path ? String(b.capa_dropbox_path).trim() : null;
  if (capa && !validarCaminhoDropbox(capa, ['jpg', 'jpeg', 'png', 'webp'])) {
    return { ok: false, erro: 'capa_dropbox_path_invalido' };
  }
  const lim = (v, n) => String(v || '').trim().slice(0, n) || null;
  return { ok: true, dados: {
    titulo, sku: lim(b.sku, 80), descricao: lim(b.descricao, 3000),
    categoria: lim(b.categoria, 80), lingua: lim(b.lingua, 40),
    faixa_etaria: lim(b.faixa_etaria, 40), preco,
    moeda: /^[A-Z]{3}$/.test(String(b.moeda || 'EUR')) ? String(b.moeda || 'EUR') : 'EUR',
    capa_dropbox_path: capa, pdf_dropbox_path: pdf,
    pdf_file_id: lim(b.pdf_file_id, 200), pdf_rev: lim(b.pdf_rev, 100),
    pdf_tamanho: Number.isFinite(Number(b.pdf_tamanho)) && Number(b.pdf_tamanho) > 0
      ? Math.floor(Number(b.pdf_tamanho)) : null,
  } };
}
// Maquina de estados da submissao (admin + autor a submeter).
const TRANSICOES_SUBMISSAO = {
  rascunho: ['submetido'],
  submetido: ['em_analise', 'correcoes', 'rejeitado'],
  em_analise: ['correcoes', 'aprovado', 'rejeitado'],
  correcoes: ['submetido', 'rejeitado'],
  aprovado: ['publicado', 'correcoes', 'rejeitado'],
  publicado: ['retirado'],
  retirado: ['aprovado'],
  rejeitado: [],
};
function transicaoSubmissaoValida(de, para) {
  return (TRANSICOES_SUBMISSAO[de] || []).includes(para);
}
async function sha256Hex(texto) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function gerarSegredoAleatorio(prefixo) {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return prefixo + b64;
}
const b64ParaBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const bytesParaB64 = (bytes) => btoa(String.fromCharCode(...bytes));
async function chaveAes(chaveB64) {
  const raw = b64ParaBytes(String(chaveB64 || ''));
  if (raw.length !== 32) throw new Error('chave_invalida');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
// Refresh token Dropbox nunca em claro na D1: AES-GCM com chave do Cloudflare.
async function cifrarTexto(texto, chaveB64) {
  const chave = await chaveAes(chaveB64);
  const iv = new Uint8Array(12); crypto.getRandomValues(iv);
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, chave, new TextEncoder().encode(texto));
  return bytesParaB64(iv) + ':' + bytesParaB64(new Uint8Array(cifrado));
}
async function decifrarTexto(pacote, chaveB64) {
  const [ivB64, dadosB64] = String(pacote || '').split(':');
  if (!ivB64 || !dadosB64) throw new Error('pacote_invalido');
  const chave = await chaveAes(chaveB64);
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ParaBytes(ivB64) }, chave, b64ParaBytes(dadosB64));
  return new TextDecoder().decode(claro);
}
function dropboxConfigurado(env) {
  return Boolean(env.DROPBOX_APP_KEY && env.DROPBOX_APP_SECRET
    && env.DROPBOX_REDIRECT_URI && env.TOKEN_ENCRYPTION_KEY);
}

// ---- v10: rate-limit candidaturas + CORS do formulario ----
const ORIGENS_FORMULARIO = new Set(['https://ho1986-collab.github.io']);
function cabecalhosCors(request) {
  const origem = request.headers.get('origin') || '';
  if (!ORIGENS_FORMULARIO.has(origem)) return {};
  return {
    'access-control-allow-origin': origem,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    'vary': 'Origin',
  };
}
async function chaveRate(env, tipo, valor) {
  const enc = new TextEncoder();
  const pepper = env.ADMIN_TOKEN || 'divindade-candidatura';
  const chave = await crypto.subtle.importKey('raw', enc.encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', chave, enc.encode(tipo + ':' + valor));
  return tipo + ':' + [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Incrementa e devolve true se dentro do limite. Janela fixa (hora/dia UTC).
async function consumirRate(db, chave, janela, limite, agoraIso) {
  const ins = await db.prepare(
    `/*rate_upsert*/ INSERT INTO candidaturas_rate (chave, janela, contagem, updated_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(chave, janela) DO UPDATE SET contagem = contagem + 1, updated_at = excluded.updated_at
       RETURNING contagem`
  ).bind(chave, janela, agoraIso).first();
  return (ins?.contagem ?? 1) <= limite;
}
function janelaRate(agora, tipo) {
  const iso = agora.toISOString();
  return tipo === 'hora' ? iso.slice(0, 13) : iso.slice(0, 10);
}

function periodoVendas(param) {
  const p = String(param || '30');
  if (p === 'todos') return { rotulo: 'todos', desde: '1970-01-01T00:00:00.000Z' };
  if (!['7', '30', '90', '365'].includes(p)) return null;
  return { rotulo: p, desde: new Date(Date.now() - Number(p) * 86400000).toISOString() };
}
function escaparCsv(valor) {
  let v = String(valor ?? '');
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // anti formula-injection
  return '"' + v.replace(/"/g, '""') + '"';
}

export { calcularComissao, validarCandidatura, validarCaminhoDropbox,
  validarSubmissaoLivro, transicaoSubmissaoValida, cifrarTexto, decifrarTexto,
  sha256Hex, dropboxConfigurado, cabecalhosCors, janelaRate, periodoVendas,
  escaparCsv, validarLead, transicaoLeadValida, podeEmpresa, autorizadoRotaAdmin, verificarBackup,
  resumoComissoes, arred2, normalizarTipoAutor, responsabilidadeIva,
  rotuloTipoAutor, explicacaoIvaAutor, validarDadosFiscaisAutor, nifPtValido,
  normalizarPeriodoPagamento, rotuloPeriodoPagamento, proximaDataPagamento,
  validarPagamentoAutomatico, resumoPagamentoAutomatico,
  processarPagamentosAutomaticos, paypalPayoutsConfigurado };

const CABECALHOS_SEGURANCA = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'cross-origin-resource-policy': 'same-origin',
};

async function tokenValido(recebido, esperado) {
  if (!recebido || !esperado) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(recebido)),
    crypto.subtle.digest('SHA-256', enc.encode(esperado)),
  ]);
  const va = new Uint8Array(a); const vb = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

function idadeHoras(iso, agoraMs) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? Math.max(0, Math.floor((agoraMs - t) / 3600000)) : null;
}

// Deteta falhas e regista alertas deduplicados (sem emails/links/valores).
async function verificarAlertas(env) {
  if (!env.DB) return { ok: false, motivo: 'sem_binding_db' };
  await ensureSchema(env.DB);
  const agora = new Date();
  const agoraMs = agora.getTime();
  const agoraIso = agora.toISOString();
  const limite2h = new Date(agoraMs - 2 * 3600000).toISOString();
  const limite24h = new Date(agoraMs - 24 * 3600000).toISOString();
  const encontrados = [];

  const entregas = await env.DB.prepare(
    `SELECT transaction_id, titulo, status, attempts, created_at, updated_at
       FROM entregas WHERE status != 'enviado' ORDER BY created_at ASC LIMIT 100`
  ).all();
  for (const e of entregas.results || []) {
    let tipo = null;
    if (e.status === 'sem_ficheiro_mapeado') tipo = 'sem_ficheiro_mapeado';
    else if (e.status === 'a_enviar' && e.updated_at < limite24h) tipo = 'a_enviar_mais_24h';
    else if ((e.attempts || 0) >= 3) tipo = 'tentativas_3_ou_mais';
    else if ((e.status === 'pendente' || e.status === 'erro') && e.created_at < limite2h) {
      tipo = e.status === 'erro' ? 'erro_mais_2h' : 'pendente_mais_2h';
    }
    if (tipo) {
      encontrados.push({
        chave: `${tipo}:${e.transaction_id}`, tipo,
        transaction_id: e.transaction_id,
        detalhe: `${e.titulo || 'sem titulo'} | estado=${e.status} | tentativas=${e.attempts || 0} | idade_h=${idadeHoras(e.created_at, agoraMs) ?? '?'}`,
      });
    }
  }

  const orfas = await env.DB.prepare(
    `SELECT v.transaction_id, v.product, v.received_at,
            (v.buyer_email IS NULL OR v.buyer_email = '') AS sem_email
       FROM vendas v LEFT JOIN entregas e ON e.transaction_id = v.transaction_id
      WHERE v.delivery_status = 'pendente' AND e.id IS NULL
        AND v.received_at < ? ORDER BY v.received_at ASC LIMIT 100`
  ).bind(limite2h).all();
  for (const v of orfas.results || []) {
    const tipo = (!v.product || v.sem_email) ? 'orfa_sem_produto_ou_email' : 'venda_orfa_sem_entrega';
    encontrados.push({
      chave: `${tipo}:${v.transaction_id}`, tipo,
      transaction_id: v.transaction_id,
      detalhe: `${v.product || 'sem produto'} | idade_h=${idadeHoras(v.received_at, agoraMs) ?? '?'}`,
    });
  }

  let novos = 0;
  for (const a of encontrados) {
    const r = await env.DB.prepare(
      `INSERT INTO alertas (chave, tipo, transaction_id, detalhe, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(chave) DO UPDATE SET
         detalhe = excluded.detalhe, last_seen_at = excluded.last_seen_at,
         occurrences = alertas.occurrences + 1, resolved_at = NULL`
    ).bind(a.chave, a.tipo, a.transaction_id, a.detalhe, agoraIso, agoraIso).run();
    // last_row_id novo vs existente nao distingue upsert; contar novos
    // pela created_at desta corrida numa consulta agregada abaixo.
    void r;
  }
  const novosRow = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM alertas WHERE created_at = ?'
  ).bind(agoraIso).first();
  novos = novosRow?.n ?? 0;

  if (encontrados.length) {
    const marcas = encontrados.map(() => '?').join(',');
    await env.DB.prepare(
      `UPDATE alertas SET resolved_at = ?
        WHERE resolved_at IS NULL AND chave NOT IN (${marcas})`
    ).bind(agoraIso, ...encontrados.map((a) => a.chave)).run();
  } else {
    await env.DB.prepare(
      'UPDATE alertas SET resolved_at = ? WHERE resolved_at IS NULL'
    ).bind(agoraIso).run();
  }

  const porTipo = {};
  for (const a of encontrados) porTipo[a.tipo] = (porTipo[a.tipo] || 0) + 1;
  console.log(JSON.stringify({ alertas_ativos: encontrados.length, alertas_novos: novos, por_tipo: porTipo }));

  // Saida opcional, so se o Hugo definir o segredo no Cloudflare.
  // Payload minimo: contagens e tipos, nunca dados de compradores.
  if (novos > 0 && env.ALERT_WEBHOOK_URL) {
    try {
      const headers = { 'content-type': 'application/json' };
      if (env.ALERT_WEBHOOK_TOKEN) headers.authorization = `Bearer ${env.ALERT_WEBHOOK_TOKEN}`;
      await fetch(env.ALERT_WEBHOOK_URL, {
        method: 'POST', headers,
        body: JSON.stringify({
          service: 'divindade-vendas', evento: 'alertas_entregas',
          alertas_novos: novos, alertas_ativos: encontrados.length, por_tipo: porTipo,
        }),
      });
    } catch (e) {
      console.log(JSON.stringify({ alerta_webhook_falhou: true }));
    }
  }
  return { ok: true, ativos: encontrados.length, novos, por_tipo: porTipo };
}

function paginaDashboard(nonce) {
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>DIVINDADE — Gestão de vendas</title>
<style nonce="${nonce}">body{font-family:system-ui,sans-serif;margin:1.5rem;max-width:72rem}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}td,th{border:1px solid #ccc;padding:.4rem;text-align:left}
input,select{padding:.55rem;margin:.2rem .4rem .2rem 0}button{padding:.55rem 1rem;margin:.2rem .4rem .2rem 0}
.erro{color:#b00}.cartoes{display:flex;flex-wrap:wrap;gap:.75rem}.cartao{border:1px solid #ccc;border-radius:.6rem;padding:.8rem;min-width:10rem}
.cartao b{font-size:1.35rem;display:block}.filtros{border:1px solid #ddd;border-radius:.6rem;padding:.8rem;margin:1rem 0}</style>
</head><body><h1>DIVINDADE — Gestão de vendas</h1>
<div id="login"><p>Token de administração (fica só nesta aba; nunca no URL):</p>
<input id="token" type="password" autocomplete="current-password" style="width:100%">
<button id="entrar" type="button">Entrar</button><p class="erro" id="msg"></p></div>
<div id="painel" hidden>
<div class="filtros"><label>Período <select id="periodo"><option value="7">7 dias</option>
<option value="30" selected>30 dias</option><option value="90">90 dias</option>
<option value="365">1 ano</option><option value="todos">Tudo</option></select></label>
<label>Autor <select id="autor"><option value="">Todos</option>
<option value="sem_autor">DIVINDADE / sem autor</option>
<option value="por_atribuir">Por atribuir</option></select></label>
<label>Produto <select id="produto"><option value="">Todos</option></select></label>
<input id="pesquisa" type="search" placeholder="Pesquisar produto/autor/transação">
<button id="atualizar" type="button">Atualizar</button>
<button id="exportar" type="button">Exportar CSV</button>
<button id="sair" type="button">Sair</button><p class="erro" id="msg2"></p></div>
<div id="conteudo"></div></div>
<script nonce="${nonce}">
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=(v,m)=>v==null?'—':Number(v).toLocaleString('pt-PT',{style:'currency',currency:m||'EUR'});
const cab=()=>({authorization:'Bearer '+sessionStorage.getItem('admin_token')});
const linhas=a=>a.length?a.map(x=>'<tr>'+x.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join(''):'<tr><td>Sem registos</td></tr>';
const tabela=(tit,cabec,rows)=>'<h2>'+esc(tit)+'</h2><table><tr>'+cabec.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr>'+linhas(rows)+'</table>';
function query(extra){const q=new URLSearchParams({periodo:$('periodo').value});
 if($('autor').value)q.set('autor_id',$('autor').value);
 if($('produto').value)q.set('produto',$('produto').value);
 if($('pesquisa').value.trim())q.set('q',$('pesquisa').value.trim());
 if(extra)for(const k in extra)q.set(k,extra[k]);return q.toString();}
async function buscar(u){const r=await fetch(u,{headers:cab()});if(!r.ok)throw new Error(r.status);return r.json();}
async function carregar(){
  if(!sessionStorage.getItem('admin_token'))return;
  try{
   const [d,res,aut,sub,pag]=await Promise.all([buscar('/admin/vendas?'+query()),buscar('/admin/resumo'),
     buscar('/admin/autores?estado=todos'),buscar('/admin/submissoes'),
     buscar('/admin/comissoes/pagamentos')]);
   $('login').hidden=true;$('painel').hidden=false;$('msg2').textContent='';
   const selA=$('autor'),atualA=selA.value;
   selA.innerHTML='<option value="">Todos</option><option value="sem_autor">DIVINDADE / sem autor</option><option value="por_atribuir">Por atribuir</option>'
     +d.opcoes.autores.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.nome)+'</option>').join('');
   selA.value=atualA;
   const selP=$('produto'),atualP=selP.value;
   selP.innerHTML='<option value="">Todos</option>'+d.opcoes.produtos.map(p=>'<option value="'+esc(p)+'">'+esc(p)+'</option>').join('');
   selP.value=atualP;
   const cartoes=d.resumo.map(r=>'<div class="cartao">Vendas ('+esc(r.moeda)+')<b>'+esc(r.vendas)+'</b>Receita '+esc(eur(r.receita,r.moeda))+'</div>'
     +'<div class="cartao">Autor 80% sem IVA<b>'+esc(eur(r.total_autor,r.moeda))+'</b>DIVINDADE 20% '+esc(eur(r.total_divindade,r.moeda))+'</div>'
     +'<div class="cartao">A transferir autores<b>'+esc(eur(r.total_a_transferir_autor,r.moeda))+'</b>IVA autor '+esc(eur(r.total_iva_autor,r.moeda))+' · IVA DIVINDADE '+esc(eur(r.total_iva_divindade,r.moeda))+'</div>'
     +'<div class="cartao">Entregues<b>'+esc(r.entregues)+'</b>Por atribuir '+esc(r.por_atribuir)+'</div>').join('')
     ||'<div class="cartao">Vendas<b>0</b>Sem registos no período</div>';
   $('conteudo').innerHTML='<p>Gerado: '+esc(d.gerado_em)+' · período: '+esc(d.periodo)+'</p><div class="cartoes">'+cartoes+'</div>'
    +tabela('Atribuição por autor',['Autor','Tipo','Moeda','Vendas','Receita','Autor 80% sem IVA','A transferir','IVA autor','IVA DIVINDADE','DIVINDADE 20%','Por atribuir'],
      d.por_autor.map(x=>[x.autor,x.tipo_autor||'por indicar',x.moeda,x.vendas,eur(x.receita,x.moeda),eur(x.total_autor,x.moeda),eur(x.total_a_transferir_autor,x.moeda),eur(x.total_iva_autor,x.moeda),eur(x.total_iva_divindade,x.moeda),eur(x.total_divindade,x.moeda),x.por_atribuir]))
    +tabela('Vendas por produto',['Produto','Autor','Moeda','Vendas','Receita','Entregues'],
      d.por_produto.map(x=>[x.produto,x.autor,x.moeda,x.vendas,eur(x.receita,x.moeda),x.entregues]))
    +tabela('Vendas por dia',['Dia','Moeda','Vendas','Receita'],
      d.por_dia.map(x=>[x.dia,x.moeda,x.vendas,eur(x.receita,x.moeda)]))
    +tabela('Vendas recentes (sem dados do comprador)',['Data','Produto','Autor','Atribuição','Valor','Entrega','Comissão','Transação'],
      d.recentes.map(x=>[x.received_at,x.produto,x.autor,x.atribuicao,eur(x.valor,x.moeda),x.entrega_estado||x.delivery_status,x.comissao_estado||'—',x.transaction_id]))
    +tabela('Alertas ativos',['Tipo','Detalhe','Desde'],res.alertas_ativos.map(a=>[a.tipo,a.detalhe,a.created_at]))
    +'<h2>Autores registados ('+esc((aut.contagens&&aut.contagens.todos)??(aut.autores||[]).length)+')</h2>'
    +'<p>Aprovados '+esc(aut.contagens?.aprovado??0)+' · Pendentes '+esc(aut.contagens?.pendente??0)+' · Suspensos '+esc(aut.contagens?.suspenso??0)+' · Rejeitados '+esc(aut.contagens?.rejeitado??0)+'</p>'
    +'<label>Estado <select id="aut-estado"><option value="">Todos</option><option>aprovado</option><option>pendente</option><option>suspenso</option><option>rejeitado</option></select></label> '
    +'<input id="aut-q" type="search" placeholder="Pesquisar nome/email/obra">'
    +'<div id="aut-lista"></div>'
    +tabela('Submissões de livros',['Título','Autor','Estado','Preço','Data'],(sub.submissoes||[]).map(x=>[x.titulo,x.autor||'—',x.estado,x.preco??'—',x.created_at]))
    +tabela('Pagamentos a autores',['Referência','Autor','Origem','Período','Estado','PayPal','Total','Criado'],
      (pag.pagamentos||[]).map(x=>[x.referencia,x.autor,x.origem||'manual',x.periodo_pagamento||'—',x.estado,x.paypal_status||'—',eur(x.total_transferencia,x.moeda),x.criado_em]))
    +'<p>Sem nomes/emails de compradores nem links nesta página, de propósito. Emails de autores aparecem só nesta área administrativa protegida.</p>';
   const todosAutores=aut.autores||[];
   const acoesAutor=a=>{const b=[];if(a.estado!=='aprovado')b.push('aprovar');if(a.estado==='aprovado'||a.estado==='pendente')b.push('suspender');if(a.estado!=='rejeitado')b.push('rejeitar');if(a.estado==='suspenso'||a.estado==='rejeitado')b.push('reabrir');
     return b.map(x=>'<button type="button" data-autor="'+esc(a.id)+'" data-acao="'+x+'">'+x+'</button>').join(' ');};
   const renderAutores=()=>{const e=$('aut-estado').value,q=$('aut-q').value.trim().toLowerCase();
     const lista=todosAutores.filter(a=>(!e||a.estado===e)&&(!q||[a.nome,a.email,a.titulo_obra].join(' ').toLowerCase().includes(q)));
     $('aut-lista').innerHTML='<table><tr><th>Nome</th><th>Email</th><th>Tipo</th><th>Obra</th><th>Estado</th><th>Registo</th><th>Ações</th></tr>'
       +(lista.length?lista.map(a=>'<tr><td>'+esc(a.nome)+'</td><td>'+esc(a.email)+'</td><td>'+esc(a.tipo_autor||'por indicar')+'</td><td>'+esc(a.titulo_obra||'—')+'</td><td>'+esc(a.estado)+'</td><td>'+esc(a.created_at)+'</td><td>'+acoesAutor(a)+'</td></tr>').join(''):'<tr><td colspan="7">Sem autores registados neste filtro</td></tr>')+'</table>';};
   $('aut-estado').addEventListener('change',renderAutores);$('aut-q').addEventListener('input',renderAutores);renderAutores();
   $('aut-lista').addEventListener('click',async ev=>{const btn=ev.target.closest('button[data-autor]');if(!btn)return;
     if(!confirm(btn.dataset.acao+' este autor?'))return;btn.disabled=true;
     const r=await fetch('/admin/autores/'+encodeURIComponent(btn.dataset.autor)+'/'+btn.dataset.acao,{method:'POST',headers:{...cab(),'content-type':'application/json'},body:'{}'});
     if(r.ok)carregar();else{btn.disabled=false;$('msg2').textContent='Ação recusada ('+r.status+').';}});
  }catch(e){sessionStorage.removeItem('admin_token');$('painel').hidden=true;$('login').hidden=false;
   $('msg').textContent='Token recusado ou erro ('+e.message+').';}
}
$('entrar').addEventListener('click',()=>{sessionStorage.setItem('admin_token',$('token').value.trim());$('token').value='';carregar();});
$('atualizar').addEventListener('click',carregar);
$('periodo').addEventListener('change',carregar);
$('autor').addEventListener('change',carregar);
$('produto').addEventListener('change',carregar);
$('sair').addEventListener('click',()=>{sessionStorage.removeItem('admin_token');location.reload();});
$('exportar').addEventListener('click',async()=>{
 const r=await fetch('/admin/vendas?'+query({formato:'csv'}),{headers:cab()});
 if(!r.ok){$('msg2').textContent='Exportação recusada ('+r.status+').';return;}
 const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());
 a.download='vendas-divindade.csv';a.click();URL.revokeObjectURL(a.href);});
carregar();
</script></body></html>`;
}

function paginaPainelAutor(nonce) {
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>DIVINDADE — Painel do Autor</title>
<style nonce="${nonce}">body{font-family:system-ui,sans-serif;margin:2rem;max-width:56rem}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.4rem;text-align:left}
input,select{width:100%;padding:.6rem;margin:.2rem 0}button{padding:.6rem 1rem;margin-top:.5rem}.erro{color:#b00}.logo{width:9rem;max-width:60vw;height:auto;display:block;margin:0 0 1rem}.voltar{display:flex;flex-wrap:wrap;gap:.5rem;margin:0 0 1.5rem}.voltar a{display:inline-block;padding:.6rem 1rem;border:1px solid #999;border-radius:999px;color:inherit;text-decoration:none}</style>
</head><body><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/"><img class="logo" src="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/assets/logotipos/novo%20divindade.png" alt="DIVINDADE"></a><h1>DIVINDADE — Painel do Autor</h1>
<nav class="voltar" aria-label="Voltar"><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/">← Página inicial</a><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/autores/">Página de autores</a><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/sites/divindade/">DIVINDADE</a></nav>
<div id="login"><p>Token de autor (fica só nesta aba; nunca no URL):</p>
<input id="token" type="password" autocomplete="current-password">
<button id="entrar" type="button">Entrar</button><p class="erro" id="msg"></p></div>
<div id="painel" hidden></div>
<nav class="voltar" aria-label="Voltar"><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/">← Voltar à página inicial</a><a href="https://ho1986-collab.github.io/Sites-HO_corporation_Muse/autores/">Página de autores</a></nav>
<script nonce="${nonce}">
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cab=()=>({authorization:'Bearer '+sessionStorage.getItem('autor_token'),'content-type':'application/json'});
async function carregar(){
  const t=sessionStorage.getItem('autor_token'); if(!t) return;
  const r=await fetch('/autores/eu',{headers:cab()}); const rx=await fetch('/autores/extrato',{headers:cab()}); const ex=rx.ok?await rx.json():null;
  if(!r.ok){sessionStorage.removeItem('autor_token');$('msg').textContent='Token recusado ('+r.status+').';return;}
  const d=await r.json(); $('login').hidden=true; $('painel').hidden=false;
  const linhas=a=>a.map(x=>'<tr>'+x.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('');
  const pend=ex?.resumo?.find(c=>c.estado==='pendente')||{};
  const paga=ex?.resumo?.find(c=>c.estado==='paga')||{};
  const eur2=v=>Number(v||0).toFixed(2)+' €';
  $('painel').innerHTML='<p>Olá, '+esc(d.autor.nome)+' · estado: '+esc(d.autor.estado)
   +' · Tipo: '+esc(d.autor.tipo_autor_rotulo||'por indicar')
   +' · Dropbox: '+esc(d.dropbox.estado)+'</p>'
   +'<p>'+esc(d.autor.explicacao_iva||'')+'</p>'
   +'<h2>Os meus livros</h2><table>'+linhas(d.livros.map(l=>[l.titulo,l.estado,l.preco??'—',l.publicado_at||'—']))+'</table>'
   +'<h2>Valor a receber: '+esc(eur2(pend.total_a_transferir_autor))+'</h2>'
   +'<p>80% sem IVA: '+esc(eur2(pend.total_autor))
   +' · IVA a entregar por si: '+esc(eur2(pend.total_iva_a_entregar_autor))
   +' · IVA retido pela DIVINDADE: '+esc(eur2(pend.total_iva_retido_divindade))
   +' · Pago (transferido): '+esc(eur2(paga.total_a_transferir_autor))
   +' · Comissões automáticas: 80% sobre preço sem IVA.</p>'
   +'<h2>Comissões por estado</h2><table><tr><th>Estado</th><th>N</th><th>80% sem IVA</th><th>IVA autor</th><th>IVA DIVINDADE</th><th>A transferir</th></tr>'
   +linhas(d.comissoes_resumo.map(c=>[c.estado,c.n,eur2(c.total_autor),eur2(c.total_iva_a_entregar_autor),eur2(c.total_iva_retido_divindade),eur2(c.total_a_transferir_autor)]))+'</table>'
   +'<h2>Pagamento automático</h2>'
   +'<p>Período escolhido: <b>'+esc(d.pagamento_automatico?.periodo_rotulo||'por escolher')+'</b>'
   +' · PayPal: '+esc(d.pagamento_automatico?.paypal_email_mascarado||'por indicar')
   +' · Próximo pagamento: '+esc(d.pagamento_automatico?.proximo_pagamento_at||'—')
   +(d.pagamento_automatico?.minimo?' · Mínimo: '+esc(eur2(d.pagamento_automatico.minimo))+' (abaixo acumula)':'')
   +(d.pagamento_automatico?.hold_dias?' · Vendas elegíveis após '+esc(d.pagamento_automatico.hold_dias)+' dias':'')
   +'</p><p>O valor a receber é enviado automaticamente para o email PayPal indicado, no fim de cada período. Não precisa de dar a senha do PayPal.</p>'
   +'<select id="periodo_pagamento"><option value="diario">Diário</option>'
   +'<option value="quinzenal">Quinzenal (15 dias)</option><option value="mensal">Mensal</option>'
   +'<option value="trimestral">Trimestral</option><option value="anual">Anual</option></select>'
   +'<input id="paypal_email" type="email" placeholder="Email da conta PayPal que recebe">'
   +'<label><input type="checkbox" id="pagamento_ativo" style="width:auto" checked> Pagamento automático ativo</label>'
   +'<label><input type="checkbox" id="confirmacao_paypal" style="width:auto"> Confirmo que este email PayPal é meu e deve receber as comissões.</label>'
   +'<button id="guardar_pagamento" type="button">Guardar pagamento automático</button><p class="erro" id="msg_pagamento"></p>'
   +'<h2>Tipo fiscal</h2><p>Se a sua situação mudar, atualize aqui. Vale para vendas futuras; vendas passadas mantêm o tipo da altura.</p>'
   +'<select id="tipo_autor"><option value="particular">Particular — DIVINDADE retém e entrega o IVA</option>'
   +'<option value="eni">ENI — recebo com IVA e entrego o IVA</option>'
   +'<option value="empresa">Empresa — recebo com IVA e entrego o IVA</option></select>'
   +'<input id="nome_fiscal" placeholder="Nome fiscal (ENI/empresa)">'
   +'<input id="nif" placeholder="NIF (ENI/empresa)">'
   +'<label><input type="checkbox" id="confirmacao_tipo" style="width:auto"> Confirmo que o tipo corresponde à minha situação fiscal.</label>'
   +'<button id="guardar_tipo" type="button">Guardar tipo fiscal</button><p class="erro" id="msg_tipo"></p>'
   +'<h2>Nova submissão (rascunho)</h2>'
   +'<input id="titulo" placeholder="Título"><input id="preco" placeholder="Preço EUR" inputmode="decimal">'
   +'<input id="pdf" placeholder="Caminho Dropbox do PDF (/.../livro.pdf)">'
   +'<input id="capa" placeholder="Caminho Dropbox da capa (/.../capa.jpg)">'
   +'<button id="criar" type="button">Guardar rascunho</button><p class="erro" id="msg2"></p>'
   +'<p>Submeter para análise e aceitar o contrato faz-se depois, com a DIVINDADE.</p>'
   +(d.dropbox.estado==='ligado'?'':'<button id="dropbox" type="button">Ligar Dropbox</button><p class="erro" id="msg3"></p>');
  const bd=$('dropbox'); if(bd) bd.addEventListener('click',async()=>{
    const x=await fetch('/autores/dropbox/autorizar',{headers:cab()});
    const j=await x.json().catch(()=>({}));
    if(x.ok&&j.autorizar_url) location.href=j.autorizar_url;
    else $('msg3').textContent='Dropbox ainda não configurado ('+x.status+').';
  });
  const selPeriodo=$('periodo_pagamento');
  if(selPeriodo&&d.pagamento_automatico?.periodo_pagamento)selPeriodo.value=d.pagamento_automatico.periodo_pagamento;
  const pe=$('paypal_email'); if(pe)pe.value=d.pagamento_automatico?.paypal_email||'';
  const pa=$('pagamento_ativo'); if(pa)pa.checked=d.pagamento_automatico?.ativo!==false;
  $('guardar_pagamento').addEventListener('click',async()=>{
    const corpo={periodo_pagamento:$('periodo_pagamento').value,paypal_email:$('paypal_email').value,
      confirmacao_paypal:$('confirmacao_paypal').checked,
      pagamento_automatico_ativo:$('pagamento_ativo').checked};
    const x=await fetch('/autores/pagamento-automatico',{method:'POST',headers:cab(),body:JSON.stringify(corpo)});
    if(x.ok)carregar();else $('msg_pagamento').textContent='Recusado ('+x.status+'). Verifica período, email PayPal e confirmação.';
  });
  const selTipo=$('tipo_autor'); if(selTipo&&d.autor.tipo_autor)selTipo.value=d.autor.tipo_autor;
  const nf=$('nome_fiscal'); if(nf)nf.value=d.autor.nome_fiscal||'';
  $('guardar_tipo').addEventListener('click',async()=>{
    const corpo={tipo_autor:$('tipo_autor').value,nome_fiscal:$('nome_fiscal').value||null,
      nif:$('nif').value||null,confirmacao_tipo_autor:$('confirmacao_tipo').checked};
    const x=await fetch('/autores/tipo-fiscal',{method:'POST',headers:cab(),body:JSON.stringify(corpo)});
    if(x.ok)carregar();else $('msg_tipo').textContent='Recusado ('+x.status+'). Verifica tipo, nome fiscal, NIF e confirmação.';
  });
  $('criar').addEventListener('click',async()=>{
    const corpo={titulo:$('titulo').value,preco:Number($('preco').value)||null,
      pdf_dropbox_path:$('pdf').value||null,capa_dropbox_path:$('capa').value||null};
    const x=await fetch('/autores/livros',{method:'POST',headers:cab(),body:JSON.stringify(corpo)});
    if(x.ok) carregar(); else $('msg2').textContent='Recusado ('+x.status+'). Verifica título/preço/caminhos.';
  });
}
$('entrar').addEventListener('click',()=>{sessionStorage.setItem('autor_token',$('token').value.trim());carregar();});
carregar();
</script></body></html>`;
}

// ===== DEV v19 (NAO PUBLICADO) pagamento automatico periodo do autor; base v18
// ===== DEV v18 (NAO PUBLICADO) tipos autor particular/ENI/empresa + IVA; base v17
// ===== DEV v17 (NAO PUBLICADO) aprovacao automatica novos autores; base v16
// ===== DEV v16 (NAO PUBLICADO) ponto 7 contratos autores; base v15 pontos 5+6: entrega robusta (falhado/
// reenvio/reparar/cancelar/historico/idempotencia) + gestao autores
// (transicoes validadas, historico, notificacao, checklist, fila).
// Base P1 DEV v14: autores detalhe/extrato, contratos
// versionados com aceite registado, pagamentos de comissoes 80/20,
// partilhas Dropbox por variante e restauro de backup simulado.
// Base: P0 DEV v13 (NAO PUBLICADO): auth por papeis, CRM central,
// notificacoes, backup verificavel e motor de entrega automatica. =====
const EMPRESAS_LEADS = ['consultoria', 'energia', 'corporation', 'divindade'];
const ESTADOS_LEADS = ['novo', 'contactado', 'em_analise', 'proposta_enviada', 'ganho', 'perdido'];
const PAPEIS_ADMIN = ['admin', 'comercial', 'editorial', 'leitura'];

function validarLead(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'corpo_invalido';
  if (b.website) return 'spam';
  if (!EMPRESAS_LEADS.includes(b.empresa)) return 'empresa_invalida';
  if (String(b.nome || '').trim().length < 2 || String(b.nome).length > 120) return 'nome_invalido';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email || '')) || String(b.email).length > 254) return 'email_invalido';
  if (b.telefone && String(b.telefone).length > 40) return 'telefone_invalido';
  if (b.empresa_cliente && String(b.empresa_cliente).length > 160) return 'empresa_cliente_longa';
  if (b.servico && String(b.servico).length > 120) return 'servico_longo';
  if (String(b.mensagem || '').length > 4000) return 'mensagem_longa';
  if (b.consentimento !== true) return 'consentimento_em_falta';
  return null;
}
function transicaoLeadValida(de, para) {
  if (!ESTADOS_LEADS.includes(para)) return false;
  if (de === para) return true;
  const ordem = { novo: 0, contactado: 1, em_analise: 2, proposta_enviada: 3, ganho: 4, perdido: 4 };
  // Avanco normal; reabrir ganho/perdido so para em_analise (com historico).
  if (ordem[de] === 4) return para === 'em_analise';
  return ordem[para] >= ordem[de];
}
function podeEmpresa(auth, empresa) {
  return Boolean(auth && (auth.empresas.includes('*') || auth.empresas.includes(empresa)));
}
function autorizadoRotaAdmin(auth, pathname) {
  if (!auth) return false;
  if (auth.papel === 'admin') return true;
  if (pathname.startsWith('/admin/leads')) return auth.papel !== 'editorial' || podeEmpresa(auth, 'divindade');
  if (pathname.startsWith('/admin/tokens') || pathname.startsWith('/admin/backup')) return false;
  // Vendas/autores/entregas/comissoes: editorial DIVINDADE.
  return auth.papel === 'editorial' && podeEmpresa(auth, 'divindade');
}
async function auditar(env, auth, acao, alvo, request) {
  try {
    const ip = request?.headers?.get('cf-connecting-ip') || '';
    const ipHash = ip ? await chaveRate(env, 'audit-ip', ip) : null;
    await env.DB.prepare(
      `INSERT INTO admin_audit (ator,papel,acao,alvo,ip_hash,criado_em) VALUES (?,?,?,?,?,?)`
    ).bind(auth?.ator || 'sistema', auth?.papel || 'sistema', acao, alvo || null,
      ipHash, new Date().toISOString()).run();
  } catch { /* auditoria nao deve partir a operacao principal */ }
}
async function autenticarAdmin(request, env) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.length > 300) return null;
  if (env.ADMIN_TOKEN && await tokenValido(token, env.ADMIN_TOKEN)) {
    return { ator: 'admin_principal', papel: 'admin', empresas: ['*'], token_id: null };
  }
  if (!env.DB) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT id,ator,papel,empresas_json,expira_at,revogado_at FROM admin_tokens WHERE token_hash=?`
  ).bind(hash).first();
  if (!row || row.revogado_at || Date.parse(row.expira_at) <= Date.now()) return null;
  let empresas = [];
  try { empresas = JSON.parse(row.empresas_json || '[]'); } catch { empresas = []; }
  if (!PAPEIS_ADMIN.includes(row.papel) || !Array.isArray(empresas)) return null;
  await env.DB.prepare('UPDATE admin_tokens SET ultimo_uso_at=? WHERE id=?')
    .bind(new Date().toISOString(), row.id).run();
  return { ator: row.ator, papel: row.papel, empresas, token_id: row.id };
}
async function registarHistoricoEntrega(env, tx, evento, detalhe, ator) {
  try { await env.DB.prepare(
    `INSERT INTO entregas_historico (transaction_id,evento,detalhe,ator,criado_em) VALUES (?,?,?,?,?)`
  ).bind(tx, evento, detalhe ? String(detalhe).slice(0, 300) : null, ator || 'sistema',
    new Date().toISOString()).run(); } catch { /* historico nao parte entrega */ }
}
function mascararEmail(email) {
  const [u, d] = String(email || '').split('@');
  if (!d) return null;
  return (u.slice(0, 1) || '*') + '***@' + d;
}
function idiomaEntrega(titulo) {
  const m = String(titulo || '').match(/\((PT|EN|DE|ES|FR|IT)\)\s*$/);
  return m ? m[1] : 'PT';
}
const TEXTOS_ENTREGA = {
  PT: ['DIVINDADE — o seu livro', 'Obrigado pela compra.', 'Download', 'Referencia', 'Guarde este email.'],
  EN: ['DIVINDADE — your book', 'Thank you for your purchase.', 'Download', 'Reference', 'Please keep this email.'],
  DE: ['DIVINDADE — Ihr Buch', 'Vielen Dank für Ihren Kauf.', 'Download', 'Referenz', 'Bitte bewahren Sie diese E-Mail auf.'],
  ES: ['DIVINDADE — tu libro', 'Gracias por tu compra.', 'Descarga', 'Referencia', 'Guarda este correo.'],
  FR: ['DIVINDADE — votre livre', 'Merci pour votre achat.', 'Téléchargement', 'Référence', 'Conservez cet e-mail.'],
  IT: ['DIVINDADE — il tuo libro', "Grazie per l'acquisto.", 'Download', 'Riferimento', 'Conserva questa e-mail.'],
};
const TRANSICOES_AUTOR = {
  pendente: ['aprovado', 'rejeitado'],
  aprovado: ['suspenso'],
  suspenso: ['aprovado', 'rejeitado'],
  rejeitado: ['pendente'],
};
async function enviarEmailResend(env, para, assunto, texto, idempotencyKey) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !para) return { ok: false, motivo: 'email_nao_configurado' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json',
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [para], subject: assunto, text: texto }),
  });
  return r.ok ? { ok: true } : { ok: false, motivo: 'email_http_' + r.status };
}
async function processarNotificacoes(env, limite = 20) {
  if (!env.DB) return { processadas: 0, enviadas: 0, pendentes: 0 };
  await ensureSchema(env.DB);
  const rows = (await env.DB.prepare(
    `SELECT * FROM notificacoes WHERE estado='pendente' AND (proxima_tentativa_at IS NULL OR proxima_tentativa_at<=?)
     ORDER BY criado_em ASC LIMIT ?`).bind(new Date().toISOString(), limite).all()).results || [];
  let enviadas = 0;
  for (const n of rows) {
    let res;
    if (env.NOTIFICACOES_WEBHOOK_URL) {
      try {
        const r = await fetch(env.NOTIFICACOES_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json',
            ...(env.NOTIFICACOES_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.NOTIFICACOES_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify({ tipo: n.tipo, destinatario: n.destinatario, assunto: n.assunto, mensagem: n.mensagem, referencia: n.referencia }),
        });
        res = r.ok ? { ok: true } : { ok: false, motivo: 'webhook_http_' + r.status };
      } catch { res = { ok: false, motivo: 'webhook_erro_rede' }; }
    } else {
      res = await enviarEmailResend(env, n.destinatario, n.assunto, n.mensagem);
    }
    const agora = new Date().toISOString();
    if (res.ok) {
      enviadas++;
      await env.DB.prepare(`UPDATE notificacoes SET estado='enviada',tentativas=tentativas+1,enviada_em=?,ultimo_erro=NULL WHERE id=?`)
        .bind(agora, n.id).run();
    } else {
      const tentativas = (n.tentativas || 0) + 1;
      const esperaMin = Math.min(24 * 60, 15 * (2 ** Math.min(tentativas, 6)));
      await env.DB.prepare(`UPDATE notificacoes SET tentativas=?,ultimo_erro=?,proxima_tentativa_at=?,
        estado=CASE WHEN ? >= 8 THEN 'falhada' ELSE 'pendente' END WHERE id=?`)
        .bind(tentativas, res.motivo, new Date(Date.now() + esperaMin * 60000).toISOString(), tentativas, n.id).run();
    }
  }
  const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM notificacoes WHERE estado='pendente'`).first();
  return { processadas: rows.length, enviadas, pendentes: pend?.n ?? 0 };
}
async function criarLinkDropbox(env, caminho) {
  if (!env.DROPBOX_ACCESS_TOKEN || !caminho) return null;
  const headers = { authorization: `Bearer ${env.DROPBOX_ACCESS_TOKEN}`, 'content-type': 'application/json' };
  let r = await fetch('https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings', {
    method: 'POST', headers,
    body: JSON.stringify({ path: caminho, settings: { requested_visibility: 'public' } }),
  });
  if (r.ok) return (await r.json())?.url || null;
  // Link ja existente: listar e reutilizar.
  r = await fetch('https://api.dropboxapi.com/2/sharing/list_shared_links', {
    method: 'POST', headers, body: JSON.stringify({ path: caminho, direct_only: true }),
  });
  if (!r.ok) return null;
  const links = (await r.json())?.links || [];
  return links[0]?.url || null;
}
async function processarEntregasAutomaticas(env, limite = 20) {
  if (!env.DB) return { processadas: 0, enviadas: 0, pendentes: 0, motivo: 'sem_db' };
  await ensureSchema(env.DB);
  if (env.ENTREGAS_AUTOMATICAS !== 'true') {
    const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM entregas WHERE status='pendente'`).first();
    return { processadas: 0, enviadas: 0, pendentes: pend?.n ?? 0, motivo: 'desativado' };
  }
  const rows = (await env.DB.prepare(
    `SELECT * FROM entregas WHERE status='pendente' AND buyer_email IS NOT NULL
     AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY created_at ASC LIMIT ?`)
    .bind(new Date().toISOString(), limite).all()).results || [];
  let enviadas = 0;
  for (const e of rows) {
    let link = e.delivery_link || null;
    if (!link) link = await criarLinkDropbox(env, e.dropbox_path);
    let res;
    if (!link) res = { ok: false, motivo: 'sem_link_entrega' };
    else if (env.DELIVERY_WEBHOOK_URL) {
      try {
        const r = await fetch(env.DELIVERY_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json',
            ...(env.DELIVERY_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.DELIVERY_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify({ to: e.buyer_email, titulo: e.titulo, transaction_id: e.transaction_id, delivery_link: link, idempotency_key: e.idempotency_key || `entrega-${e.transaction_id}` }),
        });
        res = r.ok ? { ok: true } : { ok: false, motivo: 'delivery_http_' + r.status };
      } catch { res = { ok: false, motivo: 'delivery_erro_rede' }; }
    } else {
      const t = TEXTOS_ENTREGA[idiomaEntrega(e.titulo)] || TEXTOS_ENTREGA.PT;
      res = await enviarEmailResend(env, e.buyer_email,
        `${t[0]}: ${e.titulo || 'entrega digital'}`,
        `${t[1]}\n\n${e.titulo || ''}\n${t[2]}: ${link}\n${t[3]}: ${e.transaction_id}\n\n${t[4]}`,
        e.idempotency_key || `entrega-${e.transaction_id}`);
    }
    const agora = new Date().toISOString();
    if (res.ok) {
      enviadas++;
      await env.DB.prepare(`UPDATE entregas SET status='enviado',delivery_link=?,attempts=attempts+1,
        last_error=NULL,next_attempt_at=NULL,updated_at=?,sent_at=? WHERE transaction_id=?`)
        .bind(link, agora, agora, e.transaction_id).run();
      await env.DB.prepare(`UPDATE vendas SET delivery_status='enviado' WHERE transaction_id=?`)
        .bind(e.transaction_id).run();
      await registarHistoricoEntrega(env, e.transaction_id, 'enviado', null);
    } else {
      const tentativas = (e.attempts || 0) + 1;
      const maxTent = Math.max(1, Number(env.ENTREGAS_MAX_TENTATIVAS) || 8);
      const falhado = tentativas >= maxTent;
      const esperaMin = Math.min(24 * 60, 30 * (2 ** Math.min(tentativas, 5)));
      await env.DB.prepare(`UPDATE entregas SET delivery_link=COALESCE(?,delivery_link),attempts=?,
        last_error=?,next_attempt_at=?,status=?,updated_at=? WHERE transaction_id=?`)
        .bind(link, tentativas, res.motivo,
          falhado ? null : new Date(Date.now() + esperaMin * 60000).toISOString(),
          falhado ? 'falhado' : 'pendente', agora, e.transaction_id).run();
      if (falhado) {
        await env.DB.prepare(`UPDATE vendas SET delivery_status='falhado' WHERE transaction_id=?`)
          .bind(e.transaction_id).run();
        await env.DB.prepare(
          `INSERT INTO alertas (chave,tipo,transaction_id,detalhe,occurrences,created_at,last_seen_at)
           VALUES (?,?,?,?,1,?,?) ON CONFLICT(chave) DO UPDATE SET occurrences=occurrences+1,
             last_seen_at=excluded.last_seen_at, resolved_at=NULL`
        ).bind('entrega_falhada:' + e.transaction_id, 'entrega_falhada', e.transaction_id,
          res.motivo, agora, agora).run();
      }
      await registarHistoricoEntrega(env, e.transaction_id,
        falhado ? 'falhado' : 'tentativa_falhou', res.motivo);
    }
  }
  const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM entregas WHERE status='pendente'`).first();
  return { processadas: rows.length, enviadas, pendentes: pend?.n ?? 0 };
}
const TABELAS_BACKUP = ['vendas', 'entregas', 'autores', 'autor_candidaturas', 'livros_autores',
  'comissoes', 'autor_livros_submissoes', 'leads', 'leads_historico', 'notificacoes', 'admin_audit', 'alertas',
  'contratos_autores', 'autor_contrato_aceites', 'comissoes_pagamentos', 'dropbox_partilhas',
  'entregas_historico', 'autores_historico', 'contratos_historico'];
const TABELAS_BACKUP_OBRIGATORIAS = TABELAS_BACKUP.slice(0, 12);
async function exportarBackup(env) {
  await ensureSchema(env.DB);
  const tabelas = {};
  for (const t of TABELAS_BACKUP) {
    tabelas[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results || [];
  }
  const base = { formato: 'ho-grupo-backup-v1', gerado_em: new Date().toISOString(),
    contagens: Object.fromEntries(Object.entries(tabelas).map(([k, v]) => [k, v.length])), tabelas };
  const checksum = await sha256Hex(JSON.stringify(base));
  return { ...base, checksum_sha256: checksum };
}
async function verificarBackup(obj) {
  if (!obj || obj.formato !== 'ho-grupo-backup-v1' || !obj.tabelas || !obj.checksum_sha256) return { ok: false, erro: 'formato_invalido' };
  const { checksum_sha256, ...base } = obj;
  const esperado = await sha256Hex(JSON.stringify(base));
  if (esperado !== checksum_sha256) return { ok: false, erro: 'checksum_invalido' };
  for (const t of TABELAS_BACKUP) {
    if (!Array.isArray(obj.tabelas[t])) {
      if (TABELAS_BACKUP_OBRIGATORIAS.includes(t)) return { ok: false, erro: 'tabela_em_falta_' + t };
      continue; // backup antigo (pre-P1) sem tabelas novas: aceitavel
    }
    if (obj.contagens?.[t] !== obj.tabelas[t].length) return { ok: false, erro: 'contagem_invalida_' + t };
  }
  return { ok: true, contagens: obj.contagens, gerado_em: obj.gerado_em, restauro: 'dry_run_sem_escrever' };
}
async function backupAutomatico(env) {
  if (env.BACKUP_AUTOMATICO !== 'true' || !env.BACKUP_WEBHOOK_URL || !env.DB) return { ok: false, motivo: 'nao_configurado' };
  const backup = await exportarBackup(env);
  const r = await fetch(env.BACKUP_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json',
      ...(env.BACKUP_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.BACKUP_WEBHOOK_TOKEN}` } : {}) },
    body: JSON.stringify(backup),
  });
  await auditar(env, { ator: 'sistema', papel: 'sistema' }, r.ok ? 'backup_automatico_ok' : 'backup_automatico_falhou', backup.checksum_sha256, null);
  return { ok: r.ok, checksum_sha256: backup.checksum_sha256, contagens: backup.contagens };
}
// ---- P1 DEV: helpers autores/contratos/comissoes/partilhas/restauro ----
// Ponto 7 DEV: analise do texto do contrato antes de ativar. Placeholders e
// falta da base 80/20 sem IVA sao criticos (bloqueiam ativacao); prazos de
// pagamento por definir sao aviso (decisao de Hugo/revisao juridica).
function analisarTextoContrato(texto) {
  const t = String(texto || '');
  const criticos = [], avisos = [];
  if (/\[[^\]]{1,80}\]/.test(t)) criticos.push('placeholders_por_preencher');
  if (/\b(TBD|TODO|XXX|por definir|a definir)\b/i.test(t)) criticos.push('campos_por_definir');
  if (!/80\s*%/.test(t) || !/20\s*%/.test(t)) criticos.push('reparticao_80_20_em_falta');
  if (!/sem IVA/i.test(t)) criticos.push('base_sem_iva_em_falta');
  if (!/(prazo|periodicidade|diario|diário|quinzenal|mensal|trimestral|anual)/i.test(t)) avisos.push('prazos_pagamento_por_confirmar');
  if (!/reembolso/i.test(t)) avisos.push('reembolsos_por_confirmar');
  if (!/prote[cç][aã]o de dados|RGPD/i.test(t)) avisos.push('rgpd_por_confirmar');
  return { criticos, avisos };
}
async function registarHistoricoContrato(env, versao, evento, detalhe, ator) {
  try {
    await env.DB.prepare(
      `INSERT INTO contratos_historico (versao,evento,detalhe,ator,criado_em) VALUES (?,?,?,?,?)`)
      .bind(versao, evento, detalhe ? String(detalhe).slice(0, 500) : null,
        ator || null, new Date().toISOString()).run();
  } catch { /* historico nunca bloqueia a operacao */ }
}
async function contratoAtivo(env) {
  return env.DB.prepare(
    `/*contrato_ativo*/ SELECT versao,titulo,texto_hash,url_texto,ativado_em
       FROM contratos_autores WHERE estado='ativo' ORDER BY ativado_em DESC LIMIT 1`).first();
}
async function aceiteDoAutor(env, autorId, versao) {
  return env.DB.prepare(
    `/*contrato_aceite_autor*/ SELECT versao,texto_hash,aceite_em,metodo
       FROM autor_contrato_aceites WHERE autor_id=? AND versao=? LIMIT 1`)
    .bind(autorId, versao).first();
}
async function notificarAutoresAprovados(env, tipo, assunto, mensagem, referencia, agora) {
  const autores = (await env.DB.prepare(
    `SELECT email FROM autores WHERE estado='aprovado' AND email IS NOT NULL`).all()).results || [];
  for (const a of autores) {
    await env.DB.prepare(
      `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
       VALUES (?,?,?,?,?,?)`).bind(tipo, a.email, assunto, mensagem, referencia, agora).run();
  }
  return autores.length;
}
function resumoComissoes(linhas) {
  const porEstado = {};
  for (const c of linhas || []) {
    const e = c.estado || 'pendente';
    porEstado[e] = porEstado[e] || { estado: e, n: 0, total_autor: 0, total_divindade: 0,
      total_sem_iva: 0, total_iva: 0, total_iva_retido_divindade: 0,
      total_iva_a_entregar_autor: 0, total_a_transferir_autor: 0 };
    porEstado[e].n++;
    porEstado[e].total_autor = arred2(porEstado[e].total_autor + (c.valor_autor || 0));
    porEstado[e].total_divindade = arred2(porEstado[e].total_divindade + (c.valor_divindade || 0));
    porEstado[e].total_sem_iva = arred2(porEstado[e].total_sem_iva + (c.preco_sem_iva || 0));
    porEstado[e].total_iva = arred2(porEstado[e].total_iva + (c.valor_iva || 0));
    porEstado[e].total_iva_retido_divindade = arred2(
      porEstado[e].total_iva_retido_divindade + (c.iva_retido_divindade || 0));
    porEstado[e].total_iva_a_entregar_autor = arred2(
      porEstado[e].total_iva_a_entregar_autor + (c.iva_a_entregar_autor || 0));
    // Legado sem snapshot: transferir = valor_autor (sem IVA do autor).
    porEstado[e].total_a_transferir_autor = arred2(porEstado[e].total_a_transferir_autor
      + (c.valor_a_transferir_autor ?? c.valor_autor ?? 0));
  }
  return Object.values(porEstado);
}
async function sincronizarPartilhas(env) {
  await ensureSchema(env.DB);
  const agora = new Date().toISOString();
  let inseridas = 0;
  for (const c of CATALOGO) {
    const r = await env.DB.prepare(
      `INSERT OR IGNORE INTO dropbox_partilhas (titulo,dropbox_path,estado,criado_em,atualizado_em)
       VALUES (?,?, 'em_falta', ?, ?)`).bind(c.titulo, c.dropbox_path, agora, agora).run();
    inseridas += r.meta?.changes ?? 0;
    await env.DB.prepare(
      `UPDATE dropbox_partilhas SET dropbox_path=?, atualizado_em=? WHERE titulo=? AND estado='em_falta'`)
      .bind(c.dropbox_path, agora, c.titulo).run();
  }
  const rows = (await env.DB.prepare(
    `SELECT estado, COUNT(*) AS n FROM dropbox_partilhas GROUP BY estado`).all()).results || [];
  return { catalogo: CATALOGO.length, inseridas, por_estado: rows };
}
async function planoRestauroSimulado(env, backup) {
  const v = await verificarBackup(backup);
  if (!v.ok) return v;
  await ensureSchema(env.DB);
  const plano = [];
  for (const t of TABELAS_BACKUP) {
    const linhas = Array.isArray(backup.tabelas[t]) ? backup.tabelas[t] : [];
    const atual = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first();
    plano.push({ tabela: t, linhas_backup: linhas.length, linhas_atuais: atual?.n ?? 0,
      acao: 'inserir_ou_ignorar_conflitos_em_ambiente_isolado' });
  }
  return { ok: true, restauro: 'simulado_sem_escrever', gerado_em: backup.gerado_em,
    contagens: backup.contagens, plano,
    nota: 'Restauro real so em BD isolada/nova, nunca por cima da producao sem aprovacao e backup previo.' };
}
function paginaGestaoProtegida(nonce) {
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Gestao HO Corporation</title><style nonce="${nonce}">body{font-family:system-ui;margin:24px;max-width:1100px}
input,select,button{padding:10px;margin:4px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}</style></head>
<body><h1>Gestao HO Corporation</h1><p>Area protegida. Os dados so sao pedidos a API apos autenticacao; nada comercial fica guardado nesta pagina.</p>
<label>Token <input id="token" type="password" autocomplete="off"></label><button id="entrar">Entrar</button><button id="sair">Sair</button>
<label>Empresa <select id="empresa"><option value="">Todas permitidas</option><option>consultoria</option><option>energia</option><option>corporation</option><option>divindade</option></select></label>
<button id="carregar">Carregar leads</button><p id="msg"></p><div id="saida"></div>
<script nonce="${nonce}">
const $=id=>document.getElementById(id);
const cab=()=>({authorization:'Bearer '+(sessionStorage.getItem('ho_admin_token')||''),'content-type':'application/json'});
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function carregar(){const q=$('empresa').value?'?empresa='+encodeURIComponent($('empresa').value):'';
 const r=await fetch('/admin/leads'+q,{headers:cab()});const d=await r.json().catch(()=>({}));
 if(!r.ok){$('msg').textContent='Acesso recusado ('+r.status+').';return}
 $('msg').textContent=d.leads.length+' lead(s). Papel: '+d.papel;
 $('saida').innerHTML='<table><thead><tr><th>Referencia</th><th>Empresa</th><th>Nome</th><th>Servico</th><th>Estado</th><th>Seguimento</th></tr></thead><tbody>'+
 d.leads.map(l=>'<tr><td>'+esc(l.referencia)+'</td><td>'+esc(l.empresa)+'</td><td>'+esc(l.nome)+'</td><td>'+esc(l.servico)+'</td><td>'+esc(l.estado)+'</td><td>'+esc(l.proximo_seguimento)+'</td></tr>').join('')+'</tbody></table>';}
$('entrar').onclick=()=>{sessionStorage.setItem('ho_admin_token',$('token').value.trim());$('token').value='';carregar()};
$('sair').onclick=()=>{sessionStorage.removeItem('ho_admin_token');$('saida').innerHTML='';$('msg').textContent='Sessao terminada.'};
$('carregar').onclick=carregar;
</script></body></html>`;
}


// ---- v19: motor de pagamento automatico via PayPal Payouts ----
// Seguranca do dinheiro: desligado por omissao (duas flags), lote reservado
// na D1 antes da chamada, sender_batch_id/PayPal-Request-Id estaveis por
// lote (retry nunca duplica), comissoes so 'paga' com item SUCCESS no
// PayPal. Falha definitiva (FAILED/DENIED/RETURNED/REFUNDED) liberta as
// comissoes para o periodo seguinte; UNCLAIMED/BLOCKED/ONHOLD nao duplica
// nem liberta sem confirmacao. Erros guardados sao codigos, sem PII.
function paypalPayoutsConfigurado(env) {
  return env?.PAGAMENTOS_AUTOMATICOS_AUTORES === 'true'
    && env?.PAYPAL_PAYOUTS_ATIVO === 'true'
    && (env.PAYPAL_ENV === 'live' || env.PAYPAL_ENV === 'sandbox')
    && Boolean((env.PAYPAL_PAYOUTS_CLIENT_ID || env.PAYPAL_CLIENT_ID)
      && (env.PAYPAL_PAYOUTS_CLIENT_SECRET || env.PAYPAL_CLIENT_SECRET));
}
function paypalApiBase(env) {
  return env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}
async function obterTokenPayPal(env, fetchImpl) {
  const id = env.PAYPAL_PAYOUTS_CLIENT_ID || env.PAYPAL_CLIENT_ID;
  const secret = env.PAYPAL_PAYOUTS_CLIENT_SECRET || env.PAYPAL_CLIENT_SECRET;
  const r = await fetchImpl(paypalApiBase(env) + '/v1/oauth2/token', {
    method: 'POST',
    headers: { authorization: 'Basic ' + btoa(`${id}:${secret}`),
      'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('paypal_token_http_' + r.status);
  const j = await r.json();
  if (!j.access_token) throw new Error('paypal_token_em_falta');
  return j.access_token;
}
async function criarPayoutPayPal(env, token, pagamento, fetchImpl) {
  const r = await fetchImpl(paypalApiBase(env) + '/v1/payments/payouts', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'paypal-request-id': pagamento.referencia },
    body: JSON.stringify({
      sender_batch_header: {
        sender_batch_id: pagamento.referencia,
        email_subject: 'DIVINDADE — pagamento de comissões',
        email_message: 'Pagamento automático de comissões de autor DIVINDADE. Referência: '
          + pagamento.referencia,
      },
      items: [{
        recipient_type: 'EMAIL',
        amount: { value: Number(pagamento.total_transferencia).toFixed(2),
          currency: pagamento.moeda || 'EUR' },
        receiver: pagamento.paypal_email_snapshot,
        note: 'Comissões DIVINDADE ' + pagamento.referencia,
        sender_item_id: pagamento.referencia,
      }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const erro = new Error('paypal_payout_http_' + r.status
      + (j?.name ? ':' + String(j.name).slice(0, 60) : ''));
    erro.http = r.status; erro.paypal = j;
    throw erro;
  }
  return { batch_id: j?.batch_header?.payout_batch_id || null,
    status: j?.batch_header?.batch_status || 'PENDING' };
}
async function consultarPayoutPayPal(env, token, batchId, fetchImpl) {
  const r = await fetchImpl(paypalApiBase(env)
    + '/v1/payments/payouts/' + encodeURIComponent(batchId), {
    headers: { authorization: `Bearer ${token}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('paypal_consulta_http_' + r.status);
  const item = Array.isArray(j.items) ? j.items[0] || {} : {};
  return { batch_status: j?.batch_header?.batch_status || null,
    item_id: item.payout_item_id || null,
    item_status: item.transaction_status || null,
    transaction_id: item.transaction_id || null };
}
async function alertaPagamentoAutomatico(env, chave, detalhe, agoraIso) {
  try {
    await env.DB.prepare(
      `INSERT INTO alertas (chave,tipo,transaction_id,detalhe,occurrences,created_at,last_seen_at)
       VALUES (?, 'pagamento_automatico', NULL, ?, 1, ?, ?)
       ON CONFLICT(chave) DO UPDATE SET detalhe=excluded.detalhe,
         occurrences=alertas.occurrences+1, last_seen_at=excluded.last_seen_at,
         resolved_at=NULL`)
      .bind(chave, String(detalhe).slice(0, 300), agoraIso, agoraIso).run();
  } catch { /* alerta nunca bloqueia pagamentos */ }
}
async function notificarPagamentoAutor(env, autor, assunto, mensagem, referencia, agoraIso) {
  if (!autor?.email) return;
  await env.DB.prepare(
    `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
     VALUES ('pagamento_automatico_autor',?,?,?,?,?)`)
    .bind(autor.email, assunto, mensagem, referencia, agoraIso).run();
}
async function avancarAgendaPagamento(env, autor, cutoffIso, agoraIso) {
  const proximo = proximaDataPagamento(autor.periodo_pagamento, cutoffIso);
  if (!proximo) return null;
  const r = await env.DB.prepare(
    `/*pag_auto_avancar*/ UPDATE autores SET proximo_pagamento_at=?, updated_at=?
      WHERE id=? AND proximo_pagamento_at=?`)
    .bind(proximo, agoraIso, autor.id, cutoffIso).run();
  if ((r.meta?.changes ?? 0) > 0) autor.proximo_pagamento_at = proximo;
  else {
    // Outra etapa (envio/reconciliacao) ja avancou: sincroniza a copia local
    // para o ciclo nao repetir o mesmo periodo.
    const atual = await env.DB.prepare(
      `/*pag_auto_autor_por_id*/ SELECT proximo_pagamento_at FROM autores WHERE id=?`)
      .bind(autor.id).first();
    if (atual?.proximo_pagamento_at) autor.proximo_pagamento_at = atual.proximo_pagamento_at;
  }
  return autor.proximo_pagamento_at;
}
async function reconciliarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl) {
  const agoraIso = agora.toISOString();
  if (!pagamento.paypal_batch_id) return { estado: 'sem_batch' };
  const consulta = await consultarPayoutPayPal(env, token, pagamento.paypal_batch_id, fetchImpl);
  const status = consulta.item_status || consulta.batch_status || 'PENDING';
  const autor = await env.DB.prepare(
    `/*pag_auto_autor_por_id*/ SELECT id,nome,email,periodo_pagamento,proximo_pagamento_at
       FROM autores WHERE id=?`).bind(pagamento.autor_id).first();
  if (status === 'SUCCESS') {
    await env.DB.prepare(
      `/*pag_auto_pago*/ UPDATE comissoes_pagamentos SET estado='pago', pago_em=?,
         paypal_status=?, paypal_item_id=COALESCE(?,paypal_item_id),
         referencia_externa=COALESCE(?,referencia_externa), ultimo_erro=NULL,
         proxima_tentativa_at=NULL WHERE id=? AND estado='registado'`)
      .bind(agoraIso, status, consulta.item_id, consulta.transaction_id, pagamento.id).run();
    const upd = await env.DB.prepare(
      `/*pag_auto_comissoes_pagas*/ UPDATE comissoes SET estado='paga', paga_at=?, updated_at=?
        WHERE pagamento_id=? AND estado='pendente'`).bind(agoraIso, agoraIso, pagamento.id).run();
    await env.DB.prepare(
      `/*pag_auto_ultimo*/ UPDATE autores SET ultimo_pagamento_at=?, updated_at=? WHERE id=?`)
      .bind(agoraIso, agoraIso, pagamento.autor_id).run();
    await notificarPagamentoAutor(env, autor, 'DIVINDADE — comissões pagas',
      `O pagamento automático das suas comissões DIVINDADE foi concluído.\n`
      + `Valor: ${Number(pagamento.total_transferencia).toFixed(2)} ${pagamento.moeda || 'EUR'}\n`
      + `Período: ${rotuloPeriodoPagamento(pagamento.periodo_pagamento)}\n`
      + `Referência: ${pagamento.referencia}`,
      pagamento.referencia, agoraIso);
    await auditar(env, { ator: 'sistema', papel: 'sistema' },
      'pagamento_automatico_pago', pagamento.referencia, null);
    return { estado: 'pago', comissoes: upd.meta?.changes ?? 0 };
  }
  if (['FAILED', 'DENIED', 'RETURNED', 'REFUNDED'].includes(status)) {
    await env.DB.prepare(
      `/*pag_auto_anulado*/ UPDATE comissoes_pagamentos SET estado='anulado', anulado_em=?,
         paypal_status=?, paypal_item_id=COALESCE(?,paypal_item_id),
         ultimo_erro=?, proxima_tentativa_at=NULL WHERE id=? AND estado='registado'`)
      .bind(agoraIso, status, consulta.item_id, 'paypal_' + status.toLowerCase(), pagamento.id).run();
    await env.DB.prepare(
      `/*pag_auto_libertar*/ UPDATE comissoes SET pagamento_id=NULL, updated_at=?
        WHERE pagamento_id=? AND estado='pendente'`).bind(agoraIso, pagamento.id).run();
    await alertaPagamentoAutomatico(env, 'pagamento_auto_falhou:' + pagamento.referencia,
      `${pagamento.referencia} | PayPal ${status} | comissoes libertadas`, agoraIso);
    await notificarPagamentoAutor(env, autor, 'DIVINDADE — pagamento de comissões não concluído',
      `O pagamento automático ${pagamento.referencia} não foi concluído no PayPal (${status}). `
      + 'Confirme o email PayPal no painel do autor. O valor continua a receber '
      + 'e será incluído no próximo período.',
      pagamento.referencia, agoraIso);
    return { estado: 'anulado', paypal_status: status };
  }
  // PENDING/PROCESSING/UNCLAIMED/BLOCKED/ONHOLD: nao duplicar nem libertar.
  const esperaH = status === 'UNCLAIMED' ? 24 : 1;
  const mudou = pagamento.paypal_status !== status;
  await env.DB.prepare(
    `/*pag_auto_estado_paypal*/ UPDATE comissoes_pagamentos SET paypal_status=?,
       paypal_item_id=COALESCE(?,paypal_item_id), proxima_tentativa_at=? WHERE id=?`)
    .bind(status, consulta.item_id,
      new Date(agora.getTime() + esperaH * 3600000).toISOString(), pagamento.id).run();
  if (['UNCLAIMED', 'BLOCKED', 'ONHOLD'].includes(status)) {
    await alertaPagamentoAutomatico(env, 'pagamento_auto_' + status.toLowerCase()
      + ':' + pagamento.referencia,
      `${pagamento.referencia} | PayPal ${status} | aguardar sem duplicar`, agoraIso);
    if (mudou && status === 'UNCLAIMED') {
      await notificarPagamentoAutor(env, autor, 'DIVINDADE — confirme a sua conta PayPal',
        `Enviámos o pagamento ${pagamento.referencia} para o email PayPal indicado, `
        + 'mas ainda não foi reclamado. Crie/confirme a conta PayPal com esse email '
        + 'para receber. Não enviámos um segundo pagamento.',
        pagamento.referencia, agoraIso);
    }
  }
  return { estado: 'a_processar', paypal_status: status };
}
async function enviarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl) {
  const agoraIso = agora.toISOString();
  try {
    const criado = await criarPayoutPayPal(env, token, pagamento, fetchImpl);
    await env.DB.prepare(
      `/*pag_auto_batch*/ UPDATE comissoes_pagamentos SET paypal_batch_id=?,
         paypal_status=?, metodo='paypal_payouts', referencia_externa=?,
         tentativas=tentativas+1, ultimo_erro=NULL, proxima_tentativa_at=? WHERE id=?`)
      .bind(criado.batch_id, criado.status, criado.batch_id,
        new Date(agora.getTime() + 3600000).toISOString(), pagamento.id).run();
    pagamento.paypal_batch_id = criado.batch_id;
    pagamento.paypal_status = criado.status;
    // Avanca a agenda do periodo ja enviado (mesmo que o item ainda esteja
    // PENDING): vendas seguintes pertencem ao periodo seguinte.
    const autor = await env.DB.prepare(
      `/*pag_auto_autor_por_id*/ SELECT id,nome,email,periodo_pagamento,proximo_pagamento_at
         FROM autores WHERE id=?`).bind(pagamento.autor_id).first();
    if (autor && autor.proximo_pagamento_at === pagamento.periodo_fim) {
      await avancarAgendaPagamento(env, autor, pagamento.periodo_fim, agoraIso);
    }
    // Confirmacao imediata quando o PayPal ja resolveu o item.
    try {
      const rec = await reconciliarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl);
      return { ok: true, ...rec };
    } catch {
      return { ok: true, estado: 'a_processar', paypal_status: criado.status };
    }
  } catch (e) {
    const tentativas = (pagamento.tentativas || 0) + 1;
    const maxTent = Math.max(1, Number(env.PAGAMENTOS_AUTOMATICOS_MAX_TENTATIVAS) || 5);
    const esperaH = [1, 4, 12, 24, 24][Math.min(tentativas - 1, 4)];
    const codigo = String(e?.message || 'paypal_erro').slice(0, 120);
    await env.DB.prepare(
      `/*pag_auto_erro_envio*/ UPDATE comissoes_pagamentos SET tentativas=?,
         ultimo_erro=?, paypal_status='erro_envio', proxima_tentativa_at=? WHERE id=?`)
      .bind(tentativas, codigo,
        tentativas >= maxTent ? null
          : new Date(agora.getTime() + esperaH * 3600000).toISOString(),
        pagamento.id).run();
    if (tentativas >= maxTent) {
      await alertaPagamentoAutomatico(env, 'pagamento_auto_sem_tentativas:' + pagamento.referencia,
        `${pagamento.referencia} | ${codigo} | intervencao admin, sem duplicar`, agoraIso);
    }
    return { ok: false, estado: 'erro_envio', erro: codigo, tentativas };
  }
}
async function processarPagamentosAutomaticos(env, opcoes = {}) {
  if (!env.DB) return { ok: false, motivo: 'sem_db', processados: 0 };
  await ensureSchema(env.DB);
  if (!paypalPayoutsConfigurado(env)) {
    return { ok: true, motivo: 'desativado_ou_paypal_payouts_nao_configurado',
      processados: 0, pagos: 0, a_processar: 0, acumulados: 0, bloqueados: 0 };
  }
  const agora = opcoes.agora ? new Date(opcoes.agora) : new Date();
  const agoraIso = agora.toISOString();
  const fetchImpl = opcoes.fetchImpl || fetch;
  const resultado = { ok: true, processados: 0, pagos: 0, a_processar: 0,
    acumulados: 0, bloqueados: 0, erros: 0, anulados: 0 };
  let token;
  try { token = await obterTokenPayPal(env, fetchImpl); }
  catch (e) {
    await alertaPagamentoAutomatico(env, 'pagamento_auto_token_paypal',
      String(e?.message || 'token_erro').slice(0, 200), agoraIso);
    return { ...resultado, ok: false, motivo: 'paypal_token_falhou', erros: 1 };
  }
  // 1) Reconciliar/reenviar lotes ja reservados (nunca criar duplicado).
  const maxTent = Math.max(1, Number(env.PAGAMENTOS_AUTOMATICOS_MAX_TENTATIVAS) || 5);
  const existentes = (await env.DB.prepare(
    `/*pag_auto_existentes*/ SELECT * FROM comissoes_pagamentos
      WHERE origem='automatico' AND estado='registado'
        AND (proxima_tentativa_at IS NULL OR proxima_tentativa_at<=?)
      ORDER BY criado_em ASC LIMIT 50`).bind(agoraIso).all()).results || [];
  for (const pagamento of existentes) {
    resultado.processados++;
    try {
      if (pagamento.paypal_batch_id) {
        const rec = await reconciliarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl);
        if (rec.estado === 'pago') resultado.pagos++;
        else if (rec.estado === 'anulado') resultado.anulados++;
        else resultado.a_processar++;
      } else if ((pagamento.tentativas || 0) < maxTent || opcoes.forcarRetry) {
        const envio = await enviarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl);
        if (envio.estado === 'pago') resultado.pagos++;
        else if (envio.ok) resultado.a_processar++;
        else resultado.erros++;
      } else resultado.bloqueados++;
    } catch { resultado.erros++; }
  }
  // 2) Autores com periodo vencido.
  const autores = (await env.DB.prepare(
    `/*pag_auto_autores*/ SELECT id,nome,email,periodo_pagamento,paypal_email,
            pagamento_automatico_ativo,proximo_pagamento_at,ultimo_pagamento_at
       FROM autores WHERE estado='aprovado' AND pagamento_automatico_ativo=1
         AND periodo_pagamento IS NOT NULL AND paypal_email IS NOT NULL
         AND proximo_pagamento_at IS NOT NULL AND proximo_pagamento_at<=?
       ORDER BY proximo_pagamento_at ASC LIMIT 50`).bind(agoraIso).all()).results || [];
  const minimo = Number(env.COMISSOES_PAGAMENTO_MINIMO || 0) || 0;
  const holdDias = Math.max(0, Number(env.COMISSOES_PAGAMENTO_HOLD_DIAS || 0) || 0);
  for (const autor of autores) {
    for (let ciclo = 0; ciclo < 50; ciclo++) {
      const cutoff = autor.proximo_pagamento_at;
      if (!cutoff || cutoff > agoraIso) break;
      const limiteHold = new Date(agora.getTime() - holdDias * 86400000).toISOString();
      const limite = cutoff < limiteHold ? cutoff : limiteHold;
      const rows = (await env.DB.prepare(
        `/*pag_auto_comissoes*/ SELECT id,valor_autor,valor_a_transferir_autor,
                iva_a_entregar_autor,iva_retido_divindade,responsabilidade_iva,moeda,created_at
           FROM comissoes WHERE autor_id=? AND estado='pendente' AND pagamento_id IS NULL
             AND created_at<=? ORDER BY created_at ASC LIMIT 500`)
        .bind(autor.id, limite).all()).results || [];
      if (rows.some(r => !r.responsabilidade_iva || r.valor_a_transferir_autor == null)) {
        resultado.bloqueados++;
        await alertaPagamentoAutomatico(env, 'pagamento_auto_sem_snapshot:' + autor.id,
          'Autor com comissao sem tipo/IVA; pagamento automatico bloqueado sem avancar periodo',
          agoraIso);
        break;
      }
      const porMoeda = {};
      for (const r of rows) (porMoeda[r.moeda || 'EUR'] ||= []).push(r);
      const pagaveis = Object.entries(porMoeda).filter(([, lista]) =>
        arred2(lista.reduce((a, r) => a + (r.valor_a_transferir_autor || 0), 0)) > 0
        && arred2(lista.reduce((a, r) => a + (r.valor_a_transferir_autor || 0), 0)) >= minimo);
      if (!pagaveis.length) {
        // Sem valor elegivel / abaixo do minimo: acumula para o proximo periodo.
        resultado.acumulados++;
        await avancarAgendaPagamento(env, autor, cutoff, agoraIso);
        continue;
      }
      let falhou = false;
      for (const [moeda, lista] of pagaveis) {
        const idempotencyKey = `auto:${autor.id}:${cutoff}:${moeda}`;
        let pagamento = await env.DB.prepare(
          `/*pag_auto_por_idempotency*/ SELECT * FROM comissoes_pagamentos
            WHERE idempotency_key=?`).bind(idempotencyKey).first();
        if (!pagamento) {
          const totalSemIva = arred2(lista.reduce((a, r) => a + (r.valor_autor || 0), 0));
          const totalIvaAutor = arred2(lista.reduce((a, r) => a + (r.iva_a_entregar_autor || 0), 0));
          const totalIvaDivindade = arred2(lista.reduce((a, r) => a + (r.iva_retido_divindade || 0), 0));
          const total = arred2(lista.reduce((a, r) => a + (r.valor_a_transferir_autor || 0), 0));
          const id = crypto.randomUUID();
          const referencia = 'DIV-' + cutoff.slice(0, 10).replace(/-/g, '')
            + '-' + id.replace(/-/g, '').slice(0, 12).toUpperCase();
          await env.DB.prepare(
            `/*pag_auto_insert*/ INSERT INTO comissoes_pagamentos
               (id,autor_id,referencia,moeda,total_autor,total_sem_iva_autor,
                total_iva_autor,total_iva_retido_divindade,total_transferencia,
                n_comissoes,estado,metodo,notas,origem,periodo_pagamento,periodo_fim,
                paypal_email_snapshot,idempotency_key,criado_em)
             VALUES (?,?,?,?,?,?,?,?,?,?,'registado','paypal_payouts',?,'automatico',?,?,?,?,?)`)
            .bind(id, autor.id, referencia, moeda, total, totalSemIva, totalIvaAutor,
              totalIvaDivindade, total, lista.length,
              'Pagamento automatico ' + autor.periodo_pagamento,
              autor.periodo_pagamento, cutoff, autor.paypal_email,
              idempotencyKey, agoraIso).run();
          pagamento = { id, autor_id: autor.id, referencia, moeda,
            total_transferencia: total, periodo_pagamento: autor.periodo_pagamento,
            periodo_fim: cutoff, paypal_email_snapshot: autor.paypal_email,
            tentativas: 0, paypal_batch_id: null, paypal_status: null };
          let reclamadas = 0;
          for (const r of lista) {
            const upd = await env.DB.prepare(
              `/*pag_auto_reclamar*/ UPDATE comissoes SET pagamento_id=?, updated_at=?
                WHERE id=? AND estado='pendente' AND pagamento_id IS NULL`)
              .bind(id, agoraIso, r.id).run();
            reclamadas += upd.meta?.changes ?? 0;
          }
          if (reclamadas !== lista.length) {
            await env.DB.prepare(
              `/*pag_auto_libertar*/ UPDATE comissoes SET pagamento_id=NULL, updated_at=?
                WHERE pagamento_id=? AND estado='pendente'`).bind(agoraIso, id).run();
            await env.DB.prepare(
              `/*pag_auto_anulado*/ UPDATE comissoes_pagamentos SET estado='anulado',
                 anulado_em=?, ultimo_erro='conflito_reclamacao_comissoes' WHERE id=?`)
              .bind(agoraIso, id).run();
            resultado.bloqueados++; falhou = true; continue;
          }
        }
        if (pagamento.estado === 'pago') continue;
        if (pagamento.estado === 'anulado') { falhou = true; continue; }
        resultado.processados++;
        const envio = pagamento.paypal_batch_id
          ? await reconciliarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl)
              .then(rec => ({ ok: true, ...rec })).catch(e => ({ ok: false, erro: e.message }))
          : await enviarPagamentoAutomatico(env, token, pagamento, agora, fetchImpl);
        if (envio.estado === 'pago') resultado.pagos++;
        else if (envio.estado === 'anulado') { resultado.anulados++; falhou = true; }
        else if (envio.ok) resultado.a_processar++;
        else { resultado.erros++; falhou = true; }
      }
      if (falhou) break;
      // Agenda ja avancada no envio; se todos ja estavam pagos, avanca aqui.
      if (autor.proximo_pagamento_at === cutoff) {
        await avancarAgendaPagamento(env, autor, cutoff, agoraIso);
      }
    }
  }
  console.log(JSON.stringify({ pagamentos_automaticos: resultado }));
  return resultado;
}


export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      await verificarAlertas(env);
      await processarNotificacoes(env);
      await processarEntregasAutomaticas(env);
      await processarPagamentosAutomaticos(env);
      // Backup automatico so com flag+destino configurados por Hugo.
      const hora = new Date().getUTCHours();
      if (hora === 3) await backupAutomatico(env);
    })().catch(() => { console.log(JSON.stringify({ scheduled_erro: true })); }));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', ...CABECALHOS_SEGURANCA },
    });

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      // Publico e minimo: nenhuma contagem de vendas/entregas, catalogo,
      // ambiente ou flags. Detalhe so em /admin/* com token.
      let ok = false;
      if (env.DB && configuracaoPayPalValida(env)) {
        try {
          await env.DB.prepare('SELECT 1 AS um').first();
          ok = true;
        } catch (e) { ok = false; }
      }
      return json({ ok, service: 'divindade-vendas', version: 20 }, ok ? 200 : 503);
    }

    if (request.method === 'GET' && url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nDisallow: /\n', {
        headers: { 'content-type': 'text/plain; charset=utf-8', ...CABECALHOS_SEGURANCA },
      });
    }


    // ---- P0 DEV: registo central de leads (CRM) ----
    if (url.pathname === '/leads' && (request.method === 'OPTIONS' || request.method === 'POST')) {
      const cors = cabecalhosCors(request);
      const jsonCors = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
        status, headers: { 'content-type': 'application/json; charset=utf-8',
          ...CABECALHOS_SEGURANCA, ...cors, ...extra } });
      if (request.method === 'OPTIONS') {
        if (!cors['access-control-allow-origin']) return jsonCors({ ok: false, error: 'origem_nao_permitida' }, 403);
        return new Response(null, { status: 204, headers: { ...CABECALHOS_SEGURANCA, ...cors } });
      }
      if (env.LEADS_ATIVOS !== 'true') return jsonCors({ ok: false, error: 'leads_fechados' }, 503);
      if (!env.DB) return jsonCors({ ok: false, error: 'sem_binding_db' }, 500);
      const raw = await request.text();
      if (raw.length > 20000) return jsonCors({ ok: false, error: 'pedido_demasiado_grande' }, 413);
      let b = null;
      try { b = JSON.parse(raw); } catch { return jsonCors({ ok: false, error: 'json_invalido' }, 400); }
      const erro = validarLead(b);
      if (erro === 'spam') return jsonCors({ ok: true, registado: false });
      if (erro) return jsonCors({ ok: false, error: erro }, 400);
      await ensureSchema(env.DB);
      const agora = new Date(); const agoraIso = agora.toISOString();
      const ip = request.headers.get('cf-connecting-ip') || 'sem-ip';
      const okIp = await consumirRate(env.DB, await chaveRate(env, 'lead-ip', ip), janelaRate(agora, 'hora'), 5, agoraIso);
      const okEmail = await consumirRate(env.DB, await chaveRate(env, 'lead-email', String(b.email).toLowerCase()), janelaRate(agora, 'dia'), 3, agoraIso);
      if (!okIp || !okEmail) return jsonCors({ ok: false, error: 'limite_excedido' }, 429);
      const referencia = 'HO-' + agoraIso.slice(0, 10).replace(/-/g, '') + '-' +
        crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      const ins = await env.DB.prepare(
        `INSERT INTO leads (referencia,empresa,nome,empresa_cliente,email,telefone,servico,
          dimensao_empresa,mensagem,origem,estado,consentimento_em,criado_em,atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,'novo',?,?,?)`
      ).bind(referencia, b.empresa, String(b.nome).trim(), b.empresa_cliente || null,
        String(b.email).trim().toLowerCase(), b.telefone || null, b.servico || null,
        b.dimensao_empresa || null, b.mensagem || null, String(b.origem || 'site').slice(0, 80),
        agoraIso, agoraIso, agoraIso).run();
      const leadId = ins.meta?.last_row_id ?? null;
      await env.DB.prepare(
        `INSERT INTO leads_historico (lead_id,estado_anterior,estado_novo,nota,autor,criado_em)
         VALUES (?,NULL,'novo','Pedido registado no site','sistema',?)`).bind(leadId, agoraIso).run();
      // Confirmacao ao cliente + aviso interno ficam na outbox; envio so
      // acontece com fornecedor configurado (nunca fingir "enviado").
      await env.DB.prepare(
        `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em) VALUES (?,?,?,?,?,?)`
      ).bind('lead_confirmacao_cliente', String(b.email).trim().toLowerCase(),
        `HO Corporation — pedido recebido (${referencia})`,
        `Obrigado, ${String(b.nome).trim()}. Recebemos o seu pedido para ${b.empresa}. Referencia: ${referencia}. Entraremos em contacto.`,
        referencia, agoraIso).run();
      if (env.LEADS_NOTIFY_EMAIL) {
        await env.DB.prepare(
          `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em) VALUES (?,?,?,?,?,?)`
        ).bind('lead_aviso_interno', env.LEADS_NOTIFY_EMAIL,
          `Novo lead ${b.empresa} (${referencia})`,
          `Nome: ${String(b.nome).trim()}\nEmpresa cliente: ${b.empresa_cliente || '-'}\nServico: ${b.servico || '-'}\nMensagem: ${b.mensagem || '-'}`,
          referencia, agoraIso).run();
      }
      if (ctx?.waitUntil) ctx.waitUntil(processarNotificacoes(env).catch(() => {}));
      return jsonCors({ ok: true, registado: true, referencia, estado: 'novo' }, 201);
    }

    if ((url.pathname === '/autores/registo' || url.pathname === '/autores/candidatura')
        && (request.method === 'OPTIONS' || request.method === 'POST')) {
      const cors = cabecalhosCors(request);
      const jsonCors = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
        status, headers: { 'content-type': 'application/json; charset=utf-8',
          ...CABECALHOS_SEGURANCA, ...cors, ...extra } });
      if (request.method === 'OPTIONS') {
        if (!cors['access-control-allow-origin']) return jsonCors({ ok: false, error: 'origem_nao_permitida' }, 403);
        return new Response(null, { status: 204, headers: { ...CABECALHOS_SEGURANCA, ...cors } });
      }
      // Aberto so com AUTORES_CANDIDATURAS_ATIVAS=true (ADMIN_TOKEN Secret
      // + rate-limit v10). Sem a flag continua fechado 503.
      if (env.AUTORES_CANDIDATURAS_ATIVAS !== 'true') {
        return jsonCors({ ok: false, error: 'registo_fechado' }, 503);
      }
      if (!env.DB) return jsonCors({ ok: false, error: 'sem_binding_db' }, 500);
      const raw = await request.text();
      if (raw.length > 20000) return jsonCors({ ok: false, error: 'pedido_demasiado_grande' }, 413);
      let body; try { body = JSON.parse(raw); } catch { return jsonCors({ ok: false, error: 'json_invalido' }, 400); }
      await ensureSchema(env.DB);
      const agora = new Date(); const now = agora.toISOString();
      // Rate-limit por IP antes de validar (trava spam/invalidos):
      // 5 tentativas/hora. IP so entra como HMAC, nunca em claro.
      const ip = request.headers.get('cf-connecting-ip') || 'sem-ip';
      const dentroIp = await consumirRate(env.DB,
        await chaveRate(env, 'ip', ip), 'h:' + janelaRate(agora, 'hora'), 5, now);
      if (!dentroIp) {
        return jsonCors({ ok: false, error: 'demasiadas_tentativas' }, 429,
          { 'retry-after': '3600' });
      }
      const v = validarCandidatura(body);
      if (!v.ok) return jsonCors({ ok: false, error: v.erro }, 400);
      const d = v.dados;
      // Limpeza ocasional das janelas antigas (sem PII, so hashes).
      await env.DB.prepare(
        `/*rate_limpeza*/ DELETE FROM candidaturas_rate WHERE updated_at < ?`
      ).bind(new Date(agora.getTime() - 2 * 86400000).toISOString()).run().catch(() => {});
      // Aprovacao automatica (decisao Hugo 2026-12-29), salvo flag
      // AUTORES_APROVACAO_AUTOMATICA='false'. Suspenso/rejeitado nunca
      // e reativado automaticamente.
      const aprovacaoAutomatica = env.AUTORES_APROVACAO_AUTOMATICA !== 'false';
      const existente = await env.DB.prepare(
        '/*autor_existente*/ SELECT id, estado, tipo_autor, periodo_pagamento, paypal_email, proximo_pagamento_at FROM autores WHERE email = ?'
      ).bind(d.email).first();
      if (existente && ['suspenso','rejeitado'].includes(existente.estado)) {
        return jsonCors({ ok: true, estado: 'em_analise', confirmacao: { titulo: 'Registo recebido', mensagem: 'O seu Registo de Autor foi recebido e ficou guardado. Se já tiver conta, use o painel do autor; caso contrário, contactamos pelo email indicado.', proximos_passos: ['Verifique o email indicado no registo.', 'Se precisar, fale connosco no WhatsApp +351 911 168 607.'], painel_url: 'https://divindade-vendas.hocorporation.workers.dev/autores/painel' } }, 202);
      }
      // Duplicado mesmo email+titulo: 202 generico, sem nova linha/token.
      const dup = await env.DB.prepare(
        `/*candidatura_dup*/ SELECT c.id FROM autor_candidaturas c
           JOIN autores a ON a.id = c.autor_id
          WHERE a.email = ? AND lower(c.titulo_obra) = lower(?) AND c.estado IN ('pendente','aprovada')
          LIMIT 1`
      ).bind(d.email, d.titulo_obra).first();
      if (dup) return jsonCors({ ok: true,
        estado: aprovacaoAutomatica ? 'aprovado' : 'pendente',
        confirmacao: { titulo: 'Registo de Autor confirmado',
          mensagem: aprovacaoAutomatica
            ? 'Este email já tem Registo de Autor DIVINDADE. A conta está aprovada; aceda ao painel do autor com o token enviado por email.'
            : 'Este email já tem Registo de Autor DIVINDADE guardado.',
          proximos_passos: ['Verifique o email indicado no registo (incluindo spam).',
            'Entre no painel do autor com o token pessoal.',
            'Prepare o PDF e a capa do primeiro livro no Dropbox.'],
          painel_url: 'https://divindade-vendas.hocorporation.workers.dev/autores/painel' } }, 202);
      // Rate-limit por email: 3 candidaturas/dia.
      const dentroEmail = await consumirRate(env.DB,
        await chaveRate(env, 'email', d.email), 'd:' + janelaRate(agora, 'dia'), 3, now);
      if (!dentroEmail) {
        return jsonCors({ ok: false, error: 'demasiadas_tentativas' }, 429,
          { 'retry-after': '86400' });
      }
      const autorId = crypto.randomUUID();
      const estadoAutor = aprovacaoAutomatica ? 'aprovado' : 'pendente';
      const ins = await env.DB.prepare(
        `INSERT OR IGNORE INTO autores
           (id, nome, email, pais, bio, tipo_autor, nome_fiscal, nif,
            tipo_confirmado_at, periodo_pagamento, paypal_email,
            pagamento_automatico_ativo, proximo_pagamento_at,
            pagamento_configurado_at, estado, consentimento_at, created_at, updated_at, decidido_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(autorId, d.nome, d.email, d.pais, d.bio, d.tipo_autor,
        d.nome_fiscal, d.nif, now, d.periodo_pagamento, d.paypal_email,
        proximaDataPagamento(d.periodo_pagamento, now), now,
        estadoAutor, now, now, now,
        aprovacaoAutomatica ? now : null).run();
      const eraPendente = existente?.estado === 'pendente';
      let idFinal = autorId; let eraNovo = (ins.meta?.changes ?? 0) > 0;
      if (!eraNovo) {
        idFinal = existente?.id;
        // Tipo fiscal: so preenche se ainda estiver vazio. Alterar um tipo
        // ja registado exige painel autenticado (/autores/tipo-fiscal) ou
        // admin, para ninguem mudar o IVA de outra pessoa so com o email.
        if (idFinal && !existente.tipo_autor) {
          await env.DB.prepare(
            `/*autor_tipo_preencher*/ UPDATE autores SET tipo_autor=?,
               nome_fiscal=COALESCE(nome_fiscal,?), nif=COALESCE(nif,?),
               tipo_confirmado_at=?, updated_at=? WHERE id=? AND tipo_autor IS NULL`
          ).bind(d.tipo_autor, d.nome_fiscal, d.nif, now, now, idFinal).run();
        }
        // Pagamento automatico: so preenche se estiver em falta. Mudar o
        // email PayPal/periodo de uma conta existente exige painel
        // autenticado, para ninguem desviar pagamentos so com o email.
        if (idFinal && (!existente.periodo_pagamento || !existente.paypal_email)) {
          await env.DB.prepare(
            `/*autor_pagamento_preencher*/ UPDATE autores SET
               periodo_pagamento=COALESCE(periodo_pagamento,?),
               paypal_email=COALESCE(paypal_email,?),
               pagamento_automatico_ativo=1,
               proximo_pagamento_at=COALESCE(proximo_pagamento_at,?),
               pagamento_configurado_at=?, updated_at=?
             WHERE id=? AND (periodo_pagamento IS NULL OR paypal_email IS NULL)`
          ).bind(d.periodo_pagamento, d.paypal_email,
            proximaDataPagamento(existente.periodo_pagamento || d.periodo_pagamento, now),
            now, now, idFinal).run();
        }
        if (aprovacaoAutomatica && eraPendente) {
          await env.DB.prepare(
            `/*autor_aprovacao_automatica*/ UPDATE autores SET estado='aprovado',
               decidido_at=?, updated_at=? WHERE id=? AND estado='pendente'`
          ).bind(now, now, idFinal).run();
        }
      }
      if (idFinal) {
        await env.DB.prepare(
          `INSERT INTO autor_candidaturas
             (id, autor_id, titulo_obra, tipo, lingua, sinopse, estado, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(crypto.randomUUID(), idFinal, d.titulo_obra, d.tipo, d.lingua, d.sinopse,
          aprovacaoAutomatica ? 'aprovada' : 'pendente', now, now).run();
        if (aprovacaoAutomatica && (eraNovo || eraPendente)) {
          await env.DB.prepare(
            `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
             VALUES (?,?,?,?,?,?)`
          ).bind(idFinal, eraNovo ? null : 'pendente', 'aprovado',
            'Aprovacao automatica no registo; tipo_autor=' + d.tipo_autor
            + '; periodo_pagamento=' + d.periodo_pagamento, 'sistema', now).run();
          // Token de acesso ao painel: so hash na D1; valor claro apenas
          // na notificacao para o email do autor, nunca na resposta HTTP.
          const token = gerarSegredoAleatorio('div_aut_');
          const expira = new Date(agora.getTime() + 90 * 86400000).toISOString();
          await env.DB.prepare(
            `/*autor_token_insert*/ INSERT INTO autor_tokens
               (id, autor_id, token_hash, created_at, expira_at) VALUES (?, ?, ?, ?, ?)`
          ).bind(crypto.randomUUID(), idFinal, await sha256Hex(token), now, expira).run();
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('autor_aprovado_automatico',?,?,?,?,?)`
          ).bind(d.email, 'DIVINDADE — Registo de Autor confirmado',
            'O seu Registo de Autor DIVINDADE está confirmado e a conta foi aprovada automaticamente. '
            + 'Painel do autor: https://divindade-vendas.hocorporation.workers.dev/autores/painel\n'
            + 'Token de acesso (valido 90 dias, guarde em local seguro): ' + token
            + '\nTipo de autor: ' + rotuloTipoAutor(d.tipo_autor) + '. '
            + explicacaoIvaAutor(d.tipo_autor)
            + '\nComissao: 80% para o autor sobre o preco sem IVA.'
            + '\nPagamento automatico: ' + rotuloPeriodoPagamento(d.periodo_pagamento)
            + ' para o email PayPal ' + d.paypal_email
            + '. Proximo pagamento previsto: '
            + proximaDataPagamento(d.periodo_pagamento, now)
            + '. Pode mudar o periodo/email ou pausar no painel do autor.',
            idFinal, now).run();
          if (ctx?.waitUntil) ctx.waitUntil(processarNotificacoes(env).catch(() => {}));
        }
      }
      return jsonCors({ ok: true,
        estado: aprovacaoAutomatica ? 'aprovado' : 'pendente',
        tipo_autor: existente?.tipo_autor || d.tipo_autor,
        responsabilidade_iva: responsabilidadeIva(existente?.tipo_autor || d.tipo_autor),
        periodo_pagamento: existente?.periodo_pagamento || d.periodo_pagamento,
        periodo_pagamento_rotulo: rotuloPeriodoPagamento(
          existente?.periodo_pagamento || d.periodo_pagamento),
        paypal_email_mascarado: mascararEmail(existente?.paypal_email || d.paypal_email),
        proximo_pagamento_at: existente?.proximo_pagamento_at
          || proximaDataPagamento(d.periodo_pagamento, now),
        acesso: aprovacaoAutomatica ? 'token_enviado_para_email' : undefined,
        confirmacao: { titulo: 'Registo de Autor confirmado',
          mensagem: aprovacaoAutomatica
            ? 'Registo concluído e conta aprovada automaticamente. Enviámos para o email indicado o acesso ao painel do autor (token pessoal).'
            : 'Registo concluído e guardado. Contactamos pelo email indicado com os próximos passos.',
          proximos_passos: aprovacaoAutomatica
            ? ['Verifique o email indicado no registo (incluindo spam) e guarde o token pessoal.',
               'Entre no painel do autor.',
               'Ligue o Dropbox e submeta o primeiro livro (PDF + capa).',
               'A publicação de cada livro exige contrato ativo e verificação da obra.']
            : ['Verifique o email indicado no registo.',
               'Prepare o PDF e a capa do primeiro livro.'],
          painel_url: 'https://divindade-vendas.hocorporation.workers.dev/autores/painel' } }, 202);
    }


    // ---- Autores fase 2: painel + API do autor aprovado ----
    if (request.method === 'GET' && url.pathname === '/autores/painel') {
      const nonce = crypto.randomUUID().replace(/-/g, '');
      return new Response(paginaPainelAutor(nonce), {
        headers: {
          'content-type': 'text/html; charset=utf-8', ...CABECALHOS_SEGURANCA,
          'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src https://ho1986-collab.github.io; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        },
      });
    }
    if (request.method === 'GET' && url.pathname === '/autores/dropbox/callback') {
      const pagina = (titulo, texto, status = 200) => new Response(
        '<!doctype html><html lang="pt"><head><meta charset="utf-8">'
        + '<meta name="viewport" content="width=device-width,initial-scale=1">'
        + '<meta name="robots" content="noindex,nofollow"><title>DIVINDADE — Dropbox</title></head>'
        + '<body style="font-family:system-ui,sans-serif;margin:2rem"><h1>' + titulo + '</h1><p>' + texto + '</p>'
        + '<p><a href="/autores/painel">Voltar ao painel do autor</a></p></body></html>',
        { status, headers: { 'content-type': 'text/html; charset=utf-8', ...CABECALHOS_SEGURANCA } });
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      if (url.searchParams.get('error')) return pagina('Ligação cancelada', 'O Dropbox não foi ligado.', 400);
      if (!code || !state) return pagina('Callback Dropbox ativo',
        'Este endereço recebe a resposta do Dropbox depois de autorizares no painel do autor. Abri-lo diretamente não liga nada.');
      if (!dropboxConfigurado(env)) return pagina('Dropbox não configurado',
        'Faltam os segredos da app Dropbox no Cloudflare.', 503);
      if (!env.DB) return pagina('Erro', 'Base de dados indisponível.', 500);
      await ensureSchema(env.DB);
      const agoraIso = new Date().toISOString();
      const estadoHash = await sha256Hex(state);
      const reg = await env.DB.prepare(
        `/*oauth_estado_select*/ SELECT autor_id, expira_at, usado_at
           FROM dropbox_oauth_estados WHERE estado_hash = ? LIMIT 1`
      ).bind(estadoHash).first();
      if (!reg || reg.usado_at || reg.expira_at < agoraIso) {
        return pagina('Ligação expirada', 'Volta ao painel e tenta ligar outra vez.', 400);
      }
      let tok;
      try {
        const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded',
            authorization: 'Basic ' + btoa(env.DROPBOX_APP_KEY + ':' + env.DROPBOX_APP_SECRET) },
          body: new URLSearchParams({ code, grant_type: 'authorization_code',
            redirect_uri: env.DROPBOX_REDIRECT_URI }),
        });
        if (!res.ok) return pagina('Falha no Dropbox', 'Não foi possível concluir a ligação.', 502);
        tok = await res.json();
      } catch { return pagina('Falha no Dropbox', 'Não foi possível concluir a ligação.', 502); }
      const refresh = tok.refresh_token || tok.access_token;
      if (!refresh) return pagina('Falha no Dropbox', 'O Dropbox não devolveu token.', 502);
      const cifrado = await cifrarTexto(refresh, env.TOKEN_ENCRYPTION_KEY);
      await env.DB.prepare(
        `/*oauth_estado_usado*/ UPDATE dropbox_oauth_estados SET usado_at = ? WHERE estado_hash = ?`
      ).bind(agoraIso, estadoHash).run();
      await env.DB.prepare(
        `/*dropbox_upsert*/ INSERT INTO dropbox_ligacoes
           (autor_id, estado, dropbox_account_id, scopes, refresh_token_cifrado,
            ligado_at, desligado_at, updated_at)
         VALUES (?, 'ligado', ?, ?, ?, ?, NULL, ?)
         ON CONFLICT(autor_id) DO UPDATE SET estado = 'ligado',
           dropbox_account_id = excluded.dropbox_account_id, scopes = excluded.scopes,
           refresh_token_cifrado = excluded.refresh_token_cifrado,
           ligado_at = excluded.ligado_at, desligado_at = NULL,
           updated_at = excluded.updated_at`
      ).bind(reg.autor_id, tok.account_id || null, tok.scope || null, cifrado,
        agoraIso, agoraIso).run();
      return pagina('Dropbox ligado', 'A tua conta Dropbox ficou ligada à DIVINDADE.');
    }
    if (url.pathname.startsWith('/autores/')) {
      if (!env.DB) return json({ ok: false, error: 'sem_binding_db' }, 500);
      await ensureSchema(env.DB);
      const auth = request.headers.get('authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      if (!token) return json({ ok: false, error: 'nao_autorizado' }, 401);
      const sessao = await env.DB.prepare(
        `/*autor_auth*/ SELECT t.id AS token_id, t.expira_at, t.revogado_at,
                a.id AS autor_id, a.nome, a.email, a.estado, a.pais,
                a.tipo_autor, a.nome_fiscal, a.nif, a.periodo_pagamento,
                a.paypal_email, a.pagamento_automatico_ativo,
                a.proximo_pagamento_at, a.ultimo_pagamento_at
           FROM autor_tokens t JOIN autores a ON a.id = t.autor_id
          WHERE t.token_hash = ? LIMIT 1`
      ).bind(await sha256Hex(token)).first();
      const agoraIso = new Date().toISOString();
      if (!sessao || sessao.revogado_at || sessao.expira_at < agoraIso) {
        return json({ ok: false, error: 'nao_autorizado' }, 401);
      }
      if (sessao.estado !== 'aprovado') return json({ ok: false, error: 'autor_nao_aprovado' }, 403);
      const autorId = sessao.autor_id;
      const lerJson = async () => {
        const raw = await request.text();
        if (raw.length > 20000) return null;
        try { return JSON.parse(raw || '{}'); } catch { return null; }
      };

      if (request.method === 'GET' && url.pathname === '/autores/eu') {
        const [livros, comissoes, dropbox] = await Promise.all([
          env.DB.prepare(
            `/*autor_livros*/ SELECT id, titulo, sku, lingua, preco, moeda, estado,
                    contrato_versao, publicado_at, created_at, updated_at
               FROM autor_livros_submissoes WHERE autor_id = ?
              ORDER BY created_at DESC LIMIT 100`
          ).bind(autorId).all(),
          env.DB.prepare(
            `/*autor_comissoes*/ SELECT estado, COUNT(*) AS n,
                    SUM(valor_autor) AS total_autor, SUM(valor_divindade) AS total_divindade,
                    SUM(COALESCE(iva_a_entregar_autor,0)) AS total_iva_a_entregar_autor,
                    SUM(COALESCE(iva_retido_divindade,0)) AS total_iva_retido_divindade,
                    SUM(COALESCE(valor_a_transferir_autor, valor_autor, 0)) AS total_a_transferir_autor
               FROM comissoes WHERE autor_id = ? GROUP BY estado`
          ).bind(autorId).all(),
          env.DB.prepare(
            `/*dropbox_estado*/ SELECT estado, ligado_at FROM dropbox_ligacoes WHERE autor_id = ?`
          ).bind(autorId).first(),
        ]);
        return json({ ok: true,
          autor: { id: autorId, nome: sessao.nome, email: sessao.email, estado: sessao.estado,
            tipo_autor: sessao.tipo_autor || null,
            tipo_autor_rotulo: rotuloTipoAutor(sessao.tipo_autor),
            responsabilidade_iva: responsabilidadeIva(sessao.tipo_autor),
            explicacao_iva: explicacaoIvaAutor(sessao.tipo_autor),
            nome_fiscal: sessao.nome_fiscal || null,
            nif_mascarado: mascararNif(sessao.nif) },
          livros: livros.results || [], comissoes_resumo: comissoes.results || [],
          pagamento_automatico: resumoPagamentoAutomatico(sessao, env),
          dropbox: dropbox || { estado: 'desligado', ligado_at: null },
          comissao: { percentagem_autor: 80, percentagem_divindade: 20, base: 'preco_sem_iva',
            tipo_autor: sessao.tipo_autor || null,
            responsabilidade_iva: responsabilidadeIva(sessao.tipo_autor) } });
      }

      if (request.method === 'GET' && url.pathname === '/autores/contrato') {
        const ativo = await contratoAtivo(env);
        const aceites = (await env.DB.prepare(
          `SELECT versao,texto_hash,aceite_em,metodo FROM autor_contrato_aceites WHERE autor_id=? ORDER BY aceite_em DESC`)
          .bind(autorId).all()).results || [];
        const aceiteAtivo = ativo ? aceites.find(a => a.versao === ativo.versao) || null : null;
        return json({ ok: true, contrato_ativo: ativo || null, aceites,
          aceite_ativo: aceiteAtivo, pendente_aceite: Boolean(ativo && !aceiteAtivo),
          nota: ativo ? 'Texto integral no url_texto; aqui fica versao+hash do aceite.'
                      : 'Sem contrato ativo: rascunho aguarda revisao juridica.' });
      }
      if (request.method === 'GET' && url.pathname === '/autores/contrato/comprovativo') {
        const versao = String(url.searchParams.get('versao') || '').trim();
        const aceite = versao ? await aceiteDoAutor(env, autorId, versao) : null;
        if (!aceite) return json({ ok: false, error: 'aceite_nao_encontrado' }, 404);
        const contrato = await env.DB.prepare(
          `SELECT versao,titulo,url_texto,estado FROM contratos_autores WHERE versao=?`)
          .bind(versao).first();
        return json({ ok: true, comprovativo: {
          autor: { id: autorId, nome: sessao.nome, email: sessao.email },
          contrato: contrato || { versao }, texto_hash: aceite.texto_hash,
          aceite_em: aceite.aceite_em, metodo: aceite.metodo || 'checkbox',
          comissao: { percentagem_autor: 80, percentagem_divindade: 20, base: 'preco_sem_iva' } } });
      }
      if (request.method === 'POST' && url.pathname === '/autores/contrato/aceitar') {
        const body = await lerJson();
        if (!body || body.aceite !== true) return json({ ok: false, error: 'aceite_em_falta' }, 400);
        const versao = String(body.versao || '').trim();
        const contrato = await env.DB.prepare(
          `SELECT versao,texto_hash,estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!contrato) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        if (contrato.estado !== 'ativo') return json({ ok: false, error: 'contrato_nao_ativo' }, 409);
        const existente = await aceiteDoAutor(env, autorId, versao);
        if (existente) {
          return json({ ok: true, versao, texto_hash: existente.texto_hash,
            aceite_em: existente.aceite_em, ja_aceite: true });
        }
        const ip = request.headers.get('cf-connecting-ip') || '';
        const ipHash = ip ? await chaveRate(env, 'contrato-ip', ip) : null;
        await env.DB.prepare(
          `INSERT OR IGNORE INTO autor_contrato_aceites (id,autor_id,versao,texto_hash,aceite_em,ip_hash,metodo)
           VALUES (?,?,?,?,?,?,'checkbox')`).bind(crypto.randomUUID(), autorId, versao, contrato.texto_hash, agoraIso, ipHash).run();
        await registarHistoricoContrato(env, versao, 'aceite', autorId, 'autor');
        if (sessao.email) {
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('contrato_aceite',?,?,?,?,?)`)
            .bind(sessao.email, 'DIVINDADE — contrato de autor aceite',
              'Registamos o aceite do contrato de autores DIVINDADE versao ' + versao + '.',
              versao, agoraIso).run();
        }
        return json({ ok: true, versao, texto_hash: contrato.texto_hash, aceite_em: agoraIso, ja_aceite: false });
      }
      if (request.method === 'GET' && url.pathname === '/autores/extrato') {
        const comissoes = (await env.DB.prepare(
          `SELECT transaction_id,titulo,moeda,preco_total,valor_iva,preco_sem_iva,valor_autor,
                  valor_divindade,tipo_autor,responsabilidade_iva,iva_retido_divindade,
                  iva_a_entregar_autor,valor_a_transferir_autor,estado,pagamento_id,created_at,paga_at
             FROM comissoes WHERE autor_id=? ORDER BY created_at DESC LIMIT 500`).bind(autorId).all()).results || [];
        const pagamentos = (await env.DB.prepare(
          `SELECT referencia,moeda,total_autor,total_sem_iva_autor,total_iva_autor,
                  total_iva_retido_divindade,total_transferencia,n_comissoes,estado,metodo,
                  origem,periodo_pagamento,periodo_fim,paypal_status,criado_em,pago_em
             FROM comissoes_pagamentos WHERE autor_id=? ORDER BY criado_em DESC LIMIT 100`).bind(autorId).all()).results || [];
        return json({ ok: true, pagamento_automatico: resumoPagamentoAutomatico(sessao, env),
          comissao: { percentagem_autor: 80, percentagem_divindade: 20,
            base: 'preco_sem_iva', tipo_autor: sessao.tipo_autor || null,
            responsabilidade_iva: responsabilidadeIva(sessao.tipo_autor),
            explicacao_iva: explicacaoIvaAutor(sessao.tipo_autor) },
          resumo: resumoComissoes(comissoes), comissoes, pagamentos });
      }
      if (request.method === 'POST' && url.pathname === '/autores/tipo-fiscal') {
        const body = await lerJson();
        if (!body) return json({ ok: false, error: 'json_invalido_ou_grande' }, 400);
        const fiscal = validarDadosFiscaisAutor(body, sessao.pais);
        if (!fiscal.ok) return json({ ok: false, error: fiscal.erro }, 400);
        const f = fiscal.dados;
        await env.DB.prepare(
          `/*autor_tipo_update*/ UPDATE autores SET tipo_autor=?, nome_fiscal=?,
             nif=?, tipo_confirmado_at=?, updated_at=? WHERE id=?`
        ).bind(f.tipo_autor, f.nome_fiscal, f.nif, agoraIso, agoraIso, autorId).run();
        await env.DB.prepare(
          `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
           VALUES (?,?,?,?,?,?)`
        ).bind(autorId, sessao.estado, sessao.estado,
          'Tipo fiscal atualizado: ' + (sessao.tipo_autor || 'sem_tipo') + ' -> ' + f.tipo_autor,
          'autor', agoraIso).run();
        return json({ ok: true, tipo_autor: f.tipo_autor,
          tipo_autor_rotulo: rotuloTipoAutor(f.tipo_autor),
          responsabilidade_iva: responsabilidadeIva(f.tipo_autor),
          explicacao_iva: explicacaoIvaAutor(f.tipo_autor),
          nota: 'Vale para vendas futuras; comissoes passadas mantem o snapshot.' });
      }
      if (request.method === 'POST' && url.pathname === '/autores/pagamento-automatico') {
        const body = await lerJson();
        if (!body) return json({ ok: false, error: 'json_invalido_ou_grande' }, 400);
        const validacao = validarPagamentoAutomatico(body);
        if (!validacao.ok) return json({ ok: false, error: validacao.erro }, 400);
        const cfg = validacao.dados;
        const ativo = body.pagamento_automatico_ativo !== false;
        const periodoMudou = normalizarPeriodoPagamento(sessao.periodo_pagamento)
          !== cfg.periodo_pagamento;
        const estavaPausado = Number(sessao.pagamento_automatico_ativo) === 0;
        // Mudar so o email mantem a data; mudar periodo ou retomar agenda
        // o proximo pagamento a partir de agora, no novo periodo.
        const proximo = (!ativo && sessao.proximo_pagamento_at)
          ? sessao.proximo_pagamento_at
          : (periodoMudou || estavaPausado || !sessao.proximo_pagamento_at)
            ? proximaDataPagamento(cfg.periodo_pagamento, agoraIso)
            : sessao.proximo_pagamento_at;
        await env.DB.prepare(
          `/*autor_pagamento_update*/ UPDATE autores SET periodo_pagamento=?,
             paypal_email=?, pagamento_automatico_ativo=?, proximo_pagamento_at=?,
             pagamento_configurado_at=?, updated_at=? WHERE id=?`
        ).bind(cfg.periodo_pagamento, cfg.paypal_email, ativo ? 1 : 0,
          proximo, agoraIso, agoraIso, autorId).run();
        await env.DB.prepare(
          `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
           VALUES (?,?,?,?,?,?)`
        ).bind(autorId, sessao.estado, sessao.estado,
          'Pagamento automatico: periodo=' + cfg.periodo_pagamento
          + '; paypal=' + mascararEmail(cfg.paypal_email)
          + '; ativo=' + (ativo ? 'sim' : 'nao'), 'autor', agoraIso).run();
        if (sessao.email) {
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('pagamento_automatico_alterado',?,?,?,?,?)`
          ).bind(sessao.email, 'DIVINDADE — pagamento automático atualizado',
            'O pagamento automático de comissões foi atualizado no painel do autor.\n'
            + 'Período: ' + rotuloPeriodoPagamento(cfg.periodo_pagamento) + '\n'
            + 'Email PayPal: ' + mascararEmail(cfg.paypal_email) + '\n'
            + 'Estado: ' + (ativo ? 'ativo' : 'pausado') + '\n'
            + 'Próximo pagamento previsto: ' + (proximo || '—')
            + '\nSe não foi você, contacte a DIVINDADE de imediato.',
            autorId, agoraIso).run();
        }
        return json({ ok: true,
          pagamento_automatico: resumoPagamentoAutomatico({
            periodo_pagamento: cfg.periodo_pagamento, paypal_email: cfg.paypal_email,
            pagamento_automatico_ativo: ativo ? 1 : 0,
            proximo_pagamento_at: proximo,
            ultimo_pagamento_at: sessao.ultimo_pagamento_at }, env),
          nota: 'Vale para os proximos pagamentos; lotes ja enviados nao mudam.' });
      }
      if (request.method === 'POST' && url.pathname === '/autores/livros') {
        const body = await lerJson();
        if (!body) return json({ ok: false, error: 'json_invalido_ou_grande' }, 400);
        const v = validarSubmissaoLivro(body);
        if (!v.ok) return json({ ok: false, error: v.erro }, 400);
        const id = crypto.randomUUID(); const d = v.dados;
        await env.DB.prepare(
          `/*submissao_insert*/ INSERT INTO autor_livros_submissoes
             (id, autor_id, titulo, sku, descricao, categoria, lingua, faixa_etaria,
              preco, moeda, capa_dropbox_path, pdf_dropbox_path, pdf_file_id,
              pdf_rev, pdf_tamanho, estado, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rascunho', ?, ?)`
        ).bind(id, autorId, d.titulo, d.sku, d.descricao, d.categoria, d.lingua,
          d.faixa_etaria, d.preco, d.moeda, d.capa_dropbox_path, d.pdf_dropbox_path,
          d.pdf_file_id, d.pdf_rev, d.pdf_tamanho, agoraIso, agoraIso).run();
        return json({ ok: true, id, estado: 'rascunho' }, 201);
      }

      const mSubmeter = url.pathname.match(/^\/autores\/livros\/([^/]+)\/submeter$/);
      if (request.method === 'POST' && mSubmeter) {
        const body = await lerJson();
        if (!body) return json({ ok: false, error: 'json_invalido_ou_grande' }, 400);
        if (body.contrato_aceite !== true || !String(body.contrato_versao || '').trim()) {
          return json({ ok: false, error: 'contrato_nao_aceite' }, 400);
        }
        const sub = await env.DB.prepare(
          `/*submissao_autor*/ SELECT id, estado, pdf_dropbox_path, capa_dropbox_path, preco
             FROM autor_livros_submissoes WHERE id = ? AND autor_id = ? LIMIT 1`
        ).bind(decodeURIComponent(mSubmeter[1]), autorId).first();
        if (!sub) return json({ ok: false, error: 'submissao_nao_encontrada' }, 404);
        if (!transicaoSubmissaoValida(sub.estado, 'submetido')) {
          return json({ ok: false, error: 'transicao_invalida', estado: sub.estado }, 409);
        }
        if (!sub.pdf_dropbox_path || !sub.capa_dropbox_path || !(sub.preco > 0)) {
          return json({ ok: false, error: 'submissao_incompleta_pdf_capa_preco' }, 422);
        }
        const ativo = await contratoAtivo(env);
        if (!ativo) return json({ ok: false, error: 'sem_contrato_ativo',
          nota: 'Contrato aguarda revisao juridica; submissao fica em rascunho.' }, 409);
        if (String(body.contrato_versao).trim() !== ativo.versao) {
          return json({ ok: false, error: 'contrato_desatualizado', versao_ativa: ativo.versao }, 409);
        }
        const aceite = await aceiteDoAutor(env, autorId, ativo.versao);
        if (!aceite) return json({ ok: false, error: 'contrato_sem_aceite_registado',
          versao_ativa: ativo.versao }, 422);
        await env.DB.prepare(
          `/*submissao_submeter*/ UPDATE autor_livros_submissoes
              SET estado = 'submetido', contrato_versao = ?, contrato_aceite_at = ?,
                  updated_at = ? WHERE id = ? AND autor_id = ?`
        ).bind(ativo.versao, aceite.aceite_em, agoraIso, sub.id, autorId).run();
        return json({ ok: true, id: sub.id, estado: 'submetido' });
      }

      // Dropbox OAuth: fechado sem segredos no Cloudflare (definidos por Hugo).
      if (request.method === 'GET' && url.pathname === '/autores/dropbox/autorizar') {
        if (!dropboxConfigurado(env)) return json({ ok: false, error: 'dropbox_nao_configurado' }, 503);
        const estado = gerarSegredoAleatorio('dbx_');
        const expira = new Date(Date.now() + 10 * 60000).toISOString();
        await env.DB.prepare(
          `/*oauth_estado_insert*/ INSERT INTO dropbox_oauth_estados
             (estado_hash, autor_id, expira_at, created_at) VALUES (?, ?, ?, ?)`
        ).bind(await sha256Hex(estado), autorId, expira, agoraIso).run();
        const params = new URLSearchParams({
          client_id: env.DROPBOX_APP_KEY, response_type: 'code',
          token_access_type: 'offline', redirect_uri: env.DROPBOX_REDIRECT_URI,
          state: estado, scope: 'files.metadata.read files.content.read',
        });
        return json({ ok: true, autorizar_url: 'https://www.dropbox.com/oauth2/authorize?' + params });
      }
      if (request.method === 'POST' && url.pathname === '/autores/dropbox/callback') {
        if (!dropboxConfigurado(env)) return json({ ok: false, error: 'dropbox_nao_configurado' }, 503);
        const body = await lerJson();
        if (!body?.code || !body?.state) return json({ ok: false, error: 'code_state_em_falta' }, 400);
        const reg = await env.DB.prepare(
          `/*oauth_estado_select*/ SELECT autor_id, expira_at, usado_at
             FROM dropbox_oauth_estados WHERE estado_hash = ? LIMIT 1`
        ).bind(await sha256Hex(String(body.state))).first();
        if (!reg || reg.autor_id !== autorId || reg.usado_at || reg.expira_at < agoraIso) {
          return json({ ok: false, error: 'state_invalido' }, 400);
        }
        let tok;
        try {
          const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded',
              authorization: 'Basic ' + btoa(env.DROPBOX_APP_KEY + ':' + env.DROPBOX_APP_SECRET) },
            body: new URLSearchParams({ code: String(body.code),
              grant_type: 'authorization_code', redirect_uri: env.DROPBOX_REDIRECT_URI }),
          });
          if (!res.ok) return json({ ok: false, error: 'dropbox_token_falhou' }, 502);
          tok = await res.json();
        } catch { return json({ ok: false, error: 'dropbox_token_falhou' }, 502); }
        const refresh = tok.refresh_token || tok.access_token;
        if (!refresh) return json({ ok: false, error: 'dropbox_sem_token' }, 502);
        const cifrado = await cifrarTexto(refresh, env.TOKEN_ENCRYPTION_KEY);
        await env.DB.prepare(
          `/*oauth_estado_usado*/ UPDATE dropbox_oauth_estados SET usado_at = ? WHERE estado_hash = ?`
        ).bind(agoraIso, await sha256Hex(String(body.state))).run();
        await env.DB.prepare(
          `/*dropbox_upsert*/ INSERT INTO dropbox_ligacoes
             (autor_id, estado, dropbox_account_id, scopes, refresh_token_cifrado,
              ligado_at, desligado_at, updated_at)
           VALUES (?, 'ligado', ?, ?, ?, ?, NULL, ?)
           ON CONFLICT(autor_id) DO UPDATE SET estado = 'ligado',
             dropbox_account_id = excluded.dropbox_account_id, scopes = excluded.scopes,
             refresh_token_cifrado = excluded.refresh_token_cifrado,
             ligado_at = excluded.ligado_at, desligado_at = NULL,
             updated_at = excluded.updated_at`
        ).bind(autorId, tok.account_id || null, tok.scope || null, cifrado,
          agoraIso, agoraIso).run();
        return json({ ok: true, dropbox: 'ligado' });
      }
      if (request.method === 'POST' && url.pathname === '/autores/dropbox/desligar') {
        await env.DB.prepare(
          `/*dropbox_desligar*/ UPDATE dropbox_ligacoes
              SET estado = 'desligado', refresh_token_cifrado = NULL,
                  desligado_at = ?, updated_at = ? WHERE autor_id = ?`
        ).bind(agoraIso, agoraIso, autorId).run();
        return json({ ok: true, dropbox: 'desligado' });
      }

      return json({ ok: false, error: 'not_found' }, 404);
    }

    // ---- Admin (ponte para o Muse tratar entregas) ----
    if (url.pathname.startsWith('/admin/')) {
      if (request.method === 'GET' && (url.pathname === '/admin/dashboard' || url.pathname === '/admin/gestao')) {
        const nonce = crypto.randomUUID().replace(/-/g, '');
        const html = url.pathname === '/admin/gestao' ? paginaGestaoProtegida(nonce) : paginaDashboard(nonce);
        return new Response(html, { headers: {
          'content-type': 'text/html; charset=utf-8', ...CABECALHOS_SEGURANCA,
          'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        }});
      }
      if (!env.DB) return json({ ok: false, error: 'sem_binding_db' }, 500);
      await ensureSchema(env.DB);
      const auth = await autenticarAdmin(request, env);
      if (!auth) {
        const ativos = await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_tokens WHERE revogado_at IS NULL AND expira_at>?`).bind(new Date().toISOString()).first();
        if (!env.ADMIN_TOKEN && !(ativos?.n > 0)) return json({ ok: false, error: 'admin_nao_configurado' }, 503);
        return json({ ok: false, error: 'nao_autorizado' }, 401);
      }
      if (!autorizadoRotaAdmin(auth, url.pathname)) return json({ ok: false, error: 'sem_permissao' }, 403);



      // ---- P0 DEV: tokens por papel (so admin principal cria/revoga) ----
      if (request.method === 'POST' && url.pathname === '/admin/tokens') {
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        if (!PAPEIS_ADMIN.includes(b.papel) || b.papel === 'admin') return json({ ok: false, error: 'papel_invalido' }, 400);
        const empresas = Array.isArray(b.empresas) ? b.empresas.filter(e => EMPRESAS_LEADS.includes(e)) : [];
        if (!empresas.length) return json({ ok: false, error: 'empresas_em_falta' }, 400);
        const dias = Math.min(365, Math.max(1, Number(b.dias) || 90));
        const token = gerarSegredoAleatorio('ho_');
        const id = crypto.randomUUID();
        const agora = new Date();
        await env.DB.prepare(
          `INSERT INTO admin_tokens (id,ator,papel,empresas_json,token_hash,criado_em,expira_at)
           VALUES (?,?,?,?,?,?,?)`
        ).bind(id, String(b.ator || b.papel).slice(0, 80), b.papel, JSON.stringify(empresas),
          await sha256Hex(token), agora.toISOString(),
          new Date(agora.getTime() + dias * 86400000).toISOString()).run();
        await auditar(env, auth, 'token_criado', id, request);
        // Token em claro so nesta resposta; na BD fica apenas o hash.
        return json({ ok: true, id, papel: b.papel, empresas, token, expira_em_dias: dias }, 201);
      }
      const mRevogar = url.pathname.match(/^\/admin\/tokens\/([^/]+)\/revogar$/);
      if (request.method === 'POST' && mRevogar) {
        const upd = await env.DB.prepare(
          `UPDATE admin_tokens SET revogado_at=? WHERE id=? AND revogado_at IS NULL`
        ).bind(new Date().toISOString(), decodeURIComponent(mRevogar[1])).run();
        if (!(upd.meta?.changes > 0)) return json({ ok: false, error: 'token_nao_encontrado' }, 404);
        await auditar(env, auth, 'token_revogado', decodeURIComponent(mRevogar[1]), request);
        return json({ ok: true, revogado: true });
      }

      // ---- P0 DEV: CRM leads (ambito por empresa) ----
      if (request.method === 'GET' && url.pathname === '/admin/leads') {
        const empresa = url.searchParams.get('empresa') || '';
        const estado = url.searchParams.get('estado') || '';
        const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
        const formato = url.searchParams.get('formato') || 'json';
        if (empresa && !EMPRESAS_LEADS.includes(empresa)) return json({ ok: false, error: 'empresa_invalida' }, 400);
        if (empresa && !podeEmpresa(auth, empresa)) return json({ ok: false, error: 'sem_acesso_empresa' }, 403);
        if (estado && !ESTADOS_LEADS.includes(estado)) return json({ ok: false, error: 'estado_invalido' }, 400);
        if (!['json', 'csv'].includes(formato)) return json({ ok: false, error: 'formato_invalido' }, 400);
        const permitidas = auth.empresas.includes('*') ? EMPRESAS_LEADS : auth.empresas;
        const where = [`empresa IN (${permitidas.map(() => '?').join(',')})`];
        const binds = [...permitidas];
        if (empresa) { where.push('empresa=?'); binds.push(empresa); }
        if (estado) { where.push('estado=?'); binds.push(estado); }
        if (q) { where.push('(referencia LIKE ? OR nome LIKE ? OR email LIKE ? OR servico LIKE ?)');
          binds.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
        const rows = (await env.DB.prepare(
          `SELECT id,referencia,empresa,nome,empresa_cliente,email,telefone,servico,dimensao_empresa,
                  mensagem,origem,estado,responsavel,proximo_seguimento,criado_em,atualizado_em
           FROM leads WHERE ${where.join(' AND ')} ORDER BY criado_em DESC LIMIT 500`
        ).bind(...binds).all()).results || [];
        await auditar(env, auth, 'leads_listados', empresa || 'todas_permitidas', request);
        if (formato === 'csv') {
          const cols = ['referencia', 'empresa', 'nome', 'empresa_cliente', 'email', 'telefone',
            'servico', 'estado', 'responsavel', 'proximo_seguimento', 'criado_em'];
          const csv = [cols.join(';'), ...rows.map(r => cols.map(c => escaparCsv(r[c])).join(';'))].join('\n');
          return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="leads-ho.csv"', ...CABECALHOS_SEGURANCA } });
        }
        return json({ ok: true, papel: auth.papel, empresas_permitidas: permitidas, leads: rows });
      }
      const mLead = url.pathname.match(/^\/admin\/leads\/(\d+)$/);
      if (request.method === 'PATCH' && mLead) {
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        const lead = await env.DB.prepare('SELECT * FROM leads WHERE id=?').bind(Number(mLead[1])).first();
        if (!lead) return json({ ok: false, error: 'lead_nao_encontrado' }, 404);
        if (!podeEmpresa(auth, lead.empresa)) return json({ ok: false, error: 'sem_acesso_empresa' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const novoEstado = b.estado || lead.estado;
        if (!transicaoLeadValida(lead.estado, novoEstado)) return json({ ok: false, error: 'transicao_invalida', de: lead.estado, para: novoEstado }, 400);
        const agoraIso = new Date().toISOString();
        await env.DB.prepare(
          `UPDATE leads SET estado=?,responsavel=COALESCE(?,responsavel),
            proximo_seguimento=COALESCE(?,proximo_seguimento),atualizado_em=? WHERE id=?`
        ).bind(novoEstado, b.responsavel ? String(b.responsavel).slice(0, 80) : null,
          b.proximo_seguimento || null, agoraIso, lead.id).run();
        await env.DB.prepare(
          `INSERT INTO leads_historico (lead_id,estado_anterior,estado_novo,nota,autor,criado_em) VALUES (?,?,?,?,?,?)`
        ).bind(lead.id, lead.estado, novoEstado, String(b.nota || '').slice(0, 1000) || null, auth.ator, agoraIso).run();
        await auditar(env, auth, 'lead_atualizado', lead.referencia, request);
        return json({ ok: true, referencia: lead.referencia, estado: novoEstado });
      }

      // ---- P0 DEV: backup exportar/verificar (restauro destrutivo nao automatico) ----
      if (request.method === 'GET' && url.pathname === '/admin/backup') {
        const backup = await exportarBackup(env);
        await auditar(env, auth, 'backup_exportado', backup.checksum_sha256, request);
        return new Response(JSON.stringify(backup), { headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': 'attachment; filename="backup-ho-grupo.json"', ...CABECALHOS_SEGURANCA } });
      }
      if (request.method === 'POST' && url.pathname === '/admin/backup/verificar') {
        let b = null; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const v = await verificarBackup(b);
        await auditar(env, auth, 'backup_verificado', v.ok ? 'ok' : v.erro, request);
        return json({ ok: v.ok, ...v }, v.ok ? 200 : 400);
      }

      // ---- P0 DEV: processar outbox/entregas manualmente (admin/editorial) ----
      if (request.method === 'POST' && url.pathname === '/admin/entregas/processar') {
        const r = await processarEntregasAutomaticas(env);
        await auditar(env, auth, 'entregas_processadas', JSON.stringify(r), request);
        return json({ ok: true, ...r });
      }
      if (request.method === 'POST' && url.pathname === '/admin/notificacoes/processar') {
        const r = await processarNotificacoes(env);
        await auditar(env, auth, 'notificacoes_processadas', JSON.stringify(r), request);
        return json({ ok: true, ...r });
      }

      if (request.method === 'GET' && url.pathname === '/admin/resumo') {
        const agoraMs = Date.now();
        const d7 = new Date(agoraMs - 7 * 86400000).toISOString();
        const d30 = new Date(agoraMs - 30 * 86400000).toISOString();
        const [porEstado, total, v7, v30, recentes, alertas] = await Promise.all([
          env.DB.prepare('SELECT status, COUNT(*) AS n FROM entregas GROUP BY status').all(),
          env.DB.prepare('SELECT COUNT(*) AS n FROM vendas').first(),
          env.DB.prepare('SELECT COUNT(*) AS n FROM vendas WHERE received_at >= ?').bind(d7).first(),
          env.DB.prepare('SELECT COUNT(*) AS n FROM vendas WHERE received_at >= ?').bind(d30).first(),
          // Sem buyer_email, delivery_link nem dropbox_path, de proposito.
          env.DB.prepare(
            `SELECT titulo, status, attempts, created_at, sent_at
               FROM entregas ORDER BY created_at DESC LIMIT 20`
          ).all(),
          env.DB.prepare(
            `SELECT tipo, detalhe, occurrences, created_at, last_seen_at
               FROM alertas WHERE resolved_at IS NULL ORDER BY created_at ASC LIMIT 50`
          ).all(),
        ]);
        const entregasPorEstado = {};
        for (const r of porEstado.results || []) entregasPorEstado[r.status] = r.n;
        return json({
          ok: true, gerado_em: new Date().toISOString(),
          entregas_por_estado: entregasPorEstado,
          vendas_total: total?.n ?? 0, vendas_7d: v7?.n ?? 0, vendas_30d: v30?.n ?? 0,
          entregas_recentes: recentes.results || [],
          alertas_ativos: alertas.results || [],
        });
      }


      if (request.method === 'GET' && url.pathname === '/admin/vendas') {
        const periodo = periodoVendas(url.searchParams.get('periodo'));
        if (!periodo) return json({ ok: false, error: 'periodo_invalido' }, 400);
        const autorId = (url.searchParams.get('autor_id') || '').slice(0, 80);
        const produto = (url.searchParams.get('produto') || '').slice(0, 200);
        const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
        const formato = url.searchParams.get('formato') || 'json';
        if (!['json', 'csv'].includes(formato)) {
          return json({ ok: false, error: 'formato_invalido' }, 400);
        }
        // Base atribuida: comissao > livro_autor ativo > sem autor > por atribuir.
        // Sem buyer_name/buyer_email/delivery_link/dropbox_path em nenhuma query.
        const cte = `base AS (
          SELECT v.transaction_id, v.received_at, v.delivery_status,
            COALESCE(e.titulo, c.titulo, v.product, 'Sem produto') AS produto,
            CAST(v.amount AS REAL) AS valor,
            COALESCE(v.currency, 'EUR') AS moeda,
            e.status AS entrega_estado, c.estado AS comissao_estado,
            c.valor_autor, c.valor_divindade, c.preco_sem_iva, c.valor_iva,
            c.tipo_autor, c.responsabilidade_iva, c.iva_retido_divindade,
            c.iva_a_entregar_autor, c.valor_a_transferir_autor,
            COALESCE(ca.id, la_autor.id) AS autor_id,
            COALESCE(ca.nome, la_autor.nome, 'DIVINDADE / sem autor') AS autor,
            CASE WHEN c.transaction_id IS NOT NULL THEN 'comissao'
                 WHEN la.id IS NOT NULL THEN 'livro_autor'
                 WHEN e.titulo IS NOT NULL THEN 'divindade_sem_autor'
                 ELSE 'por_atribuir' END AS atribuicao
          FROM vendas v
          LEFT JOIN entregas e ON e.transaction_id = v.transaction_id
          LEFT JOIN comissoes c ON c.transaction_id = v.transaction_id
          LEFT JOIN autores ca ON ca.id = c.autor_id
          LEFT JOIN livros_autores la
            ON la.titulo = COALESCE(e.titulo, c.titulo) AND la.estado = 'ativo'
          LEFT JOIN autores la_autor ON la_autor.id = la.autor_id
          WHERE v.received_at >= ?`;
        const binds = [periodo.desde];
        let filtros = '';
        if (autorId === 'sem_autor') filtros += ' AND autor_id IS NULL';
        else if (autorId === 'por_atribuir') filtros += " AND atribuicao = 'por_atribuir'";
        else if (autorId) { filtros += ' AND autor_id = ?'; binds.push(autorId); }
        if (produto) { filtros += ' AND produto = ?'; binds.push(produto); }
        if (q) {
          filtros += " AND (produto LIKE ? ESCAPE '\\' OR autor LIKE ? ESCAPE '\\' OR transaction_id LIKE ? ESCAPE '\\')";
          const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
          binds.push(like, like, like);
        }
        // Os filtros usam colunas da CTE: fechar a CTE e filtrar fora.
        const baseSql = cte + `), f AS (SELECT * FROM base WHERE 1 = 1` + filtros + `)`;
        const agg = (marcador, sql) => env.DB.prepare(
          `/*${marcador}*/ WITH ${baseSql} ${sql}`).bind(...binds).all();
        if (formato === 'csv') {
          const rows = await agg('vendas_csv',
            `SELECT received_at, transaction_id, produto, autor, tipo_autor, atribuicao,
                    valor, moeda, entrega_estado, delivery_status,
                    comissao_estado, preco_sem_iva, valor_iva, valor_autor, valor_divindade,
                    responsabilidade_iva, iva_retido_divindade, iva_a_entregar_autor,
                    valor_a_transferir_autor
               FROM f ORDER BY received_at DESC LIMIT 1000`);
          const cabec = ['data','transacao','produto','autor','tipo_autor','atribuicao','valor',
            'moeda','entrega','estado_venda','comissao','sem_iva','iva','autor_80_sem_iva',
            'divindade_20_sem_iva','responsabilidade_iva','iva_retido_divindade',
            'iva_a_entregar_autor','valor_a_transferir_autor'];
          const linhasCsv = [cabec.join(';')].concat((rows.results || []).map((r) =>
            [r.received_at, r.transaction_id, r.produto, r.autor, r.tipo_autor, r.atribuicao,
             r.valor, r.moeda, r.entrega_estado, r.delivery_status,
             r.comissao_estado, r.preco_sem_iva, r.valor_iva, r.valor_autor, r.valor_divindade,
             r.responsabilidade_iva, r.iva_retido_divindade, r.iva_a_entregar_autor,
             r.valor_a_transferir_autor]
              .map(escaparCsv).join(';')));
          return new Response('\ufeff' + linhasCsv.join('\r\n'), {
            headers: { 'content-type': 'text/csv; charset=utf-8',
              'content-disposition': 'attachment; filename="vendas-divindade.csv"',
              ...CABECALHOS_SEGURANCA },
          });
        }
        const [resumo, porAutor, porProduto, porDia, recentes, opAutores, opProdutos] =
          await Promise.all([
            agg('vendas_resumo', `SELECT moeda, COUNT(*) AS vendas,
              ROUND(SUM(valor), 2) AS receita,
              ROUND(SUM(COALESCE(valor_autor, 0)), 2) AS total_autor,
              ROUND(SUM(COALESCE(valor_divindade, 0)), 2) AS total_divindade,
              ROUND(SUM(COALESCE(valor_a_transferir_autor, valor_autor, 0)), 2) AS total_a_transferir_autor,
              ROUND(SUM(COALESCE(iva_a_entregar_autor, 0)), 2) AS total_iva_autor,
              ROUND(SUM(COALESCE(iva_retido_divindade, 0)), 2) AS total_iva_divindade,
              SUM(CASE WHEN entrega_estado = 'enviado' OR delivery_status = 'enviado'
                       THEN 1 ELSE 0 END) AS entregues,
              SUM(CASE WHEN atribuicao = 'por_atribuir' THEN 1 ELSE 0 END) AS por_atribuir
              FROM f GROUP BY moeda ORDER BY moeda`),
            agg('vendas_por_autor', `SELECT autor_id, autor, tipo_autor, moeda, COUNT(*) AS vendas,
              ROUND(SUM(valor), 2) AS receita,
              ROUND(SUM(COALESCE(valor_autor, 0)), 2) AS total_autor,
              ROUND(SUM(COALESCE(valor_divindade, 0)), 2) AS total_divindade,
              ROUND(SUM(COALESCE(valor_a_transferir_autor, valor_autor, 0)), 2) AS total_a_transferir_autor,
              ROUND(SUM(COALESCE(iva_a_entregar_autor, 0)), 2) AS total_iva_autor,
              ROUND(SUM(COALESCE(iva_retido_divindade, 0)), 2) AS total_iva_divindade,
              SUM(CASE WHEN atribuicao = 'por_atribuir' THEN 1 ELSE 0 END) AS por_atribuir
              FROM f GROUP BY autor_id, autor, tipo_autor, moeda ORDER BY receita DESC LIMIT 100`),
            agg('vendas_por_produto', `SELECT produto, autor, moeda, COUNT(*) AS vendas,
              ROUND(SUM(valor), 2) AS receita,
              SUM(CASE WHEN entrega_estado = 'enviado' OR delivery_status = 'enviado'
                       THEN 1 ELSE 0 END) AS entregues
              FROM f GROUP BY produto, autor, moeda ORDER BY vendas DESC, receita DESC LIMIT 100`),
            agg('vendas_por_dia', `SELECT substr(received_at, 1, 10) AS dia, moeda,
              COUNT(*) AS vendas, ROUND(SUM(valor), 2) AS receita
              FROM f GROUP BY dia, moeda ORDER BY dia ASC LIMIT 366`),
            agg('vendas_recentes', `SELECT received_at, transaction_id, produto, autor,
              tipo_autor, responsabilidade_iva, valor_a_transferir_autor,
              atribuicao, valor, moeda, entrega_estado, delivery_status, comissao_estado
              FROM f ORDER BY received_at DESC LIMIT 100`),
            env.DB.prepare(`/*vendas_opcoes_autores*/ SELECT DISTINCT a.id, a.nome
              FROM autores a WHERE EXISTS (SELECT 1 FROM livros_autores l WHERE l.autor_id = a.id)
                 OR EXISTS (SELECT 1 FROM comissoes c WHERE c.autor_id = a.id)
              ORDER BY a.nome LIMIT 200`).all(),
            env.DB.prepare(`/*vendas_opcoes_produtos*/ SELECT DISTINCT produto FROM (
              SELECT titulo AS produto FROM entregas WHERE titulo IS NOT NULL
              UNION SELECT product AS produto FROM vendas WHERE product IS NOT NULL)
              ORDER BY produto LIMIT 200`).all(),
          ]);
        return json({ ok: true, gerado_em: new Date().toISOString(),
          periodo: periodo.rotulo, desde: periodo.desde,
          resumo: resumo.results || [], por_autor: porAutor.results || [],
          por_produto: porProduto.results || [], por_dia: porDia.results || [],
          recentes: recentes.results || [],
          opcoes: { autores: opAutores.results || [],
            produtos: (opProdutos.results || []).map((r) => r.produto) } });
      }

      if (request.method === 'GET' && url.pathname === '/admin/alertas') {
        const rows = await env.DB.prepare(
          `SELECT tipo, transaction_id, detalhe, occurrences, created_at, last_seen_at
             FROM alertas WHERE resolved_at IS NULL ORDER BY created_at ASC LIMIT 50`
        ).all();
        return json({ ok: true, alertas: rows.results || [] });
      }


      if (request.method === 'GET' && url.pathname === '/admin/autores') {
        const estado = url.searchParams.get('estado') || 'todos';
        if (!['todos','pendente','aprovado','rejeitado','suspenso'].includes(estado)) {
          return json({ ok: false, error: 'estado_invalido' }, 400);
        }
        const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
        const limite = Math.min(Math.max(parseInt(url.searchParams.get('limite') || '200', 10) || 200, 1), 500);
        const cond = []; const binds = [];
        if (estado !== 'todos') { cond.push('a.estado = ?'); binds.push(estado); }
        if (q) { cond.push("(lower(a.nome) LIKE lower(?) OR lower(a.email) LIKE lower(?) OR lower(COALESCE(c.titulo_obra,'')) LIKE lower(?))");
          binds.push('%' + q + '%', '%' + q + '%', '%' + q + '%'); }
        const where = cond.length ? ' WHERE ' + cond.join(' AND ') : '';
        const rows = await env.DB.prepare(
          `/*admin_autores_todos*/ SELECT a.id, a.nome, a.email, a.pais, a.tipo_autor, a.estado, a.created_at,
                  a.periodo_pagamento, a.paypal_email, a.proximo_pagamento_at,
                  c.titulo_obra, c.tipo, c.lingua, c.estado AS registo_estado
             FROM autores a LEFT JOIN autor_candidaturas c ON c.autor_id = a.id`
          + where + ` ORDER BY a.created_at DESC LIMIT ?`
        ).bind(...binds, limite).all();
        const cont = await env.DB.prepare(
          `/*admin_autores_contagens*/ SELECT estado, COUNT(*) n FROM autores GROUP BY estado`).all();
        const contagens = { todos: 0, pendente: 0, aprovado: 0, rejeitado: 0, suspenso: 0 };
        for (const r of (cont.results || [])) { if (r.estado in contagens) contagens[r.estado] = r.n; contagens.todos += r.n; }
        return json({ ok: true, estado, q: q || null, contagens, autores: rows.results || [] });
      }
      const mAutor = url.pathname.match(/^\/admin\/autores\/([^/]+)\/(aprovar|rejeitar|suspender|reabrir)$/);
      if (request.method === 'POST' && mAutor) {
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        const novo = { aprovar: 'aprovado', rejeitar: 'rejeitado', suspender: 'suspenso', reabrir: 'pendente' }[mAutor[2]];
        const idAutor = decodeURIComponent(mAutor[1]);
        let bodyA = {}; try { bodyA = await request.json(); } catch { /* opcional */ }
        const autorA = await env.DB.prepare('/*autor_decisao*/ SELECT id,nome,email,estado FROM autores WHERE id=?').bind(idAutor).first();
        if (!autorA) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        if (!(TRANSICOES_AUTOR[autorA.estado] || []).includes(novo)) {
          return json({ ok: false, error: 'transicao_invalida', de: autorA.estado, para: novo }, 409);
        }
        const now = new Date().toISOString();
        const nota = bodyA.nota ? String(bodyA.nota).slice(0, 1000) : null;
        await env.DB.prepare(
          '/*autor_decisao_update*/ UPDATE autores SET estado = ?, decidido_at = ?, notas_admin = COALESCE(?, notas_admin), updated_at = ? WHERE id = ?'
        ).bind(novo, now, nota, now, idAutor).run();
        await env.DB.prepare(
          `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
           VALUES (?,?,?,?,?,?)`).bind(idAutor, autorA.estado, novo, nota, auth.ator, now).run();
        let tokensRevogados = 0, livrosInativados = 0;
        if (novo === 'suspenso' || novo === 'rejeitado') {
          const rt = await env.DB.prepare(
            'UPDATE autor_tokens SET revogado_at=? WHERE autor_id=? AND revogado_at IS NULL')
            .bind(now, idAutor).run();
          tokensRevogados = rt.meta?.changes ?? 0;
          const rl = await env.DB.prepare(
            "UPDATE livros_autores SET estado='inativo', updated_at=? WHERE autor_id=? AND estado='ativo'")
            .bind(now, idAutor).run();
          livrosInativados = rl.meta?.changes ?? 0;
        }
        if (bodyA.notificar !== false && autorA.email) {
          const msgs = { aprovado: 'O seu Registo de Autor DIVINDADE foi aprovado.',
            rejeitado: 'O seu Registo de Autor DIVINDADE não foi aprovado nesta fase.',
            suspenso: 'A sua conta de autor DIVINDADE foi suspensa. Contacte-nos para mais informações.',
            pendente: 'O seu Registo de Autor DIVINDADE voltou a análise.' };
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('autor_decisao',?,?,?,?,?)`
          ).bind(autorA.email, 'DIVINDADE — autores', msgs[novo], idAutor, now).run();
        }
        await auditar(env, auth, 'autor_' + novo, idAutor, request);
        return json({ ok: true, estado: novo, tokens_revogados: tokensRevogados,
          livros_inativados: livrosInativados });
      }
      // Fila de trabalho editorial + checklist de publicacao por submissao
      if (request.method === 'GET' && url.pathname === '/admin/autores/fila') {
        const [aut, sub, com, ent] = await Promise.all([
          env.DB.prepare(`SELECT estado, COUNT(*) n, MIN(created_at) mais_antigo FROM autores GROUP BY estado`).all(),
          env.DB.prepare(`SELECT estado, COUNT(*) n, MIN(created_at) mais_antigo FROM autor_livros_submissoes GROUP BY estado`).all(),
          env.DB.prepare(`SELECT estado, COUNT(*) n, COALESCE(SUM(valor_autor),0) total_autor,
            COALESCE(SUM(COALESCE(valor_a_transferir_autor,valor_autor,0)),0) total_a_transferir_autor,
            COALESCE(SUM(COALESCE(iva_a_entregar_autor,0)),0) total_iva_autor,
            COALESCE(SUM(COALESCE(iva_retido_divindade,0)),0) total_iva_divindade
            FROM comissoes GROUP BY estado`).all(),
          env.DB.prepare(`SELECT status, COUNT(*) n FROM entregas GROUP BY status`).all(),
        ]);
        const ativoFila = await contratoAtivo(env);
        let pendentesAceite = null;
        if (ativoFila) {
          pendentesAceite = (await env.DB.prepare(
            `SELECT COUNT(*) n FROM autores a WHERE a.estado='aprovado' AND NOT EXISTS
               (SELECT 1 FROM autor_contrato_aceites ac WHERE ac.autor_id=a.id AND ac.versao=?)`)
            .bind(ativoFila.versao).first())?.n ?? 0;
        }
        return json({ ok: true, autores: aut.results || [], submissoes: sub.results || [],
          comissoes: com.results || [], entregas: ent.results || [],
          contratos: { versao_ativa: ativoFila?.versao || null, pendentes_aceite: pendentesAceite } });
      }
      const mCheck = url.pathname.match(/^\/admin\/submissoes\/([^/]+)\/checklist$/);
      if (request.method === 'GET' && mCheck) {
        const sub = await env.DB.prepare(
          `SELECT s.*, a.estado AS autor_estado, a.tipo_autor AS autor_tipo, a.periodo_pagamento AS autor_periodo_pagamento, a.paypal_email AS autor_paypal_email, a.pagamento_automatico_ativo AS autor_pagamento_ativo FROM autor_livros_submissoes s
             JOIN autores a ON a.id=s.autor_id WHERE s.id=?`).bind(decodeURIComponent(mCheck[1])).first();
        if (!sub) return json({ ok: false, error: 'submissao_nao_encontrada' }, 404);
        const ativo = await contratoAtivo(env);
        const aceite = ativo ? await aceiteDoAutor(env, sub.autor_id, ativo.versao) : null;
        const itens = {
          autor_aprovado: sub.autor_estado === 'aprovado',
          tipo_autor_indicado: Boolean(sub.autor_tipo),
          pagamento_automatico_configurado: Boolean(sub.autor_periodo_pagamento && sub.autor_paypal_email && Number(sub.autor_pagamento_ativo) !== 0),
          pdf: Boolean(sub.pdf_dropbox_path), capa: Boolean(sub.capa_dropbox_path),
          preco: sub.preco > 0, sku: Boolean(sub.sku), lingua: Boolean(sub.lingua),
          contrato_ativo_existe: Boolean(ativo),
          contrato_versao_atual: Boolean(ativo && sub.contrato_versao === ativo.versao),
          contrato_aceite: Boolean(aceite),
          estado_publicavel: sub.estado === 'aprovado',
        };
        const emFalta = Object.entries(itens).filter(([, v]) => !v).map(([k]) => k);
        return json({ ok: true, id: sub.id, estado: sub.estado, itens, em_falta: emFalta,
          pronto_publicar: emFalta.length === 0,
          passos_manuais: ['pagina_loja', 'link_paypal', 'capa_loja'] });
      }
      const mLivro = url.pathname.match(/^\/admin\/autores\/([^/]+)\/livros$/);
      if (request.method === 'POST' && mLivro) {
        let body = {}; try { body = await request.json(); } catch { /* vazio */ }
        const titulo = String(body.titulo || '').trim();
        if (!titulo) return json({ ok: false, error: 'titulo_em_falta' }, 400);
        const autor = await env.DB.prepare('SELECT estado FROM autores WHERE id = ?')
          .bind(decodeURIComponent(mLivro[1])).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        if (autor.estado !== 'aprovado') return json({ ok: false, error: 'autor_nao_aprovado' }, 409);
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO livros_autores (id, autor_id, sku, titulo, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(titulo) DO UPDATE SET autor_id = excluded.autor_id,
             sku = excluded.sku, estado = 'ativo', updated_at = excluded.updated_at`
        ).bind(crypto.randomUUID(), decodeURIComponent(mLivro[1]),
          body.sku ? String(body.sku).slice(0, 80) : null, titulo, now, now).run();
        return json({ ok: true, titulo, percentagem_autor: 80, percentagem_divindade: 20, base: 'preco_sem_iva' });
      }
      if (request.method === 'GET' && url.pathname === '/admin/comissoes') {
        const rows = await env.DB.prepare(
          `SELECT c.transaction_id, c.titulo, c.moeda, c.preco_total, c.valor_iva,
                  c.preco_sem_iva, c.valor_autor, c.valor_divindade, c.tipo_autor,
                  c.responsabilidade_iva, c.iva_retido_divindade, c.iva_a_entregar_autor,
                  c.valor_a_transferir_autor, c.estado,
                  c.created_at, a.nome AS autor
             FROM comissoes c JOIN autores a ON a.id = c.autor_id
            ORDER BY c.created_at DESC LIMIT 100`
        ).all();
        return json({ ok: true, comissoes: rows.results || [] });
      }


      const mToken = url.pathname.match(/^\/admin\/autores\/([^/]+)\/token$/);
      if (request.method === 'POST' && mToken) {
        const autor = await env.DB.prepare('SELECT estado FROM autores WHERE id = ?')
          .bind(decodeURIComponent(mToken[1])).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        if (autor.estado !== 'aprovado') return json({ ok: false, error: 'autor_nao_aprovado' }, 409);
        const token = gerarSegredoAleatorio('div_aut_');
        const now = new Date().toISOString();
        const expira = new Date(Date.now() + 90 * 86400000).toISOString();
        await env.DB.prepare(
          `/*autor_token_insert*/ INSERT INTO autor_tokens
             (id, autor_id, token_hash, created_at, expira_at) VALUES (?, ?, ?, ?, ?)`
        ).bind(crypto.randomUUID(), decodeURIComponent(mToken[1]),
          await sha256Hex(token), now, expira).run();
        // Token mostrado uma unica vez ao admin; na D1 fica so o hash.
        return json({ ok: true, token_autor: token, expira_at: expira });
      }
      const mTokenRev = url.pathname.match(/^\/admin\/autores\/([^/]+)\/token\/revogar$/);
      if (request.method === 'POST' && mTokenRev) {
        const now = new Date().toISOString();
        const upd = await env.DB.prepare(
          `/*autor_token_revogar*/ UPDATE autor_tokens SET revogado_at = ?
            WHERE autor_id = ? AND revogado_at IS NULL`
        ).bind(now, decodeURIComponent(mTokenRev[1])).run();
        return json({ ok: true, revogados: upd.meta?.changes ?? 0 });
      }
      if (request.method === 'GET' && url.pathname === '/admin/submissoes') {
        const estado = url.searchParams.get('estado');
        const validos = ['rascunho','submetido','em_analise','correcoes','aprovado','publicado','rejeitado','retirado'];
        if (estado && !validos.includes(estado)) return json({ ok: false, error: 'estado_invalido' }, 400);
        const rows = estado
          ? await env.DB.prepare(
              `/*submissoes_admin_estado*/ SELECT s.id, s.titulo, s.sku, s.lingua, s.preco,
                      s.moeda, s.estado, s.contrato_versao, s.created_at, s.publicado_at,
                      a.nome AS autor FROM autor_livros_submissoes s
                      JOIN autores a ON a.id = s.autor_id
                     WHERE s.estado = ? ORDER BY s.created_at ASC LIMIT 100`
            ).bind(estado).all()
          : await env.DB.prepare(
              `/*submissoes_admin*/ SELECT s.id, s.titulo, s.sku, s.lingua, s.preco,
                      s.moeda, s.estado, s.contrato_versao, s.created_at, s.publicado_at,
                      a.nome AS autor FROM autor_livros_submissoes s
                      JOIN autores a ON a.id = s.autor_id
                     ORDER BY s.created_at DESC LIMIT 100`
            ).all();
        return json({ ok: true, submissoes: rows.results || [] });
      }
      const mTrans = url.pathname.match(
        /^\/admin\/submissoes\/([^/]+)\/(analisar|correcoes|aprovar|rejeitar|publicar|retirar)$/);
      if (request.method === 'POST' && mTrans) {
        const destino = { analisar: 'em_analise', correcoes: 'correcoes',
          aprovar: 'aprovado', rejeitar: 'rejeitado', publicar: 'publicado',
          retirar: 'retirado' }[mTrans[2]];
        let body = {}; try { body = await request.json(); } catch { /* opcional */ }
        const sub = await env.DB.prepare(
          `/*submissao_admin*/ SELECT s.*, a.estado AS autor_estado
             FROM autor_livros_submissoes s JOIN autores a ON a.id = s.autor_id
            WHERE s.id = ? LIMIT 1`
        ).bind(decodeURIComponent(mTrans[1])).first();
        if (!sub) return json({ ok: false, error: 'submissao_nao_encontrada' }, 404);
        if (!transicaoSubmissaoValida(sub.estado, destino)) {
          return json({ ok: false, error: 'transicao_invalida', estado: sub.estado }, 409);
        }
        const now = new Date().toISOString();
        if (destino === 'publicado') {
          if (sub.autor_estado !== 'aprovado') return json({ ok: false, error: 'autor_nao_aprovado' }, 409);
          if (!sub.pdf_dropbox_path || !(sub.preco > 0) || !sub.contrato_aceite_at) {
            return json({ ok: false, error: 'submissao_incompleta_para_publicar' }, 422);
          }
          const ativoPub = await contratoAtivo(env);
          const aceitePub = ativoPub ? await aceiteDoAutor(env, sub.autor_id, ativoPub.versao) : null;
          if (!ativoPub || sub.contrato_versao !== ativoPub.versao || !aceitePub) {
            return json({ ok: false, error: 'contrato_nao_atual_para_publicar',
              versao_ativa: ativoPub?.versao || null }, 422);
          }
          await env.DB.prepare(
            `INSERT INTO livros_autores (id, autor_id, sku, titulo, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(titulo) DO UPDATE SET autor_id = excluded.autor_id,
               sku = excluded.sku, estado = 'ativo', updated_at = excluded.updated_at`
          ).bind(crypto.randomUUID(), sub.autor_id, sub.sku, sub.titulo, now, now).run();
          await env.DB.prepare(
            `/*submissao_publicar*/ UPDATE autor_livros_submissoes
                SET estado = 'publicado', publicado_at = ?, notas_admin = COALESCE(?, notas_admin),
                    updated_at = ? WHERE id = ?`
          ).bind(now, body.notas ? String(body.notas).slice(0, 1000) : null, now, sub.id).run();
          return json({ ok: true, id: sub.id, estado: 'publicado',
            nota: 'entrega/comissao ativas; pagina na loja e link PayPal sao passo manual' });
        }
        if (destino === 'retirado') {
          await env.DB.prepare(
            `/*livro_autor_inativar*/ UPDATE livros_autores SET estado = 'inativo', updated_at = ?
              WHERE titulo = ?`
          ).bind(now, sub.titulo).run();
        }
        await env.DB.prepare(
          `/*submissao_transicao*/ UPDATE autor_livros_submissoes
              SET estado = ?, notas_admin = COALESCE(?, notas_admin), updated_at = ?
            WHERE id = ?`
        ).bind(destino, body.notas ? String(body.notas).slice(0, 1000) : null, now, sub.id).run();
        return json({ ok: true, id: sub.id, estado: destino });
      }


      // ---- P1 DEV: gestao de autores (detalhe/extrato), contratos,
      // pagamentos de comissoes, partilhas Dropbox, restauro simulado ----
      const escritaP1 = () => auth.papel !== 'leitura';
      const mTipoAdmin = url.pathname.match(/^\/admin\/autores\/([^/]+)\/tipo-fiscal$/);
      if (request.method === 'POST' && mTipoAdmin) {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const id = decodeURIComponent(mTipoAdmin[1]);
        const autor = await env.DB.prepare(`SELECT id,estado,pais,tipo_autor FROM autores WHERE id=?`).bind(id).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        const fiscal = validarDadosFiscaisAutor(
          { ...b, confirmacao_tipo_autor: b.confirmacao_tipo_autor === true }, autor.pais);
        if (!fiscal.ok) return json({ ok: false, error: fiscal.erro }, 400);
        const f = fiscal.dados; const agora = new Date().toISOString();
        await env.DB.prepare(
          `/*autor_tipo_admin_update*/ UPDATE autores SET tipo_autor=?, nome_fiscal=?,
             nif=?, tipo_confirmado_at=?, updated_at=? WHERE id=?`
        ).bind(f.tipo_autor, f.nome_fiscal, f.nif, agora, agora, id).run();
        await env.DB.prepare(
          `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
           VALUES (?,?,?,?,?,?)`
        ).bind(id, autor.estado, autor.estado,
          'Tipo fiscal corrigido pelo admin: ' + (autor.tipo_autor || 'sem_tipo') + ' -> ' + f.tipo_autor,
          auth.ator, agora).run();
        await auditar(env, auth, 'autor_tipo_fiscal', id, request);
        return json({ ok: true, tipo_autor: f.tipo_autor,
          responsabilidade_iva: responsabilidadeIva(f.tipo_autor),
          nota: 'Vale para vendas futuras; snapshots passados intactos.' });
      }
      const mDetalhe = url.pathname.match(/^\/admin\/autores\/([^/]+)\/detalhe$/);
      if (request.method === 'GET' && mDetalhe) {
        const id = decodeURIComponent(mDetalhe[1]);
        const autor = await env.DB.prepare(
          `SELECT id,nome,email,pais,bio,tipo_autor,nome_fiscal,nif,tipo_confirmado_at,
                  periodo_pagamento,paypal_email,pagamento_automatico_ativo,
                  proximo_pagamento_at,ultimo_pagamento_at,
                  estado,created_at,updated_at,decidido_at FROM autores WHERE id=?`).bind(id).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        const [candidaturas, livros, submissoes, comissoes, aceites, dropbox, pagamentos] = await Promise.all([
          env.DB.prepare(`SELECT titulo_obra,tipo,lingua,estado,created_at FROM autor_candidaturas WHERE autor_id=?`).bind(id).all(),
          env.DB.prepare(`SELECT sku,titulo,percentagem_autor,percentagem_divindade,base_calculo,estado FROM livros_autores WHERE autor_id=?`).bind(id).all(),
          env.DB.prepare(`SELECT id,titulo,sku,lingua,preco,moeda,estado,contrato_versao,contrato_aceite_at,publicado_at FROM autor_livros_submissoes WHERE autor_id=? ORDER BY created_at DESC`).bind(id).all(),
          env.DB.prepare(`SELECT transaction_id,titulo,moeda,preco_total,valor_iva,preco_sem_iva,valor_autor,valor_divindade,tipo_autor,responsabilidade_iva,iva_retido_divindade,iva_a_entregar_autor,valor_a_transferir_autor,estado,pagamento_id,created_at,paga_at FROM comissoes WHERE autor_id=? ORDER BY created_at DESC LIMIT 500`).bind(id).all(),
          env.DB.prepare(`SELECT versao,texto_hash,aceite_em FROM autor_contrato_aceites WHERE autor_id=? ORDER BY aceite_em DESC`).bind(id).all(),
          env.DB.prepare(`SELECT estado,ligado_at FROM dropbox_ligacoes WHERE autor_id=?`).bind(id).first(),
          env.DB.prepare(`SELECT referencia,moeda,total_autor,total_sem_iva_autor,total_iva_autor,total_iva_retido_divindade,total_transferencia,n_comissoes,estado,metodo,referencia_externa,origem,periodo_pagamento,periodo_fim,paypal_status,tentativas,ultimo_erro,proxima_tentativa_at,criado_em,pago_em FROM comissoes_pagamentos WHERE autor_id=? ORDER BY criado_em DESC`).bind(id).all(),
        ]);
        await auditar(env, auth, 'autor_detalhe', id, request);
        return json({ ok: true,
          autor: { ...autor, tipo_autor_rotulo: rotuloTipoAutor(autor.tipo_autor),
            responsabilidade_iva: responsabilidadeIva(autor.tipo_autor),
            explicacao_iva: explicacaoIvaAutor(autor.tipo_autor),
            pagamento_automatico: resumoPagamentoAutomatico(autor, env) },
          candidaturas: candidaturas.results || [],
          livros: livros.results || [], submissoes: submissoes.results || [],
          comissoes_resumo: resumoComissoes(comissoes.results || []),
          contrato_aceites: aceites.results || [], pagamentos: pagamentos.results || [],
          dropbox: dropbox || { estado: 'desligado', ligado_at: null },
          historico: ((await env.DB.prepare(
            `SELECT estado_anterior,estado_novo,nota,ator,criado_em FROM autores_historico
              WHERE autor_id=? ORDER BY criado_em DESC LIMIT 50`).bind(id).all()).results || []) });
      }
      const mExtrato = url.pathname.match(/^\/admin\/autores\/([^/]+)\/extrato$/);
      if (request.method === 'GET' && mExtrato) {
        const id = decodeURIComponent(mExtrato[1]);
        const autor = await env.DB.prepare(`SELECT nome,email,tipo_autor,nome_fiscal,nif FROM autores WHERE id=?`).bind(id).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        const rows = (await env.DB.prepare(
          `SELECT transaction_id,titulo,moeda,preco_total,valor_iva,preco_sem_iva,valor_autor,valor_divindade,tipo_autor,responsabilidade_iva,iva_retido_divindade,iva_a_entregar_autor,valor_a_transferir_autor,estado,pagamento_id,created_at,paga_at
             FROM comissoes WHERE autor_id=? ORDER BY created_at ASC LIMIT 1000`).bind(id).all()).results || [];
        await auditar(env, auth, 'autor_extrato', id, request);
        if (url.searchParams.get('formato') === 'csv') {
          const cols = ['created_at','transaction_id','titulo','moeda','preco_total','valor_iva','preco_sem_iva','valor_autor','valor_divindade','tipo_autor','responsabilidade_iva','iva_retido_divindade','iva_a_entregar_autor','valor_a_transferir_autor','estado','pagamento_id','paga_at'];
          const csv = [cols.join(';'), ...rows.map(r => cols.map(c => escaparCsv(r[c])).join(';'))].join('\n');
          return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="extrato-autor.csv"', ...CABECALHOS_SEGURANCA } });
        }
        return json({ ok: true, autor, resumo: resumoComissoes(rows), comissoes: rows });
      }
      if (request.method === 'GET' && url.pathname === '/admin/contratos') {
        const rows = (await env.DB.prepare(
          `SELECT versao,titulo,texto_hash,texto_tamanho,estado,url_texto,
                  revisao_referencia,revisao_em,avisos_json,criado_em,ativado_em,retirado_em
             FROM contratos_autores ORDER BY criado_em DESC`).all()).results || [];
        for (const c of rows) {
          c.avisos = c.avisos_json ? JSON.parse(c.avisos_json) : null; delete c.avisos_json;
          c.n_aceites = (await env.DB.prepare(
            `SELECT COUNT(*) n FROM autor_contrato_aceites WHERE versao=?`).bind(c.versao).first())?.n ?? 0;
        }
        return json({ ok: true, contratos: rows });
      }
      if (request.method === 'POST' && url.pathname === '/admin/contratos') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const versao = String(b.versao || '').trim().slice(0, 40);
        const texto = String(b.texto || '');
        if (!versao || texto.length < 200) return json({ ok: false, error: 'versao_ou_texto_invalido' }, 400);
        const urlTexto = b.url_texto ? String(b.url_texto).trim().slice(0, 500) : null;
        if (urlTexto && !/^https:\/\//.test(urlTexto)) return json({ ok: false, error: 'url_texto_invalido' }, 400);
        const existente = await env.DB.prepare(
          `SELECT estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (existente && existente.estado !== 'rascunho') {
          return json({ ok: false, error: 'versao_ja_fechada', estado: existente.estado,
            nota: 'Versao ativa/retirada nao se reescreve: cria nova versao.' }, 409);
        }
        const hash = await sha256Hex(texto);
        const analise = analisarTextoContrato(texto);
        const agora = new Date().toISOString();
        // So hash+tamanho+avisos na BD: texto integral vive no repositorio/site apos revisao.
        await env.DB.prepare(
          `INSERT INTO contratos_autores (versao,titulo,texto_hash,texto_tamanho,estado,url_texto,avisos_json,criado_em)
           VALUES (?,?,?,?, 'rascunho', ?, ?, ?)
           ON CONFLICT(versao) DO UPDATE SET titulo=excluded.titulo, texto_hash=excluded.texto_hash,
             texto_tamanho=excluded.texto_tamanho, url_texto=excluded.url_texto,
             avisos_json=excluded.avisos_json WHERE contratos_autores.estado='rascunho'`)
          .bind(versao, String(b.titulo || 'Contrato de autores DIVINDADE').slice(0, 160),
            hash, texto.length, urlTexto, JSON.stringify(analise), agora).run();
        await registarHistoricoContrato(env, versao, existente ? 'rascunho_atualizado' : 'rascunho_criado',
          analise.criticos.join(',') || null, auth.ator);
        await auditar(env, auth, 'contrato_rascunho', versao, request);
        return json({ ok: true, versao, estado: 'rascunho', texto_hash: hash,
          texto_tamanho: texto.length, avisos: analise }, 201);
      }
      const mContratoInfo = url.pathname.match(/^\/admin\/contratos\/([^/]+)\/(aceites|pendentes|historico)$/);
      if (request.method === 'GET' && mContratoInfo) {
        const versao = decodeURIComponent(mContratoInfo[1]);
        const c = await env.DB.prepare(`SELECT versao,estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!c) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        if (mContratoInfo[2] === 'aceites') {
          const rows = (await env.DB.prepare(
            `SELECT ac.autor_id,a.nome,ac.aceite_em,ac.metodo FROM autor_contrato_aceites ac
               JOIN autores a ON a.id=ac.autor_id WHERE ac.versao=? ORDER BY ac.aceite_em ASC`)
            .bind(versao).all()).results || [];
          return json({ ok: true, versao, aceites: rows });
        }
        if (mContratoInfo[2] === 'pendentes') {
          const rows = (await env.DB.prepare(
            `SELECT a.id,a.nome,a.email,a.created_at FROM autores a
              WHERE a.estado='aprovado' AND NOT EXISTS
                (SELECT 1 FROM autor_contrato_aceites ac WHERE ac.autor_id=a.id AND ac.versao=?)
              ORDER BY a.created_at ASC`).bind(versao).all()).results || [];
          return json({ ok: true, versao, pendentes: rows });
        }
        const rows = (await env.DB.prepare(
          `SELECT evento,detalhe,ator,criado_em FROM contratos_historico
            WHERE versao=? ORDER BY criado_em ASC, id ASC`).bind(versao).all()).results || [];
        return json({ ok: true, versao, historico: rows });
      }
      const mContrato = url.pathname.match(/^\/admin\/contratos\/([^/]+)\/(ativar|retirar)$/);
      if (request.method === 'POST' && mContrato) {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { /* opcional */ }
        const versao = decodeURIComponent(mContrato[1]);
        const c = await env.DB.prepare(
          `SELECT estado,avisos_json FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!c) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        const agora = new Date().toISOString();
        if (mContrato[2] === 'ativar') {
          if (c.estado !== 'rascunho') return json({ ok: false, error: 'transicao_invalida', estado: c.estado }, 409);
          if (b.revisao_juridica_confirmada !== true) {
            return json({ ok: false, error: 'revisao_juridica_nao_confirmada',
              nota: 'Contrato so ativa apos revisao juridica/fiscal confirmada por Hugo.' }, 422);
          }
          const referencia = String(b.revisao_referencia || '').trim().slice(0, 200);
          if (!referencia) return json({ ok: false, error: 'revisao_referencia_em_falta',
            nota: 'Indica referencia da revisao (quem/quando/documento).' }, 422);
          const analise = c.avisos_json ? JSON.parse(c.avisos_json) : { criticos: [] };
          if (analise.criticos?.length) {
            return json({ ok: false, error: 'contrato_com_pendencias_criticas',
              criticos: analise.criticos }, 422);
          }
          const anterior = await contratoAtivo(env);
          if (anterior) {
            await env.DB.prepare(`UPDATE contratos_autores SET estado='retirado',retirado_em=? WHERE versao=?`)
              .bind(agora, anterior.versao).run();
            await registarHistoricoContrato(env, anterior.versao, 'substituido', versao, auth.ator);
          }
          await env.DB.prepare(
            `UPDATE contratos_autores SET estado='ativo',ativado_em=?,revisao_referencia=?,revisao_em=?
              WHERE versao=?`).bind(agora, referencia, agora, versao).run();
          await registarHistoricoContrato(env, versao, 'ativado', referencia, auth.ator);
          const notificados = b.notificar === false ? 0 : await notificarAutoresAprovados(env,
            'contrato_nova_versao', 'DIVINDADE — novo contrato de autor',
            'Esta disponivel a versao ' + versao + ' do contrato de autores DIVINDADE. '
            + 'Aceite na area de autor para submeter/publicar obras.', versao, agora);
          await auditar(env, auth, 'contrato_ativar', versao, request);
          return json({ ok: true, versao, estado: 'ativo', substitui: anterior?.versao || null,
            autores_notificados: notificados });
        }
        if (c.estado !== 'ativo') return json({ ok: false, error: 'transicao_invalida', estado: c.estado }, 409);
        await env.DB.prepare(`UPDATE contratos_autores SET estado='retirado',retirado_em=? WHERE versao=?`)
          .bind(agora, versao).run();
        await registarHistoricoContrato(env, versao, 'retirado',
          b.motivo ? String(b.motivo).slice(0, 500) : null, auth.ator);
        const notificados = b.notificar === false ? 0 : await notificarAutoresAprovados(env,
          'contrato_retirado', 'DIVINDADE — contrato de autor retirado',
          'A versao ' + versao + ' do contrato de autores foi retirada. '
          + 'Novas submissoes aguardam nova versao.', versao, agora);
        await auditar(env, auth, 'contrato_retirar', versao, request);
        return json({ ok: true, versao, estado: 'retirado', autores_notificados: notificados });
      }
      if (request.method === 'GET' && url.pathname === '/admin/comissoes/pagamentos') {
        const rows = (await env.DB.prepare(
          `SELECT p.referencia,p.moeda,p.total_autor,p.total_sem_iva_autor,p.total_iva_autor,
                  p.total_iva_retido_divindade,p.total_transferencia,p.n_comissoes,p.estado,p.metodo,
                  p.referencia_externa,p.origem,p.periodo_pagamento,p.periodo_fim,
                  p.paypal_email_snapshot,p.paypal_status,p.tentativas,p.ultimo_erro,
                  p.proxima_tentativa_at,p.criado_em,p.pago_em,a.nome AS autor,
                  a.periodo_pagamento AS autor_periodo_pagamento,
                  a.proximo_pagamento_at AS autor_proximo_pagamento_at
             FROM comissoes_pagamentos p JOIN autores a ON a.id=p.autor_id
            ORDER BY p.criado_em DESC LIMIT 200`).all()).results || [];
        for (const r of rows) {
          r.paypal_email_mascarado = mascararEmail(r.paypal_email_snapshot);
          delete r.paypal_email_snapshot;
        }
        return json({ ok: true, pagamentos: rows,
          motor_ativo: paypalPayoutsConfigurado(env) });
      }
      if (request.method === 'POST'
          && url.pathname === '/admin/comissoes/pagamentos-automaticos/processar') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { /* opcional */ }
        const resultado = await processarPagamentosAutomaticos(env,
          { forcarRetry: b.forcar_retry === true });
        await auditar(env, auth, 'pagamentos_automaticos_processar',
          resultado.motivo || ('pagos=' + resultado.pagos), request);
        return json({ ok: resultado.ok !== false, ...resultado },
          resultado.ok === false ? 502 : 200);
      }
      if (request.method === 'POST' && url.pathname === '/admin/comissoes/pagamentos') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const autor = await env.DB.prepare(`SELECT id,estado,tipo_autor FROM autores WHERE id=?`).bind(String(b.autor_id || '')).first();
        if (!autor) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        let rows;
        if (Array.isArray(b.comissao_ids) && b.comissao_ids.length) {
          const ids = b.comissao_ids.slice(0, 500).map(String);
          rows = (await env.DB.prepare(
            `SELECT id,valor_autor,valor_a_transferir_autor,iva_a_entregar_autor,
                    iva_retido_divindade,responsabilidade_iva,moeda
               FROM comissoes WHERE autor_id=? AND estado='pendente'
              AND pagamento_id IS NULL AND id IN (${ids.map(() => '?').join(',')})`)
            .bind(autor.id, ...ids).all()).results || [];
          if (rows.length !== ids.length) return json({ ok: false, error: 'comissoes_invalidas_ou_ja_em_pagamento', encontradas: rows.length }, 409);
        } else {
          rows = (await env.DB.prepare(
            `SELECT id,valor_autor,valor_a_transferir_autor,iva_a_entregar_autor,
                    iva_retido_divindade,responsabilidade_iva,moeda
               FROM comissoes WHERE autor_id=? AND estado='pendente' AND pagamento_id IS NULL`)
            .bind(autor.id).all()).results || [];
        }
        if (!rows.length) return json({ ok: false, error: 'sem_comissoes_pendentes' }, 409);
        // Sem snapshot de tipo/IVA nao se paga: dashboard ficaria errado.
        if (rows.some(r => !r.responsabilidade_iva || r.valor_a_transferir_autor == null)) {
          return json({ ok: false, error: 'tipo_autor_ou_iva_em_falta',
            nota: 'Indica/corrigi o tipo fiscal do autor e recalcula as comissoes sem snapshot antes de pagar.' }, 422);
        }
        const moedas = [...new Set(rows.map(r => r.moeda || 'EUR'))];
        if (moedas.length !== 1) return json({ ok: false, error: 'moedas_misturadas' }, 409);
        const totalSemIva = arred2(rows.reduce((a, r) => a + (r.valor_autor || 0), 0));
        const totalIvaAutor = arred2(rows.reduce((a, r) => a + (r.iva_a_entregar_autor || 0), 0));
        const totalIvaDivindade = arred2(rows.reduce((a, r) => a + (r.iva_retido_divindade || 0), 0));
        const total = arred2(rows.reduce((a, r) => a + (r.valor_a_transferir_autor || 0), 0));
        const minimo = Number(env.COMISSOES_PAGAMENTO_MINIMO || 0);
        if (minimo > 0 && total < minimo && b.forcar !== true) {
          return json({ ok: false, error: 'abaixo_minimo', total_autor: total, minimo }, 422);
        }
        const id = crypto.randomUUID();
        const agora = new Date().toISOString();
        const referencia = 'PAG-' + agora.slice(0, 10).replace(/-/g, '') + '-' + id.replace(/-/g, '').slice(0, 8).toUpperCase();
        await env.DB.prepare(
          `INSERT INTO comissoes_pagamentos (id,autor_id,referencia,moeda,total_autor,
             total_sem_iva_autor,total_iva_autor,total_iva_retido_divindade,total_transferencia,
             n_comissoes,estado,metodo,notas,criado_em)
           VALUES (?,?,?,?,?,?,?,?,?,?, 'registado', ?, ?, ?)`)
          .bind(id, autor.id, referencia, moedas[0], total, totalSemIva, totalIvaAutor,
            totalIvaDivindade, total, rows.length,
            b.metodo ? String(b.metodo).slice(0, 60) : null,
            b.notas ? String(b.notas).slice(0, 500) : null, agora).run();
        for (const r of rows) {
          await env.DB.prepare(`UPDATE comissoes SET pagamento_id=?,updated_at=? WHERE id=?`).bind(id, agora, r.id).run();
        }
        await auditar(env, auth, 'pagamento_comissoes_registado', referencia, request);
        return json({ ok: true, id, referencia, estado: 'registado', total_autor: total,
          total_transferencia: total, total_sem_iva_autor: totalSemIva,
          total_iva_autor: totalIvaAutor, total_iva_retido_divindade: totalIvaDivindade,
          tipo_autor: autor.tipo_autor || null,
          moeda: moedas[0], n_comissoes: rows.length,
          nota: 'Registo apenas: transferencia real e feita fora do sistema e confirmada em /pago.' }, 201);
      }
      const mPag = url.pathname.match(/^\/admin\/comissoes\/pagamentos\/([^/]+)\/(pago|anular)$/);
      if (request.method === 'POST' && mPag) {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { /* opcional */ }
        const id = decodeURIComponent(mPag[1]);
        const pag = await env.DB.prepare(`SELECT * FROM comissoes_pagamentos WHERE id=? OR referencia=?`).bind(id, id).first();
        if (!pag) return json({ ok: false, error: 'pagamento_nao_encontrado' }, 404);
        if (pag.estado !== 'registado') return json({ ok: false, error: 'pagamento_ja_fechado', estado: pag.estado }, 409);
        const agora = new Date().toISOString();
        if (mPag[2] === 'pago') {
          if (!String(b.referencia_externa || '').trim()) {
            return json({ ok: false, error: 'referencia_externa_em_falta',
              nota: 'Indica referencia da transferencia/PayPal para marcar pago.' }, 400);
          }
          await env.DB.prepare(
            `UPDATE comissoes_pagamentos SET estado='pago',pago_em=?,referencia_externa=?,metodo=COALESCE(?,metodo) WHERE id=?`)
            .bind(agora, String(b.referencia_externa).slice(0, 120),
              b.metodo ? String(b.metodo).slice(0, 60) : null, pag.id).run();
          const upd = await env.DB.prepare(
            `UPDATE comissoes SET estado='paga',paga_at=?,updated_at=? WHERE pagamento_id=? AND estado='pendente'`)
            .bind(agora, agora, pag.id).run();
          await auditar(env, auth, 'pagamento_comissoes_pago', pag.referencia, request);
          return json({ ok: true, referencia: pag.referencia, estado: 'pago', comissoes_pagas: upd.meta?.changes ?? 0 });
        }
        await env.DB.prepare(`UPDATE comissoes_pagamentos SET estado='anulado',anulado_em=? WHERE id=?`).bind(agora, pag.id).run();
        await env.DB.prepare(`UPDATE comissoes SET pagamento_id=NULL,updated_at=? WHERE pagamento_id=?`).bind(agora, pag.id).run();
        await auditar(env, auth, 'pagamento_comissoes_anulado', pag.referencia, request);
        return json({ ok: true, referencia: pag.referencia, estado: 'anulado' });
      }
      if (request.method === 'POST' && url.pathname === '/admin/dropbox-partilhas/sincronizar') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        const r = await sincronizarPartilhas(env);
        await auditar(env, auth, 'dropbox_partilhas_sincronizadas', String(r.catalogo), request);
        return json({ ok: true, ...r });
      }
      if (request.method === 'GET' && url.pathname === '/admin/dropbox-partilhas') {
        await sincronizarPartilhas(env);
        const rows = (await env.DB.prepare(
          `SELECT titulo,estado,(shared_link IS NOT NULL) AS tem_link,ultimo_erro,atualizado_em,verificado_em
             FROM dropbox_partilhas ORDER BY titulo ASC`).all()).results || [];
        const porEstado = {};
        for (const r of rows) porEstado[r.estado] = (porEstado[r.estado] || 0) + 1;
        return json({ ok: true, total: rows.length, por_estado: porEstado, partilhas: rows,
          nota: 'Links e caminhos nao sao devolvidos nesta listagem.' });
      }
      if (request.method === 'POST' && url.pathname === '/admin/dropbox-partilhas/criar') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        if (!env.DROPBOX_ACCESS_TOKEN) return json({ ok: false, error: 'dropbox_access_token_em_falta',
          nota: 'Token com ambito minimo definido por Hugo no Cloudflare; nada foi criado.' }, 503);
        let b = {}; try { b = await request.json(); } catch { /* opcional */ }
        await sincronizarPartilhas(env);
        const limite = Math.min(34, Math.max(1, Number(b.limite) || 5));
        const rows = (await env.DB.prepare(
          `SELECT titulo,dropbox_path FROM dropbox_partilhas WHERE estado IN ('em_falta','erro') ORDER BY titulo ASC LIMIT ?`)
          .bind(limite).all()).results || [];
        let criados = 0, erros = 0;
        for (const r of rows) {
          const link = await criarLinkDropbox(env, r.dropbox_path);
          const agora = new Date().toISOString();
          if (link) {
            criados++;
            await env.DB.prepare(
              `UPDATE dropbox_partilhas SET estado='criado',shared_link=?,ultimo_erro=NULL,atualizado_em=? WHERE titulo=?`)
              .bind(link, agora, r.titulo).run();
          } else {
            erros++;
            await env.DB.prepare(
              `UPDATE dropbox_partilhas SET estado='erro',ultimo_erro='sem_link_dropbox',atualizado_em=? WHERE titulo=?`)
              .bind(agora, r.titulo).run();
          }
        }
        await auditar(env, auth, 'dropbox_partilhas_criadas', `${criados}/${rows.length}`, request);
        return json({ ok: true, processadas: rows.length, criados, erros });
      }
      if (request.method === 'POST' && url.pathname === '/admin/backup/restauro-simulado') {
        let b = null; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const plano = await planoRestauroSimulado(env, b);
        await auditar(env, auth, 'backup_restauro_simulado', plano.ok ? 'ok' : plano.erro, request);
        return json(plano, plano.ok ? 200 : 400);
      }

      if (request.method === 'GET' && url.pathname === '/admin/entregas') {
        const estado = url.searchParams.get('estado');
        const validosE = ['pendente','enviado','falhado','cancelado','sem_ficheiro_mapeado'];
        if (estado && !validosE.includes(estado)) return json({ ok: false, error: 'estado_invalido' }, 400);
        const rows = (await env.DB.prepare(
          `SELECT transaction_id,buyer_email,titulo,status,attempts,reenvios,last_error,
                  created_at,updated_at,sent_at,next_attempt_at FROM entregas
            ${estado ? 'WHERE status=?' : ''} ORDER BY created_at DESC LIMIT 200`
        ).bind(...(estado ? [estado] : [])).all()).results || [];
        // Minimizado: sem email completo, sem link, sem caminho Dropbox.
        return json({ ok: true, entregas: rows.map(r => ({ ...r, buyer_email: mascararEmail(r.buyer_email) })) });
      }
      const mEnt = url.pathname.match(/^\/admin\/entregas\/([^/]+)\/(reenviar|cancelar|reparar|historico)$/);
      if (mEnt && (request.method === 'POST' || (mEnt[2] === 'historico' && request.method === 'GET'))) {
        const tx = decodeURIComponent(mEnt[1]);
        const ent = await env.DB.prepare('SELECT * FROM entregas WHERE transaction_id=?').bind(tx).first();
        if (!ent) return json({ ok: false, error: 'entrega_nao_encontrada' }, 404);
        if (mEnt[2] === 'historico') {
          const hist = (await env.DB.prepare(
            `SELECT evento,detalhe,ator,criado_em FROM entregas_historico
              WHERE transaction_id=? ORDER BY criado_em ASC LIMIT 100`).bind(tx).all()).results || [];
          return json({ ok: true, transaction_id: tx, status: ent.status, historico: hist });
        }
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let bodyE = {}; try { bodyE = await request.json(); } catch { /* opcional */ }
        const nowE = new Date().toISOString();
        if (mEnt[2] === 'cancelar') {
          if (ent.status === 'enviado') return json({ ok: false, error: 'ja_enviado_nao_cancela' }, 409);
          await env.DB.prepare(
            `UPDATE entregas SET status='cancelado',cancelado_em=?,next_attempt_at=NULL,updated_at=? WHERE transaction_id=?`
          ).bind(nowE, nowE, tx).run();
          await env.DB.prepare(`UPDATE vendas SET delivery_status='cancelado' WHERE transaction_id=?`).bind(tx).run();
          await registarHistoricoEntrega(env, tx, 'cancelado', bodyE.motivo || null, auth.ator);
          await auditar(env, auth, 'entrega_cancelada', tx, request);
          return json({ ok: true, transaction_id: tx, status: 'cancelado' });
        }
        if (mEnt[2] === 'reparar') {
          const caminho = bodyE.dropbox_path ? String(bodyE.dropbox_path).trim() : '';
          if (!validarCaminhoDropbox(caminho, ['pdf', 'zip'])) {
            return json({ ok: false, error: 'dropbox_path_invalido' }, 400);
          }
          await env.DB.prepare(
            `UPDATE entregas SET dropbox_path=?, titulo=COALESCE(?,titulo),
               status=CASE WHEN status='sem_ficheiro_mapeado' THEN 'pendente' ELSE status END,
               updated_at=? WHERE transaction_id=?`
          ).bind(caminho, bodyE.titulo ? String(bodyE.titulo).slice(0, 200) : null, nowE, tx).run();
          await registarHistoricoEntrega(env, tx, 'reparado', null, auth.ator);
          await auditar(env, auth, 'entrega_reparada', tx, request);
          const depois = await env.DB.prepare('SELECT status FROM entregas WHERE transaction_id=?').bind(tx).first();
          return json({ ok: true, transaction_id: tx, status: depois.status });
        }
        // reenviar: novo ciclo, nova chave de idempotencia
        if (!ent.buyer_email) return json({ ok: false, error: 'sem_email_comprador' }, 422);
        if (!ent.dropbox_path && !ent.delivery_link) return json({ ok: false, error: 'sem_ficheiro_mapeado' }, 422);
        const reenvios = (ent.reenvios || 0) + 1;
        await env.DB.prepare(
          `UPDATE entregas SET status='pendente',attempts=0,reenvios=?,idempotency_key=?,
             last_error=NULL,next_attempt_at=NULL,cancelado_em=NULL,updated_at=? WHERE transaction_id=?`
        ).bind(reenvios, `entrega-${tx}-r${reenvios}`, nowE, tx).run();
        await env.DB.prepare(`UPDATE vendas SET delivery_status='pendente' WHERE transaction_id=?`).bind(tx).run();
        await registarHistoricoEntrega(env, tx, 'reenvio_pedido', null, auth.ator);
        await auditar(env, auth, 'entrega_reenvio', tx, request);
        return json({ ok: true, transaction_id: tx, status: 'pendente', reenvios });
      }
      if (request.method === 'GET' && url.pathname === '/admin/entregas-pendentes') {
        const rows = await env.DB.prepare(
          `SELECT transaction_id, buyer_email, product, titulo, dropbox_path,
                  status, attempts, last_error, created_at
             FROM entregas WHERE status != 'enviado' ORDER BY created_at ASC LIMIT 50`
        ).all();
        return json({ ok: true, entregas: rows.results || [] });
      }

      const m = url.pathname.match(/^\/admin\/entregas\/([^/]+)\/enviado$/);
      if (request.method === 'POST' && m) {
        const transactionId = decodeURIComponent(m[1]);
        let body = {};
        try { body = await request.json(); } catch { /* corpo opcional */ }
        const now = new Date().toISOString();
        const upd = await env.DB.prepare(
          `UPDATE entregas
              SET status = 'enviado', delivery_link = COALESCE(?, delivery_link),
                  attempts = attempts + 1, last_error = NULL,
                  updated_at = ?, sent_at = COALESCE(sent_at, ?)
            WHERE transaction_id = ?`
        ).bind(body.delivery_link || null, now, now, transactionId).run();
        if ((upd.meta?.changes ?? 0) === 0) {
          return json({ ok: false, error: 'entrega_nao_encontrada' }, 404);
        }
        await env.DB.prepare(
          "UPDATE vendas SET delivery_status = 'enviado' WHERE transaction_id = ?"
        ).bind(transactionId).run();
        return json({ ok: true, transaction_id: transactionId, status: 'enviado' });
      }

      return json({ ok: false, error: 'not_found' }, 404);
    }

    if (request.method === 'POST' && url.pathname === '/webhook/paypal') {
      if (!env.DB) return json({ ok: false, error: 'sem_binding_db' }, 500);
      const rawBody = await request.text();
      let body = null;
      try { body = JSON.parse(rawBody); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
      const assinatura = await verificarAssinaturaPayPal(request, rawBody, env);
      if (!assinatura.ok) {
        console.log(JSON.stringify({ webhook_assinatura_rejeitada: assinatura.estado }));
        return json({ ok: false, error: 'assinatura_invalida', estado: assinatura.estado }, assinatura.http || 401);
      }

      const x = extract(body);
      const receivedAt = new Date().toISOString();
      const eventKey = x.eventId || (x.resourceId ? `${x.resourceId}:${x.eventType || 'sem_tipo'}` : null);
      if (!eventKey) return json({ ok: false, error: 'sem_id_evento_nem_transacao' }, 400);

      try {
        await ensureSchema(env.DB);

        const ev = await env.DB.prepare(
          `INSERT OR IGNORE INTO paypal_events
             (event_id, event_type, resource_id, resource_status, received_at, raw_json)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).bind(eventKey, x.eventType, x.resourceId, x.status, receivedAt, JSON.stringify(body)).run();

        if ((ev.meta?.changes ?? 0) === 0) {
          return json({ ok: true, received: true, duplicate: true, event_id: x.eventId, event_type: x.eventType, resource_id: x.resourceId, action: 'duplicado_ignorado' });
        }

        let saleInserted = false;
        let saleDuplicate = false;
        let entregaStatus = null;
        if (COMPLETED.has(x.eventType) && x.resourceId) {
          const sale = await env.DB.prepare(
            `INSERT OR IGNORE INTO vendas
               (transaction_id, event_id, event_type, status, buyer_name, buyer_email,
                product, amount, currency, paypal_created_at, received_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            x.resourceId, eventKey, x.eventType, x.status, x.buyerName, x.buyerEmail,
            x.product, x.amount != null ? String(x.amount) : null, x.currency,
            x.createdAt, receivedAt
          ).run();
          saleInserted = (sale.meta?.changes ?? 0) > 0;
          saleDuplicate = !saleInserted;

          if (saleInserted) {
            let cat = mapearProduto(x.product);
            if (!cat && x.product) {
              const pub = await env.DB.prepare(
                `/*livro_publicado*/ SELECT titulo, pdf_dropbox_path
                   FROM autor_livros_submissoes
                  WHERE estado = 'publicado' AND (titulo = ? OR sku = ?) LIMIT 1`
              ).bind(x.product, x.product).first();
              if (pub) cat = { titulo: pub.titulo, dropbox_path: pub.pdf_dropbox_path };
            }
            entregaStatus = cat ? 'pendente' : 'sem_ficheiro_mapeado';
            await env.DB.prepare(
              `INSERT OR IGNORE INTO entregas
                 (transaction_id, buyer_email, product, titulo, dropbox_path,
                  status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              x.resourceId, x.buyerEmail, x.product,
              cat?.titulo || null, cat?.dropbox_path || null,
              entregaStatus, receivedAt, receivedAt
            ).run();
            await registarComissaoSeAplicavel(env, x, cat?.titulo || null, receivedAt);
            if (ctx?.waitUntil && env.ENTREGAS_AUTOMATICAS === 'true') ctx.waitUntil(processarEntregasAutomaticas(env).catch(() => {}));
          }
        }

        const summary = {
          ok: true, received: true, duplicate: false,
          event_id: x.eventId, event_type: x.eventType, resource_id: x.resourceId,
          status: x.status, venda_registada: saleInserted, venda_duplicada: saleDuplicate,
          delivery_status: entregaStatus, assinatura: assinatura.estado,
          action: saleInserted ? 'venda_e_entrega_guardadas_d1' : 'evento_guardado_d1',
        };
        console.log(JSON.stringify(summary));
        return json(summary);
      } catch (e) {
        console.log(JSON.stringify({ webhook_db_error: String(e).slice(0, 300) }));
        return json({ ok: false, error: 'erro_registo' }, 500);
      }
    }

    return json({ ok: false, error: 'not_found' }, 404);
  },
};
