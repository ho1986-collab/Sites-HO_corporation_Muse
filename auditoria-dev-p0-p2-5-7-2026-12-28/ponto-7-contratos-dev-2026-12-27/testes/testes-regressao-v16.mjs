import worker, { validarCaminhoDropbox, validarSubmissaoLivro,
  transicaoSubmissaoValida, cifrarTexto, decifrarTexto, dropboxConfigurado,
  calcularComissao } from '../worker-ho-grupo-v16-dev.js';
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'OK ' : 'FALHA ') + n); };

// Validação Dropbox / submissão / estados
ok('caminho pdf ok', validarCaminhoDropbox('/Autores/Ana/livro.pdf', ['pdf', 'zip']));
ok('caminho traversal rejeita', !validarCaminhoDropbox('/Autores/../segredo.pdf', ['pdf']));
ok('caminho relativo rejeita', !validarCaminhoDropbox('livro.pdf', ['pdf']));
ok('extensao errada rejeita', !validarCaminhoDropbox('/a/livro.exe', ['pdf']));
ok('submissao valida', validarSubmissaoLivro({ titulo: 'Livro X', preco: 6.35,
  pdf_dropbox_path: '/a/x.pdf', capa_dropbox_path: '/a/x.jpg' }).ok);
ok('preco invalido', !validarSubmissaoLivro({ titulo: 'Livro X', preco: -1 }).ok);
ok('estado rascunho->submetido', transicaoSubmissaoValida('rascunho', 'submetido'));
ok('estado rascunho->publicado invalido', !transicaoSubmissaoValida('rascunho', 'publicado'));
ok('estado aprovado->publicado', transicaoSubmissaoValida('aprovado', 'publicado'));
ok('estado publicado->retirado', transicaoSubmissaoValida('publicado', 'retirado'));
ok('comissao 80/20 sem IVA 6%', (() => { const c = calcularComissao(6.35, 0.06);
  return c.valor_autor === 4.79 && c.valor_divindade === 1.20; })());
ok('dropbox fechado sem segredos', !dropboxConfigurado({}));
ok('dropbox configurado', dropboxConfigurado({ DROPBOX_APP_KEY: 'k', DROPBOX_APP_SECRET: 's',
  DROPBOX_REDIRECT_URI: 'https://x/cb', TOKEN_ENCRYPTION_KEY: 'k' }));

// Cifra AES-GCM do refresh token
const chave = Buffer.alloc(32, 7).toString('base64');
const pacote = await cifrarTexto('refresh-secreto', chave);
ok('token cifrado nao expoe claro', !pacote.includes('refresh-secreto'));
ok('decifrar recupera token', (await decifrarTexto(pacote, chave)) === 'refresh-secreto');

