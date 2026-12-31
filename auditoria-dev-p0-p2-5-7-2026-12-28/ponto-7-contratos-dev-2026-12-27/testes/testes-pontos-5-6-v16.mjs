import worker, { sha256Hex } from '../worker-ho-grupo-v16-dev.js';
import { DatabaseSync } from 'node:sqlite';
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'OK ' : 'FALHA ') + n); };
const sqlite = new DatabaseSync(':memory:');
class DB {
  async batch(stmts) { for (const s of stmts) await s.run(); return []; }
  prepare(sql) {
    let a = [];
    const st = { bind(...x) { a = x; return st; },
      async run() { const r = sqlite.prepare(sql).run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
      async first() { return sqlite.prepare(sql).get(...a) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...a) }; } };
    return st;
  }
}
const env = { DB: new DB(), ADMIN_TOKEN: 'admin-teste', PAYPAL_ENV: 'sandbox',
  PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y', PAYPAL_WEBHOOK_ID: 'z',
  AUTORES_CANDIDATURAS_ATIVAS: 'true', TAXA_IVA_PADRAO: '0.06',
  ENTREGAS_AUTOMATICAS: 'true', ENTREGAS_MAX_TENTATIVAS: '2',
  RESEND_API_KEY: 're_teste', EMAIL_FROM: 'DIVINDADE <livros@x.pt>' };
const ctx = { waitUntil(p) { this.p = p; } };
const req = (u, { method = 'GET', token, body } = {}, e = env) =>
  worker.fetch(new Request('https://x' + u, { method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined }), e, ctx);
const emails = [];
let emailOk = true;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('api.resend.com')) {
    emails.push({ headers: opts.headers, body: JSON.parse(opts.body) });
    return emailOk ? Response.json({ id: 'e1' }) : new Response('erro', { status: 500 });
  }
  if (u.includes('create_shared_link')) return Response.json({ url: 'https://dropbox.example/livro' });
  return new Response('{}', { status: 404 });
};
const agora = new Date().toISOString();

let r = await req('/health');
ok('health v16', (await r.json()).version === 16);
await req('/admin/entregas', { token: 'admin-teste' }); // ensureSchema

// ---------- Ponto 5: entrega ----------
sqlite.prepare(`INSERT INTO vendas (transaction_id,buyer_email,product,received_at,delivery_status)
  VALUES ('TX-EN','comprador@x.pt','Livro EN',?,'pendente')`).run(agora);
sqlite.prepare(`INSERT INTO entregas (transaction_id,buyer_email,product,titulo,dropbox_path,delivery_link,status,created_at,updated_at)
  VALUES ('TX-EN','comprador@x.pt','Livro EN','Animais Selvagens (EN)','/Livros/selvagens-eng.pdf','https://dropbox.example/livro','pendente',?,?)`).run(agora, agora);
r = await req('/admin/entregas/processar', { method: 'POST', token: 'admin-teste', body: {} });
ok('processar entrega enviada', r.status === 200 && sqlite.prepare(`SELECT status FROM entregas WHERE transaction_id='TX-EN'`).get().status === 'enviado');
ok('email em ingles pelo titulo', emails.at(-1).body.subject.includes('your book') && emails.at(-1).body.text.includes('Thank you'));
ok('idempotency-key no email', emails.at(-1).headers['idempotency-key'] === 'entrega-TX-EN');
r = await req('/admin/entregas/TX-EN/historico', { token: 'admin-teste' });
ok('historico enviado', (await r.json()).historico.some(h => h.evento === 'enviado'));
r = await req('/admin/entregas/TX-EN/cancelar', { method: 'POST', token: 'admin-teste', body: {} });
ok('cancelar enviado recusado 409', r.status === 409);
// reenvio do enviado
r = await req('/admin/entregas/TX-EN/reenviar', { method: 'POST', token: 'admin-teste', body: {} });
const reenv = await r.json();
ok('reenvio novo ciclo', r.status === 200 && reenv.reenvios === 1 && reenv.status === 'pendente');
await req('/admin/entregas/processar', { method: 'POST', token: 'admin-teste', body: {} });
ok('reenvio nova idempotency-key', emails.at(-1).headers['idempotency-key'] === 'entrega-TX-EN-r1');

