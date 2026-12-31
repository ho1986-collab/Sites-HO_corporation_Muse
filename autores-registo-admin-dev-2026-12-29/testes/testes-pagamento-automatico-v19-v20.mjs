import worker, { validarCandidatura, normalizarPeriodoPagamento,
  proximaDataPagamento, validarPagamentoAutomatico,
  processarPagamentosAutomaticos } from '../worker-ho-grupo-v20-dev.js';
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'OK ' : 'FALHA ') + n); };
const eq = (a, b) => Math.abs(a - b) < 0.001;

// ---- unidade: periodos ----
ok('periodos validos', ['diario','quinzenal','mensal','trimestral','anual']
  .every(p => normalizarPeriodoPagamento(p) === p));
ok('aliases periodo', normalizarPeriodoPagamento('Diário') === 'diario'
  && normalizarPeriodoPagamento('15 dias') === 'quinzenal'
  && normalizarPeriodoPagamento('semanal') === null);
ok('diario +1d', proximaDataPagamento('diario', '2026-12-29T13:00:00.000Z')
  === '2026-12-30T13:00:00.000Z');
ok('quinzenal +15d', proximaDataPagamento('quinzenal', '2026-12-29T13:00:00.000Z')
  === '2027-01-13T13:00:00.000Z');
ok('mensal 31jan->28fev', proximaDataPagamento('mensal', '2027-01-31T09:00:00.000Z')
  === '2027-02-28T09:00:00.000Z');
ok('trimestral +3m', proximaDataPagamento('trimestral', '2026-12-29T13:00:00.000Z')
  === '2027-03-29T13:00:00.000Z');
ok('anual +1a', proximaDataPagamento('anual', '2026-12-29T13:00:00.000Z')
  === '2027-12-29T13:00:00.000Z');
ok('validacao pagamento', validarPagamentoAutomatico({ periodo_pagamento: 'mensal',
  paypal_email: 'Ana@PayPal.pt', confirmacao_paypal: true }).ok
  && validarPagamentoAutomatico({ periodo_pagamento: 'mensal',
    paypal_email: 'ana@paypal.pt' }).erro === 'confirmacao_paypal_em_falta'
  && validarPagamentoAutomatico({ periodo_pagamento: 'semanal',
    paypal_email: 'ana@paypal.pt', confirmacao_paypal: true }).erro
    === 'periodo_pagamento_invalido');
const base = { nome: 'Ana', email: 'ana@x.pt', titulo_obra: 'Livro X',
  consentimento: true, tipo_autor: 'particular', confirmacao_tipo_autor: true };
ok('candidatura sem periodo recusada',
  validarCandidatura(base).erro === 'periodo_pagamento_invalido');
ok('candidatura sem paypal recusada', validarCandidatura({ ...base,
  periodo_pagamento: 'mensal', confirmacao_paypal: true }).erro === 'paypal_email_invalido');
ok('candidatura completa valida', validarCandidatura({ ...base,
  periodo_pagamento: 'quinzenal', paypal_email: 'ana@paypal.pt',
  confirmacao_paypal: true }).dados.periodo_pagamento === 'quinzenal');