// Mock D1 (marcadores /*...*/ nas queries novas)
class DB {
  constructor() { this.autores = []; this.cand = []; this.livros = [];
    this.tokens = []; this.subs = []; this.oauth = []; this.dropbox = []; this.rate = new Map(); }
  async batch(stmts) { for (const s of stmts) await s.run(); return []; }
  prepare(sql) { const db = this; let args = [];
    const stmt = { bind(...a) { args = a; return stmt; },
      async run() {
        if (sql.startsWith('CREATE')) return { meta: { changes: 0 } };
        if (sql.includes('/*rate_limpeza*/')) return { meta: { changes: 0 } };
        if (sql.includes('INSERT OR IGNORE INTO autores')) {
          if (db.autores.some(a => a.email === args[2])) return { meta: { changes: 0 } };
          db.autores.push({ id: args[0], nome: args[1], email: args[2], estado: 'pendente' });
          return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO autor_candidaturas')) { db.cand.push({ autor_id: args[1] }); return { meta: { changes: 1 } }; }
        if (sql.includes('/*autor_decisao_update*/')) { const a = db.autores.find(x => x.id === args[4]);
          if (!a) return { meta: { changes: 0 } }; a.estado = args[0]; return { meta: { changes: 1 } }; }
        if (sql.includes('/*autor_token_insert*/')) { db.tokens.push({ id: args[0], autor_id: args[1],
          token_hash: args[2], expira_at: args[4], revogado_at: null }); return { meta: { changes: 1 } }; }
        if (sql.includes('/*autor_token_revogar*/')) { let n = 0;
          for (const t of db.tokens) if (t.autor_id === args[1] && !t.revogado_at) { t.revogado_at = args[0]; n++; }
          return { meta: { changes: n } }; }
        if (sql.includes('/*submissao_insert*/')) { db.subs.push({ id: args[0], autor_id: args[1],
          titulo: args[2], sku: args[3], preco: args[8], moeda: args[9],
          capa_dropbox_path: args[10], pdf_dropbox_path: args[11], estado: 'rascunho',
          contrato_versao: null, contrato_aceite_at: null, publicado_at: null });
          return { meta: { changes: 1 } }; }
        if (sql.includes('/*submissao_submeter*/')) { const s = db.subs.find(x => x.id === args[3]);
          s.estado = 'submetido'; s.contrato_versao = args[0]; s.contrato_aceite_at = args[1];
          return { meta: { changes: 1 } }; }
        if (sql.includes('/*oauth_estado_insert*/')) { db.oauth.push({ estado_hash: args[0],
          autor_id: args[1], expira_at: args[2], usado_at: null }); return { meta: { changes: 1 } }; }
        if (sql.includes('/*oauth_estado_usado*/')) { const o = db.oauth.find(x => x.estado_hash === args[1]);
          if (o) o.usado_at = args[0]; return { meta: { changes: 1 } }; }
        if (sql.includes('/*dropbox_upsert*/')) { const ex = db.dropbox.find(x => x.autor_id === args[0]);
          const reg = { autor_id: args[0], estado: 'ligado', dropbox_account_id: args[1],
            refresh_token_cifrado: args[3], ligado_at: args[4] };
          if (ex) Object.assign(ex, reg); else db.dropbox.push(reg);
          return { meta: { changes: 1 } }; }
        if (sql.includes('/*dropbox_desligar*/')) { const ex = db.dropbox.find(x => x.autor_id === args[2]);
          if (ex) { ex.estado = 'desligado'; ex.refresh_token_cifrado = null; }
          return { meta: { changes: ex ? 1 : 0 } }; }
        if (sql.includes('INSERT INTO livros_autores')) { const ex = db.livros.find(l => l.titulo === args[3]);
          if (ex) { ex.autor_id = args[1]; ex.estado = 'ativo'; }
          else db.livros.push({ autor_id: args[1], sku: args[2], titulo: args[3], estado: 'ativo' });
          return { meta: { changes: 1 } }; }
        if (sql.includes('/*livro_autor_inativar*/')) { const l = db.livros.find(x => x.titulo === args[1]);
          if (l) l.estado = 'inativo'; return { meta: { changes: l ? 1 : 0 } }; }
        if (sql.includes('/*submissao_publicar*/')) { const s = db.subs.find(x => x.id === args[3]);
          s.estado = 'publicado'; s.publicado_at = args[0]; return { meta: { changes: 1 } }; }
        if (sql.includes('/*submissao_transicao*/')) { const s = db.subs.find(x => x.id === args[3]);
          s.estado = args[0]; return { meta: { changes: 1 } }; }
        return { meta: { changes: 0 } }; },
      async first() {
        if (sql.includes('SELECT 1')) return { um: 1 };
        if (sql.includes('/*rate_upsert*/')) { const k = args[0]+'|'+args[1];
          const n = (db.rate.get(k)||0)+1; db.rate.set(k,n); return { contagem: n }; }
        if (sql.includes('/*candidatura_dup*/')) return null;
        if (sql.includes('/*autor_auth*/')) { const t = db.tokens.find(x => x.token_hash === args[0]);
          if (!t) return null; const a = db.autores.find(x => x.id === t.autor_id);
          return { token_id: t.id, expira_at: t.expira_at, revogado_at: t.revogado_at,
            autor_id: a.id, nome: a.nome, email: a.email, estado: a.estado }; }
        if (sql.includes('SELECT id FROM autores')) return db.autores.find(a => a.email === args[0]) || null;
        if (sql.includes('/*autor_decisao*/')) return db.autores.find(a => a.id === args[0]) || null;
        if (sql.includes('SELECT estado FROM autores')) return db.autores.find(a => a.id === args[0]) || null;
        if (sql.includes('/*contrato_ativo*/')) return { versao: '1.0', titulo: 'Contrato', texto_hash: 'abc', url_texto: null, ativado_em: '2026-12-27T00:00:00Z' };
        if (sql.includes('/*contrato_aceite_autor*/')) return { versao: args[1], texto_hash: 'abc', aceite_em: '2026-12-27T00:00:00Z', metodo: 'checkbox' };
        if (sql.includes('/*submissao_autor*/')) return db.subs.find(x => x.id === args[0] && x.autor_id === args[1]) || null;
        if (sql.includes('/*submissao_admin*/')) { const s = db.subs.find(x => x.id === args[0]);
          if (!s) return null; const a = db.autores.find(x => x.id === s.autor_id);
          return { ...s, autor_estado: a.estado }; }
        if (sql.includes('/*oauth_estado_select*/')) return db.oauth.find(x => x.estado_hash === args[0]) || null;
        if (sql.includes('/*dropbox_estado*/')) { const d = db.dropbox.find(x => x.autor_id === args[0]);
          return d ? { estado: d.estado, ligado_at: d.ligado_at } : null; }
        if (sql.includes('/*livro_publicado*/')) { const s = db.subs.find(x => x.estado === 'publicado'
          && (x.titulo === args[0] || x.sku === args[1]));
          return s ? { titulo: s.titulo, pdf_dropbox_path: s.pdf_dropbox_path } : null; }
        return null; },
      async all() {
        if (sql.includes('FROM autores a')) return { results: db.autores.filter(a => a.estado === args[0]) };
        if (sql.includes('/*autor_livros*/')) return { results: db.subs.filter(x => x.autor_id === args[0]) };
        if (sql.includes('/*autor_comissoes*/')) return { results: [] };
        if (sql.includes('/*submissoes_admin_estado*/')) return { results: db.subs.filter(x => x.estado === args[0]) };
        if (sql.includes('/*submissoes_admin*/')) return { results: db.subs };
        return { results: [] }; } };
    return stmt; } }

const db = new DB();
const req = (path, opts = {}) => new Request('https://x' + path, opts);
const post = (path, body, headers = {}) => req(path, { method: 'POST',
  headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const env = { DB: db, AUTORES_CANDIDATURAS_ATIVAS: 'true', ADMIN_TOKEN: 'admin-teste' };
const H = { authorization: 'Bearer admin-teste' };

// Fluxo: candidatura -> aprovar -> token -> submissao -> publicar -> retirar
let r = await worker.fetch(post('/autores/candidatura',
  { nome: 'Ana', email: 'a@x.pt', titulo_obra: 'Livro X', consentimento: true }), env);
ok('candidatura 202', r.status === 202);
const autorId = db.autores[0].id;
r = await worker.fetch(post(`/admin/autores/${autorId}/token`, {}, H), env);
ok('token antes aprovar 409', r.status === 409);
r = await worker.fetch(post(`/admin/autores/${autorId}/aprovar`, {}, H), env);
ok('aprovar autor', r.status === 200);
r = await worker.fetch(post(`/admin/autores/${autorId}/token`, {}, H), env);
const tokenAutor = (await r.json()).token_autor;
ok('token emitido uma vez', r.status === 200 && tokenAutor.startsWith('div_aut_')
  && !JSON.stringify(db.tokens).includes(tokenAutor));
const HA = { authorization: 'Bearer ' + tokenAutor };
r = await worker.fetch(req('/autores/eu'), env);
ok('autor sem token 401', r.status === 401);
r = await worker.fetch(req('/autores/eu', { headers: HA }), env);
const eu = await r.json();
ok('painel dados autor', r.status === 200 && eu.autor.nome === 'Ana' && eu.dropbox.estado === 'desligado');
r = await worker.fetch(req('/autores/painel'), env);
ok('pagina painel autor', r.status === 200 && (await r.text()).includes('Painel do Autor'));
r = await worker.fetch(req('/admin/dashboard'), env);
ok('pagina dashboard admin', r.status === 200 && (await r.text()).includes('Submissões'));
r = await worker.fetch(post('/autores/livros', { titulo: 'Livro X', preco: 6.35,
  pdf_dropbox_path: '/Autores/Ana/livro-x.pdf', capa_dropbox_path: '/Autores/Ana/capa.jpg' }, HA), env);
const subId = (await r.json()).id;
ok('submissao rascunho 201', r.status === 201 && db.subs[0].estado === 'rascunho');
r = await worker.fetch(post(`/admin/submissoes/${subId}/publicar`, {}, H), env);
ok('publicar rascunho 409', r.status === 409);
r = await worker.fetch(post(`/autores/livros/${subId}/submeter`, { contrato_aceite: false }, HA), env);
ok('submeter sem contrato 400', r.status === 400);
r = await worker.fetch(post(`/autores/livros/${subId}/submeter`,
  { contrato_aceite: true, contrato_versao: '1.0' }, HA), env);
ok('submeter com contrato', r.status === 200 && db.subs[0].estado === 'submetido');
for (const acao of ['analisar', 'aprovar', 'publicar']) {
  r = await worker.fetch(post(`/admin/submissoes/${subId}/${acao}`, {}, H), env);
  ok('admin ' + acao, r.status === 200);
}
ok('publicado ativa livro_autor 80/20', db.subs[0].estado === 'publicado'
  && db.livros[0].estado === 'ativo' && db.livros[0].titulo === 'Livro X');
r = await worker.fetch(post(`/admin/submissoes/${subId}/retirar`, {}, H), env);
ok('retirar inativa livro_autor', r.status === 200 && db.subs[0].estado === 'retirado'
  && db.livros[0].estado === 'inativo');

// Dropbox fechado sem segredos; com segredos gera URL + callback mock fetch
r = await worker.fetch(req('/autores/dropbox/autorizar', { headers: HA }), env);
ok('dropbox fechado 503', r.status === 503);
const envDbx = { ...env, DROPBOX_APP_KEY: 'appkey', DROPBOX_APP_SECRET: 'appsecret',
  DROPBOX_REDIRECT_URI: 'https://x/autores/dropbox/callback', TOKEN_ENCRYPTION_KEY: chave };
r = await worker.fetch(req('/autores/dropbox/autorizar', { headers: HA }), envDbx);
const urlAut = (await r.json()).autorizar_url;
ok('url autorizacao dropbox offline', r.status === 200
  && urlAut.startsWith('https://www.dropbox.com/oauth2/authorize?')
  && urlAut.includes('token_access_type=offline'));
const estado = new URL(urlAut).searchParams.get('state');
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async () => new Response(JSON.stringify({
  refresh_token: 'refresh-secreto', account_id: 'dbid:1', scope: 'files.content.read' }),
  { status: 200, headers: { 'content-type': 'application/json' } });
r = await worker.fetch(post('/autores/dropbox/callback', { code: 'codigo', state: estado }, HA), envDbx);
globalThis.fetch = fetchOriginal;
ok('callback liga dropbox cifrado', r.status === 200 && db.dropbox[0].estado === 'ligado'
  && !db.dropbox[0].refresh_token_cifrado.includes('refresh-secreto')
  && (await decifrarTexto(db.dropbox[0].refresh_token_cifrado, chave)) === 'refresh-secreto');
r = await worker.fetch(post('/autores/dropbox/callback', { code: 'codigo', state: estado }, HA), envDbx);
ok('state reutilizado rejeitado', r.status === 400);
r = await worker.fetch(post('/autores/dropbox/desligar', {}, HA), envDbx);
ok('desligar apaga token cifrado', r.status === 200 && db.dropbox[0].estado === 'desligado'
  && db.dropbox[0].refresh_token_cifrado === null);

// Revogar token do autor fecha o painel
r = await worker.fetch(post(`/admin/autores/${autorId}/token/revogar`, {}, H), env);
ok('revogar token', r.status === 200 && (await r.json()).revogados === 1);
r = await worker.fetch(req('/autores/eu', { headers: HA }), env);
ok('token revogado 401', r.status === 401);

console.log(`\n${pass} OK, ${fail} falhas`); process.exit(fail ? 1 : 0);