// falhado apos max tentativas + alerta
emailOk = false;
sqlite.prepare(`INSERT INTO vendas (transaction_id,buyer_email,received_at) VALUES ('TX-F','c2@x.pt',?)`).run(agora);
sqlite.prepare(`INSERT INTO entregas (transaction_id,buyer_email,titulo,delivery_link,status,attempts,created_at,updated_at)
  VALUES ('TX-F','c2@x.pt','Livro (PT)','https://dropbox.example/livro','pendente',1,?,?)`).run(agora, agora);
await req('/admin/entregas/processar', { method: 'POST', token: 'admin-teste', body: {} });
ok('falhado apos max tentativas', sqlite.prepare(`SELECT status FROM entregas WHERE transaction_id='TX-F'`).get().status === 'falhado');
ok('alerta entrega falhada', sqlite.prepare(`SELECT COUNT(*) n FROM alertas WHERE tipo='entrega_falhada'`).get().n === 1);
emailOk = true;
// cancelar falhado
r = await req('/admin/entregas/TX-F/cancelar', { method: 'POST', token: 'admin-teste', body: { motivo: 'reembolso' } });
ok('cancelar falhado ok', r.status === 200 && sqlite.prepare(`SELECT delivery_status FROM vendas WHERE transaction_id='TX-F'`).get().delivery_status === 'cancelado');

// sem ficheiro -> reparar -> pendente -> enviado
sqlite.prepare(`INSERT INTO entregas (transaction_id,buyer_email,titulo,status,created_at,updated_at)
  VALUES ('TX-S','c3@x.pt','Novo Livro (PT)','sem_ficheiro_mapeado',?,?)`).run(agora, agora);
r = await req('/admin/entregas/TX-S/reenviar', { method: 'POST', token: 'admin-teste', body: {} });
ok('reenviar sem ficheiro 422', r.status === 422);
r = await req('/admin/entregas/TX-S/reparar', { method: 'POST', token: 'admin-teste', body: { dropbox_path: '../etc/passwd' } });
ok('reparar caminho invalido 400', r.status === 400);
r = await req('/admin/entregas/TX-S/reparar', { method: 'POST', token: 'admin-teste', body: { dropbox_path: '/Livros/novo.pdf' } });
ok('reparar volta a pendente', r.status === 200 && (await r.json()).status === 'pendente');
env.DROPBOX_ACCESS_TOKEN = 'tok-teste';
await req('/admin/entregas/processar', { method: 'POST', token: 'admin-teste', body: {} });
ok('reparada entregue', sqlite.prepare(`SELECT status FROM entregas WHERE transaction_id='TX-S'`).get().status === 'enviado');
ok('email PT por defeito', emails.at(-1).body.subject.includes('o seu livro'));

// listagem minimizada
r = await req('/admin/entregas?estado=enviado', { token: 'admin-teste' });
const lista = await r.json();
ok('listagem mascarada sem link/caminho', lista.entregas.length >= 2 &&
  !JSON.stringify(lista).includes('comprador@x.pt') &&
  !JSON.stringify(lista).includes('dropbox.example') &&
  !JSON.stringify(lista).includes('/Livros/'));
r = await req('/admin/entregas?estado=lixo', { token: 'admin-teste' });
ok('estado invalido 400', r.status === 400);
r = await req('/admin/entregas/NAO-EXISTE/reenviar', { method: 'POST', token: 'admin-teste', body: {} });
ok('entrega inexistente 404', r.status === 404);

// ---------- Ponto 6: autores ----------
sqlite.prepare(`INSERT INTO autores (id,nome,email,estado,consentimento_at,created_at,updated_at)
  VALUES ('autor1','Autora Teste','autora@x.pt','pendente',?,?,?)`).run(agora, agora, agora);
r = await req('/admin/autores/autor1/suspender', { method: 'POST', token: 'admin-teste', body: {} });
ok('pendente->suspenso invalido 409', r.status === 409);
r = await req('/admin/autores/autor1/aprovar', { method: 'POST', token: 'admin-teste', body: { nota: 'obra revista' } });
ok('aprovar ok', r.status === 200 && (await r.json()).estado === 'aprovado');
ok('historico autor registado', sqlite.prepare(`SELECT COUNT(*) n FROM autores_historico WHERE autor_id='autor1' AND estado_novo='aprovado'`).get().n === 1);
ok('notificacao decisao na outbox', sqlite.prepare(`SELECT COUNT(*) n FROM notificacoes WHERE tipo='autor_decisao' AND destinatario='autora@x.pt'`).get().n === 1);
r = await req('/admin/autores/autor1/aprovar', { method: 'POST', token: 'admin-teste', body: {} });
ok('aprovar aprovado invalido 409', r.status === 409);
// token + livro, depois suspender revoga/inativa
sqlite.prepare(`INSERT INTO autor_tokens (id,autor_id,token_hash,created_at,expira_at) VALUES ('t1','autor1',?,?,?)`)
  .run(await sha256Hex('token-autor'), agora, new Date(Date.now() + 86400000).toISOString());