// ---- mock D1 ----
class DB {
  constructor() { this.autores = []; this.cand = []; this.rate = new Map();
    this.tokens = []; this.notif = []; this.hist = []; this.pagamentos = [];
    this.comissoes = []; this.alertas = []; this.sessao = null; }
  async batch(s) { for (const x of s) await x.run(); return []; }
  prepare(sql) {
    const db = this; let a = [];
    const st = { bind(...x) { a = x; return st; },
      async run() {
        if (sql.startsWith('CREATE') || sql.startsWith('ALTER')
          || sql.includes('/*rate_limpeza*/')) return { meta: { changes: 0 } };
        if (sql.includes('INSERT OR IGNORE INTO autores')) {
          if (db.autores.some(x => x.email === a[2])) return { meta: { changes: 0 } };
          db.autores.push({ id: a[0], nome: a[1], email: a[2], tipo_autor: a[5],
            nome_fiscal: a[6], nif: a[7], periodo_pagamento: a[9],
            paypal_email: a[10], pagamento_automatico_ativo: 1,
            proximo_pagamento_at: a[11], ultimo_pagamento_at: null, estado: a[13] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('/*autor_pagamento_preencher*/')) {
          const au = db.autores.find(x => x.id === a[5]);
          if (au && (!au.periodo_pagamento || !au.paypal_email)) {
            au.periodo_pagamento ||= a[0]; au.paypal_email ||= a[1];
            au.proximo_pagamento_at ||= a[2]; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('/*autor_pagamento_update*/')) {
          const au = db.autores.find(x => x.id === a[6]);
          if (au) Object.assign(au, { periodo_pagamento: a[0], paypal_email: a[1],
            pagamento_automatico_ativo: a[2], proximo_pagamento_at: a[3] });
          return { meta: { changes: au ? 1 : 0 } };
        }
        if (sql.includes('/*autor_aprovacao_automatica*/')) {
          const au = db.autores.find(x => x.id === a[2]);
          if (au && au.estado === 'pendente') { au.estado = 'aprovado'; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('INSERT INTO autor_candidaturas')) {
          db.cand.push({ autor_id: a[1], titulo_obra: a[2], estado: a[6] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('INSERT INTO autores_historico')) { db.hist.push(a); return { meta: { changes: 1 } }; }
        if (sql.includes('/*autor_token_insert*/')) { db.tokens.push({ autor_id: a[1] }); return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO notificacoes')) { db.notif.push({ dest: a[0], assunto: a[1], msg: a[2] }); return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO alertas')) { db.alertas.push({ chave: a[0], detalhe: a[1] }); return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO admin_audit')) return { meta: { changes: 1 } };
        if (sql.includes('/*pag_auto_insert*/')) {
          db.pagamentos.push({ id: a[0], autor_id: a[1], referencia: a[2], moeda: a[3],
            total_autor: a[4], total_sem_iva_autor: a[5], total_iva_autor: a[6],
            total_iva_retido_divindade: a[7], total_transferencia: a[8],
            n_comissoes: a[9], estado: 'registado', origem: 'automatico',
            periodo_pagamento: a[11], periodo_fim: a[12],
            paypal_email_snapshot: a[13], idempotency_key: a[14],
            paypal_batch_id: null, paypal_status: null, tentativas: 0,
            proxima_tentativa_at: null });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('/*pag_auto_reclamar*/')) {
          const c = db.comissoes.find(x => x.id === a[2]);
          if (c && c.estado === 'pendente' && !c.pagamento_id) {
            c.pagamento_id = a[0]; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('/*pag_auto_libertar*/')) {
          let n = 0; for (const c of db.comissoes)
            if (c.pagamento_id === a[1] && c.estado === 'pendente') { c.pagamento_id = null; n++; }
          return { meta: { changes: n } };
        }
        if (sql.includes('/*pag_auto_batch*/')) {
          const p = db.pagamentos.find(x => x.id === a[4]);
          if (p) Object.assign(p, { paypal_batch_id: a[0], paypal_status: a[1],
            referencia_externa: a[2], tentativas: (p.tentativas || 0) + 1,
            proxima_tentativa_at: a[3], ultimo_erro: null });
          return { meta: { changes: p ? 1 : 0 } };
        }
        if (sql.includes('/*pag_auto_erro_envio*/')) {
          const p = db.pagamentos.find(x => x.id === a[3]);
          if (p) Object.assign(p, { tentativas: a[0], ultimo_erro: a[1],
            paypal_status: 'erro_envio', proxima_tentativa_at: a[2] });
          return { meta: { changes: p ? 1 : 0 } };
        }
        if (sql.includes('/*pag_auto_pago*/')) {
          const p = db.pagamentos.find(x => x.id === a[4]);
          if (p && p.estado === 'registado') Object.assign(p, { estado: 'pago',
            pago_em: a[0], paypal_status: a[1], proxima_tentativa_at: null });
          return { meta: { changes: p ? 1 : 0 } };
        }
        if (sql.includes('/*pag_auto_comissoes_pagas*/')) {
          let n = 0; for (const c of db.comissoes)
            if (c.pagamento_id === a[2] && c.estado === 'pendente') {
              c.estado = 'paga'; c.paga_at = a[0]; n++; }
          return { meta: { changes: n } };
        }
        if (sql.includes('/*pag_auto_anulado*/')) {
          const id = sql.includes('paypal_status') ? a[4] : a[1];
          const p = db.pagamentos.find(x => x.id === id);
          if (p) Object.assign(p, { estado: 'anulado',
            paypal_status: sql.includes('paypal_status') ? a[1] : p.paypal_status });
          return { meta: { changes: p ? 1 : 0 } };
        }
        if (sql.includes('/*pag_auto_estado_paypal*/')) {
          const p = db.pagamentos.find(x => x.id === a[3]);
          if (p) Object.assign(p, { paypal_status: a[0], proxima_tentativa_at: a[2] });
          return { meta: { changes: p ? 1 : 0 } };
        }
        if (sql.includes('/*pag_auto_avancar*/')) {
          const au = db.autores.find(x => x.id === a[2]);
          if (au && au.proximo_pagamento_at === a[3]) {
            au.proximo_pagamento_at = a[0]; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('/*pag_auto_ultimo*/')) {
          const au = db.autores.find(x => x.id === a[2]);
          if (au) au.ultimo_pagamento_at = a[0];
          return { meta: { changes: au ? 1 : 0 } };
        }
        return { meta: { changes: 0 } };
      },
      async first() {
        if (sql.includes('/*rate_upsert*/')) { const k = a[0] + '|' + a[1];
          const n = (db.rate.get(k) || 0) + 1; db.rate.set(k, n); return { contagem: n }; }
        if (sql.includes('/*autor_existente*/')) return db.autores.find(x => x.email === a[0]) || null;
        if (sql.includes('/*candidatura_dup*/')) { const au = db.autores.find(x => x.email === a[0]);
          if (!au) return null;
          return db.cand.find(x => x.autor_id === au.id
            && x.titulo_obra.toLowerCase() === a[1].toLowerCase()
            && ['pendente', 'aprovada'].includes(x.estado)) || null; }
        if (sql.includes('/*autor_auth*/')) return db.sessao;
        if (sql.includes('/*pag_auto_autor_por_id*/')) {
          const au = db.autores.find(x => x.id === a[0]); return au ? { ...au } : null; }
        if (sql.includes('/*pag_auto_por_idempotency*/'))
          return db.pagamentos.find(x => x.idempotency_key === a[0]) || null;
        if (sql.includes('SELECT 1 AS um')) return { um: 1 };
        return null;
      },
      async all() {
        if (sql.includes('PRAGMA')) return { results: [] };
        if (sql.includes('/*pag_auto_existentes*/')) return { results: db.pagamentos
          .filter(p => p.origem === 'automatico' && p.estado === 'registado'
            && (!p.proxima_tentativa_at || p.proxima_tentativa_at <= a[0])) };
        if (sql.includes('/*pag_auto_autores*/')) return { results: db.autores
          .filter(x => x.estado === 'aprovado' && x.pagamento_automatico_ativo === 1
            && x.periodo_pagamento && x.paypal_email
            && x.proximo_pagamento_at && x.proximo_pagamento_at <= a[0])
          .map(x => ({ ...x })) };
        if (sql.includes('/*pag_auto_comissoes*/')) return { results: db.comissoes
          .filter(c => c.autor_id === a[0] && c.estado === 'pendente'
            && !c.pagamento_id && c.created_at <= a[1]).map(c => ({ ...c })) };
        return { results: [] };
      } };
    return st;
  }
}
const ORIG = 'https://ho1986-collab.github.io';
const mk = (db, extra = {}) => ({ DB: db, AUTORES_CANDIDATURAS_ATIVAS: 'true',
  ADMIN_TOKEN: 'adm', PAYPAL_ENV: 'sandbox', PAYPAL_CLIENT_ID: 'cid',
  PAYPAL_CLIENT_SECRET: 'sec', PAYPAL_WEBHOOK_ID: 'wh',
  PAGAMENTOS_AUTOMATICOS_AUTORES: 'true', PAYPAL_PAYOUTS_ATIVO: 'true', ...extra });
const postCand = (env, body, ip = '1.1.1.1') => worker.fetch(new Request(
  'https://x/autores/candidatura', { method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, origin: ORIG },
    body: JSON.stringify(body) }), env);
function fetchPayPal({ itemStatus = 'SUCCESS', createHttp = 201 } = {}) {
  const calls = [];
  const impl = async (url, opts = {}) => {
    calls.push({ url: String(url), opts,
      body: opts.body && String(opts.body).startsWith('{') ? JSON.parse(opts.body) : null });
    if (String(url).includes('/v1/oauth2/token'))
      return Response.json({ access_token: 'tok' });
    if (opts.method === 'POST' && String(url).endsWith('/v1/payments/payouts')) {
      if (createHttp !== 201) return Response.json({ name: 'INTERNAL_ERROR' },
        { status: createHttp });
      return Response.json({ batch_header: { payout_batch_id: 'BATCH1',
        batch_status: 'PENDING' } }, { status: 201 });
    }
    if (String(url).includes('/v1/payments/payouts/'))
      return Response.json({ batch_header: { batch_status: 'SUCCESS' },
        items: [{ payout_item_id: 'ITEM1', transaction_status: itemStatus,
          transaction_id: 'TXPP1' }] });
    return Response.json({}, { status: 404 });
  };
  impl.calls = calls;
  impl.creates = () => calls.filter(c => c.opts.method === 'POST'
    && c.url.endsWith('/v1/payments/payouts'));
  return impl;
}
const comissao = (id, autorId, valor, transferir, created, extra = {}) => ({
  id, autor_id: autorId, valor_autor: valor, valor_a_transferir_autor: transferir,
  iva_a_entregar_autor: Math.round((transferir - valor) * 100) / 100,
  iva_retido_divindade: 0, responsabilidade_iva: 'autor', moeda: 'EUR',
  estado: 'pendente', pagamento_id: null, created_at: created, ...extra });
const autorDue = (db, periodo = 'mensal') => {
  const au = { id: 'a1', nome: 'Ana', email: 'ana@x.pt', estado: 'aprovado',
    tipo_autor: 'eni', periodo_pagamento: periodo,
    paypal_email: 'ana@paypal.pt', pagamento_automatico_ativo: 1,
    proximo_pagamento_at: '2027-01-29T12:00:00.000Z', ultimo_pagamento_at: null };
  db.autores.push(au); return au;
};

// ---- registo + painel ----
let db = new DB(), env = mk(db);
let r = await worker.fetch(new Request('https://x/health'), env);
ok('health v20', (await r.json()).version === 20);
r = await postCand(env, { ...base, periodo_pagamento: 'quinzenal',
  paypal_email: 'ana@paypal.pt', confirmacao_paypal: true });
let j = await r.json();
ok('registo quinzenal + paypal guardados', r.status === 202
  && j.periodo_pagamento === 'quinzenal'
  && j.paypal_email_mascarado === 'a***@paypal.pt'
  && db.autores[0].paypal_email === 'ana@paypal.pt'
  && Boolean(db.autores[0].proximo_pagamento_at));
ok('email token explica pagamento automatico',
  db.notif[0].msg.includes('Quinzenal') && db.notif[0].msg.includes('ana@paypal.pt'));
r = await postCand(env, { ...base, titulo_obra: 'Livro Y',
  periodo_pagamento: 'diario', paypal_email: 'outro@paypal.pt',
  confirmacao_paypal: true }, '1.1.1.2');
ok('re-registo nao desvia paypal/periodo', db.autores[0].paypal_email === 'ana@paypal.pt'
  && db.autores[0].periodo_pagamento === 'quinzenal');
r = await worker.fetch(new Request('https://x/autores/painel'), env);
const painel = await r.text();
ok('painel: pagamento automatico 5 periodos', painel.includes('Pagamento automático')
  && ['diario','quinzenal','mensal','trimestral','anual']
    .every(p => painel.includes(`value="${p}"`))
  && painel.includes('confirmacao_paypal'));
// mudar no painel autenticado
db = new DB(); autorDue(db);
db.sessao = { token_id: 't', expira_at: '2999-01-01', revogado_at: null,
  autor_id: 'a1', nome: 'Ana', email: 'ana@x.pt', estado: 'aprovado',
  pais: 'Portugal', tipo_autor: 'eni', nome_fiscal: 'Ana', nif: '123456789',
  periodo_pagamento: 'mensal', paypal_email: 'ana@paypal.pt',
  pagamento_automatico_ativo: 1,
  proximo_pagamento_at: '2027-01-29T12:00:00.000Z', ultimo_pagamento_at: null };
env = mk(db);
const postPag = body => worker.fetch(new Request(
  'https://x/autores/pagamento-automatico', { method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify(body) }), env);
r = await postPag({ periodo_pagamento: 'mensal', paypal_email: 'novo@paypal.pt',
  confirmacao_paypal: true, pagamento_automatico_ativo: true });
j = await r.json();
ok('painel: mudar so email mantem data', r.status === 200
  && j.pagamento_automatico.paypal_email === 'novo@paypal.pt'
  && j.pagamento_automatico.proximo_pagamento_at === '2027-01-29T12:00:00.000Z');
db.sessao.paypal_email = 'novo@paypal.pt';
r = await postPag({ periodo_pagamento: 'diario', paypal_email: 'novo@paypal.pt',
  confirmacao_paypal: true, pagamento_automatico_ativo: false });
j = await r.json();
ok('painel: mudar periodo + pausar', j.pagamento_automatico.periodo_pagamento === 'diario'
  && j.pagamento_automatico.ativo === false && db.autores[0].pagamento_automatico_ativo === 0);

// ---- motor: desligado ----
db = new DB(); autorDue(db);
db.comissoes.push(comissao('c1', 'a1', 4.79, 5.15, '2027-01-10T00:00:00.000Z'));
let fp = fetchPayPal();
let res = await processarPagamentosAutomaticos(
  mk(db, { PAYPAL_PAYOUTS_ATIVO: 'false' }),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
ok('motor desligado nao chama PayPal', res.motivo.includes('desativado')
  && fp.calls.length === 0 && db.pagamentos.length === 0);

// ---- motor: pago mensal ENI (com IVA) ----
fp = fetchPayPal();
db.comissoes.push(comissao('c2', 'a1', 4.79, 5.15, '2027-01-20T00:00:00.000Z'));
db.comissoes.push(comissao('c3', 'a1', 4.79, 5.15, '2027-02-01T00:00:00.000Z'));
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
const create = fp.creates()[0];
ok('payout criado 10,30 para email autor', res.pagos === 1 && res.acumulados === 0 && fp.creates().length === 1
  && create.body.items[0].receiver === 'ana@paypal.pt'
  && create.body.items[0].recipient_type === 'EMAIL'
  && create.body.items[0].amount.value === '10.30'
  && create.body.sender_batch_header.sender_batch_id === db.pagamentos[0].referencia
  && create.opts.headers['paypal-request-id'] === db.pagamentos[0].referencia);
ok('comissoes do periodo pagas, futura fica pendente',
  db.pagamentos[0].estado === 'pago'
  && db.comissoes.find(c => c.id === 'c1').estado === 'paga'
  && db.comissoes.find(c => c.id === 'c3').estado === 'pendente'
  && !db.comissoes.find(c => c.id === 'c3').pagamento_id);
ok('agenda avanca 1 mes e ultimo pagamento registado',
  db.autores[0].proximo_pagamento_at === '2027-02-28T12:00:00.000Z'
  && db.autores[0].ultimo_pagamento_at === '2027-01-29T12:00:00.000Z'
  && db.notif.some(n => n.assunto.includes('comissões pagas')));

// ---- abaixo do minimo acumula ----
db = new DB(); autorDue(db);
db.comissoes.push(comissao('c1', 'a1', 4.79, 4.79, '2027-01-10T00:00:00.000Z',
  { iva_a_entregar_autor: 0, iva_retido_divindade: 0.36, responsabilidade_iva: 'divindade' }));
fp = fetchPayPal();
res = await processarPagamentosAutomaticos(mk(db, { COMISSOES_PAGAMENTO_MINIMO: '10' }),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
ok('abaixo minimo acumula sem payout', res.acumulados === 1 && fp.creates().length === 0
  && db.comissoes[0].estado === 'pendente' && !db.comissoes[0].pagamento_id
  && db.autores[0].proximo_pagamento_at === '2027-02-28T12:00:00.000Z');

// ---- sem snapshot bloqueia ----
db = new DB(); autorDue(db);
db.comissoes.push(comissao('c1', 'a1', 4.79, null, '2027-01-10T00:00:00.000Z',
  { responsabilidade_iva: null }));
fp = fetchPayPal();
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
ok('sem snapshot IVA bloqueia sem avancar', res.bloqueados === 1
  && fp.creates().length === 0
  && db.autores[0].proximo_pagamento_at === '2027-01-29T12:00:00.000Z'
  && db.alertas.length === 1);

// ---- UNCLAIMED nao duplica ----
db = new DB(); autorDue(db, 'diario');
db.comissoes.push(comissao('c1', 'a1', 4.79, 5.15, '2027-01-28T00:00:00.000Z'));
fp = fetchPayPal({ itemStatus: 'UNCLAIMED' });
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T13:00:00.000Z', fetchImpl: fp });
ok('UNCLAIMED reserva sem duplicar', fp.creates().length === 1
  && db.pagamentos[0].estado === 'registado'
  && db.pagamentos[0].paypal_status === 'UNCLAIMED'
  && db.comissoes[0].estado === 'pendente' && Boolean(db.comissoes[0].pagamento_id)
  && db.notif.some(n => n.assunto.includes('confirme a sua conta PayPal')));

// ---- FAILED liberta ----
db = new DB(); const auF = autorDue(db); auF.proximo_pagamento_at = '2027-03-01T00:00:00.000Z';
db.comissoes.push(comissao('c1', 'a1', 4.79, 5.15, '2027-01-10T00:00:00.000Z',
  { pagamento_id: 'p1' }));
db.pagamentos.push({ id: 'p1', autor_id: 'a1', referencia: 'DIV-20270129-AAAA',
  moeda: 'EUR', total_transferencia: 5.15, estado: 'registado',
  origem: 'automatico', periodo_pagamento: 'mensal',
  periodo_fim: '2027-01-29T12:00:00.000Z', paypal_email_snapshot: 'ana@paypal.pt',
  paypal_batch_id: 'BATCH1', paypal_status: 'PENDING', tentativas: 1,
  proxima_tentativa_at: null });
fp = fetchPayPal({ itemStatus: 'FAILED' });
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
ok('FAILED anula e liberta comissao', res.anulados === 1
  && db.pagamentos[0].estado === 'anulado' && !db.comissoes[0].pagamento_id
  && db.comissoes[0].estado === 'pendente');

// ---- erro HTTP retry idempotente ----
db = new DB(); autorDue(db);
db.comissoes.push(comissao('c1', 'a1', 4.79, 5.15, '2027-01-10T00:00:00.000Z'));
fp = fetchPayPal({ createHttp: 500 });
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T12:00:00.000Z', fetchImpl: fp });
const refRetry = db.pagamentos[0].referencia;
ok('erro envio reserva e agenda retry', res.erros === 1
  && db.pagamentos.length === 1 && db.pagamentos[0].tentativas === 1
  && db.pagamentos[0].proxima_tentativa_at === '2027-01-29T13:00:00.000Z'
  && db.autores[0].proximo_pagamento_at === '2027-01-29T12:00:00.000Z');
fp = fetchPayPal();
res = await processarPagamentosAutomaticos(mk(db),
  { agora: '2027-01-29T14:00:00.000Z', fetchImpl: fp });
ok('retry usa mesmo lote/referencia e paga', res.pagos === 1
  && db.pagamentos.length === 1 && db.pagamentos[0].referencia === refRetry
  && fp.creates()[0].body.sender_batch_header.sender_batch_id === refRetry
  && db.comissoes[0].estado === 'paga');

// ---- formulario ----
const form = readFileSync(new URL('../site/autores/index.html', import.meta.url), 'utf8');
ok('formulario periodo + paypal + confirmacao',
  ['diario','quinzenal','mensal','trimestral','anual']
    .every(p => form.includes(`value="${p}"`))
  && form.includes('name="paypal_email"') && form.includes('confirmacao_paypal')
  && form.includes('>Amostra</a>'));

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
