import worker, { validarLead, transicaoLeadValida } from '../worker-ho-grupo-v15-dev.js';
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
  LEADS_ATIVOS: 'true', LEADS_NOTIFY_EMAIL: 'interno@ho.pt',
  ENTREGAS_AUTOMATICAS: 'true', DROPBOX_ACCESS_TOKEN: 'dropbox-teste',
  RESEND_API_KEY: 'resend-teste', EMAIL_FROM: 'DIVINDADE <livros@ho.pt>' };
const ctx = { waitUntil(p) { this.p = p; } };
const req = (u, { method = 'GET', token, body, headers = {} } = {}, e = env) =>
  worker.fetch(new Request('https://x' + u, { method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined }), e, ctx);

// Mocks externos: PayPal verify, Dropbox link, Resend email.
const chamadas = [];
globalThis.fetch = async (url, opts = {}) => {
  chamadas.push({ url: String(url), body: opts.body });
  if (String(url).includes('/v1/oauth2/token'))
    return Response.json({ access_token: 'tok' });
  if (String(url).includes('verify-webhook-signature'))
    return Response.json({ verification_status: 'SUCCESS' });
  if (String(url).includes('create_shared_link'))
    return Response.json({ url: 'https://dropbox.example/livro.pdf' });
  if (String(url).includes('api.resend.com'))
    return Response.json({ id: 'email-1' });
  return new Response('{}', { status: 404 });
};

let r = await req('/health');
ok('health v15', (await r.json()).version === 15);
r = await req('/admin/gestao');
const gestao = await r.text();
ok('gestao shell protegida sem dados/token', r.status === 200 && gestao.includes('Area protegida') && !gestao.includes('admin-teste'));
r = await req('/admin/leads');
ok('leads sem token 401', r.status === 401);
r = await req('/admin/leads', { token: 'errado' });
ok('leads token errado 401', r.status === 401);

// CRM: criar leads 2 empresas
const lead = (empresa, email) => ({ empresa, nome: 'Cliente Teste', empresa_cliente: 'Empresa Lda',
  email, telefone: '910000000', servico: 'Diagnostico', mensagem: 'Quero proposta', consentimento: true, origem: 'teste' });
r = await req('/leads', { method: 'POST', body: lead('consultoria', 'a@x.pt'), headers: { origin: 'https://ho1986-collab.github.io' } });
const l1 = await r.json();
ok('lead consultoria 201 referencia', r.status === 201 && /^HO-\d{8}-/.test(l1.referencia));
r = await req('/leads', { method: 'POST', body: lead('energia', 'b@x.pt') });
ok('lead energia 201', r.status === 201);
r = await req('/leads', { method: 'POST', body: { ...lead('energia', 'c@x.pt'), consentimento: false } });
ok('lead sem consentimento 400', r.status === 400);
ok('validarLead honeypot', validarLead({ ...lead('energia', 'd@x.pt'), website: 'x' }) === 'spam');
ok('transicoes lead', transicaoLeadValida('novo', 'contactado') && !transicaoLeadValida('proposta_enviada', 'novo') && transicaoLeadValida('perdido', 'em_analise'));
await ctx.p; // notificacoes processadas via waitUntil
const notif = sqlite.prepare(`SELECT estado, COUNT(*) n FROM notificacoes GROUP BY estado`).all();
ok('notificacoes confirmacao+interno enviadas mock', notif.some(x => x.estado === 'enviada' && x.n >= 2));

// Token comercial so consultoria
r = await req('/admin/tokens', { method: 'POST', token: 'admin-teste',
  body: { ator: 'comercial_consultoria', papel: 'comercial', empresas: ['consultoria'], dias: 30 } });
const tok = await r.json();
ok('token papel criado uma vez', r.status === 201 && tok.token.startsWith('ho_'));
const hashRow = sqlite.prepare('SELECT token_hash FROM admin_tokens WHERE id=?').get(tok.id);
ok('token guardado so hash', hashRow.token_hash !== tok.token && hashRow.token_hash.length === 64);
r = await req('/admin/leads', { token: tok.token });
const leadsComercial = await r.json();
ok('comercial ve so consultoria', leadsComercial.leads.length === 1 && leadsComercial.leads[0].empresa === 'consultoria');
r = await req('/admin/leads?empresa=energia', { token: tok.token });
ok('comercial bloqueado energia 403', r.status === 403);
r = await req('/admin/vendas', { token: tok.token });
ok('comercial bloqueado vendas 403', r.status === 403);
r = await req('/admin/backup', { token: tok.token });
ok('comercial bloqueado backup 403', r.status === 403);
const leadId = leadsComercial.leads[0].id;
r = await req('/admin/leads/' + leadId, { method: 'PATCH', token: tok.token,
  body: { estado: 'contactado', responsavel: 'Hugo', proximo_seguimento: '2027-01-05', nota: 'Ligar' } });