sqlite.prepare(`INSERT INTO livros_autores (id,autor_id,titulo,estado,created_at,updated_at)
  VALUES ('l1','autor1','Livro A','ativo',?,?)`).run(agora, agora);
r = await req('/admin/autores/autor1/suspender', { method: 'POST', token: 'admin-teste', body: { nota: 'pausa' } });
const susp = await r.json();
ok('suspender revoga token e inativa livro', susp.tokens_revogados === 1 && susp.livros_inativados === 1);
r = await req('/autores/eu', { token: 'token-autor' });
ok('token suspenso ja nao autentica', r.status === 401);
r = await req('/admin/autores/autor1/aprovar', { method: 'POST', token: 'admin-teste', body: {} });
ok('suspenso->aprovado reativa', r.status === 200);
// rejeitar a partir de aprovado invalido; suspender depois rejeitar
r = await req('/admin/autores/autor1/rejeitar', { method: 'POST', token: 'admin-teste', body: {} });
ok('aprovado->rejeitado invalido 409', r.status === 409);
await req('/admin/autores/autor1/suspender', { method: 'POST', token: 'admin-teste', body: { notificar: false } });
r = await req('/admin/autores/autor1/rejeitar', { method: 'POST', token: 'admin-teste', body: {} });
ok('suspenso->rejeitado ok', r.status === 200);
r = await req('/admin/autores/autor1/reabrir', { method: 'POST', token: 'admin-teste', body: {} });
ok('rejeitado->pendente reabrir', r.status === 200 && (await r.json()).estado === 'pendente');
r = await req('/admin/autores/inexistente/aprovar', { method: 'POST', token: 'admin-teste', body: {} });
ok('autor inexistente 404', r.status === 404);
// detalhe inclui historico
r = await req('/admin/autores/autor1/detalhe', { token: 'admin-teste' });
ok('detalhe com historico', (await r.json()).historico.length >= 5);

// checklist + fila
sqlite.prepare(`INSERT INTO autor_livros_submissoes (id,autor_id,titulo,sku,lingua,preco,moeda,capa_dropbox_path,pdf_dropbox_path,estado,contrato_versao,contrato_aceite_at,created_at,updated_at)
  VALUES ('s1','autor1','Livro B','SKU1','pt',6.35,'EUR','/c/capa.jpg','/l/livro.pdf','aprovado','v1.0',?,?,?)`).run(agora, agora, agora);
r = await req('/admin/submissoes/s1/checklist', { token: 'admin-teste' });
const chk = await r.json();
ok('checklist aponta em falta', chk.em_falta.includes('autor_aprovado') && chk.em_falta.includes('contrato_ativo_existe') && !chk.pronto_publicar);
ok('checklist passos manuais loja/paypal', chk.passos_manuais.includes('link_paypal'));
await req('/admin/autores/autor1/aprovar', { method: 'POST', token: 'admin-teste', body: { notificar: false } });
sqlite.prepare(`INSERT INTO contratos_autores (versao,titulo,texto_hash,estado,criado_em,ativado_em)
  VALUES ('v1.0','Contrato','abc','ativo',?,?)`).run(agora, agora);
sqlite.prepare(`INSERT INTO autor_contrato_aceites (id,autor_id,versao,texto_hash,aceite_em)
  VALUES ('ac1','autor1','v1.0','abc',?)`).run(agora);
r = await req('/admin/submissoes/s1/checklist', { token: 'admin-teste' });
ok('checklist pronto publicar', (await r.json()).pronto_publicar === true);
r = await req('/admin/autores/fila', { token: 'admin-teste' });
const fila = await r.json();
ok('fila editorial contagens', fila.autores.length >= 1 && fila.entregas.some(e => e.status === 'enviado'));

// backup inclui historicos
r = await req('/admin/backup', { token: 'admin-teste' });
const backup = await r.json();
ok('backup historicos 5+6', backup.contagens.entregas_historico >= 3 && backup.contagens.autores_historico >= 5);

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