ok('lead estado atualizado', r.status === 200 && (await r.json()).estado === 'contactado');
r = await req('/admin/leads/' + leadId, { method: 'PATCH', token: tok.token, body: { estado: 'novo' } });
ok('lead retrocesso invalido 400', r.status === 400);
const hist = sqlite.prepare('SELECT COUNT(*) n FROM leads_historico WHERE lead_id=?').get(leadId);
ok('historico lead registado', hist.n === 2);
r = await req('/admin/leads?formato=csv', { token: 'admin-teste' });
const csv = await r.text();
ok('csv leads admin 2 empresas', csv.includes('consultoria') && csv.includes('energia'));
const audit = sqlite.prepare('SELECT COUNT(*) n FROM admin_audit').get();
ok('audit log registado', audit.n >= 4);
// Revogar token
r = await req(`/admin/tokens/${tok.id}/revogar`, { method: 'POST', token: 'admin-teste' });
ok('token revogado', r.status === 200);
r = await req('/admin/leads', { token: tok.token });
ok('token revogado 401', r.status === 401);

// PayPal webhook assinado (mock verify) -> venda -> entrega automatica
const evento = { id: 'EV1', event_type: 'PAYMENT.CAPTURE.COMPLETED',
  resource: { id: 'TX-P0-1', status: 'COMPLETED', custom_id: 'Animais Selvagens PT',
    amount: { value: '6.35', currency_code: 'EUR' },
    payer: { email_address: 'comprador@x.pt', name: { given_name: 'Ana', surname: 'Teste' } } } };
const whHeaders = { 'paypal-transmission-id': 't1', 'paypal-transmission-time': new Date().toISOString(),
  'paypal-cert-url': 'https://api.sandbox.paypal.com/cert', 'paypal-auth-algo': 'SHA256withRSA', 'paypal-transmission-sig': 'sig' };
r = await req('/webhook/paypal', { method: 'POST', body: evento, headers: whHeaders });
const wh = await r.json();
ok('webhook venda registada', r.status === 200 && wh.venda_registada === true);
await ctx.p; // entrega automatica waitUntil
let ent = sqlite.prepare('SELECT status, delivery_link, attempts FROM entregas WHERE transaction_id=?').get('TX-P0-1');
ok('entrega automatica enviada com link Dropbox', ent.status === 'enviado' && ent.delivery_link.includes('dropbox.example'));
ok('email entrega chamado', chamadas.some(c => c.url.includes('api.resend.com') && String(c.body).includes('comprador@x.pt')));
r = await req('/webhook/paypal', { method: 'POST', body: evento, headers: whHeaders });
ok('webhook duplicado idempotente', (await r.json()).duplicate === true);
const vendas = sqlite.prepare('SELECT COUNT(*) n FROM vendas').get();
ok('uma so venda apos duplicado', vendas.n === 1);

// Backup exportar + verificar + adulterado rejeitado
r = await req('/admin/backup', { token: 'admin-teste' });
const backup = await r.json();
ok('backup checksum+contagens', Boolean(backup.checksum_sha256) && backup.contagens.leads === 2 && backup.contagens.vendas === 1);
ok('backup sem token hashes', !JSON.stringify(backup).includes(hashRow.token_hash));
r = await req('/admin/backup/verificar', { method: 'POST', token: 'admin-teste', body: backup });
ok('backup verificar dry-run ok', r.status === 200 && (await r.json()).restauro === 'dry_run_sem_escrever');
const adulterado = JSON.parse(JSON.stringify(backup)); adulterado.tabelas.leads[0].nome = 'X';
r = await req('/admin/backup/verificar', { method: 'POST', token: 'admin-teste', body: adulterado });
ok('backup adulterado 400', r.status === 400);

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
