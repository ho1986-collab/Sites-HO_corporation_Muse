import worker, { calcularComissao, validarCandidatura, resumoComissoes,
  normalizarTipoAutor, responsabilidadeIva, nifPtValido }
  from '../worker-ho-grupo-v20-dev.js';
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'OK ' : 'FALHA ') + n); };
const eq = (a, b) => Math.abs(a - b) < 0.001;

// ---- calculo 6,35 EUR, IVA 6%: sem IVA 5,99; IVA 0,36; 80%=4,79; 20%=1,20
let c = calcularComissao(6.35, 0.06, null, 'particular');
ok('particular: autor 4,79 sem IVA', eq(c.valor_autor, 4.79) && eq(c.valor_divindade, 1.20));
ok('particular: DIVINDADE retem IVA 0,36', c.responsabilidade_iva === 'divindade'
  && eq(c.iva_retido_divindade, 0.36) && eq(c.iva_a_entregar_autor, 0));
ok('particular: transferir 4,79', eq(c.valor_a_transferir_autor, 4.79));
for (const tipo of ['eni', 'empresa']) {
  c = calcularComissao(6.35, 0.06, null, tipo);
  ok(tipo + ': 80/20 sem IVA mantem-se', eq(c.valor_autor, 4.79) && eq(c.valor_divindade, 1.20));
  ok(tipo + ': autor recebe com IVA e entrega-o', c.responsabilidade_iva === 'autor'
    && eq(c.iva_a_entregar_autor, 0.36) && eq(c.iva_retido_divindade, 0));
  ok(tipo + ': transferir 5,15 (4,79+0,36)', eq(c.valor_a_transferir_autor, 5.15));
  ok(tipo + ': soma fecha 6,35', eq(c.valor_a_transferir_autor + c.valor_divindade, 6.35));
}
c = calcularComissao(6.35, 0.06, null, null);
ok('sem tipo: sem responsabilidade/transferencia assumida',
  c.responsabilidade_iva === null && c.valor_a_transferir_autor === null);
c = calcularComissao(6.35, null, null, 'eni');
ok('sem taxa IVA: por_definir_iva', c.estado === 'por_definir_iva' && c.valor_autor === null);
ok('aliases tipo', normalizarTipoAutor('ENI') === 'eni'
  && normalizarTipoAutor('Empresário em Nome Individual') === 'eni'
  && responsabilidadeIva('empresa') === 'autor');
ok('NIF PT checksum', nifPtValido('123456789') && !nifPtValido('123456780'));

// ---- validacao candidatura ----
const base = { nome: 'Ana', email: 'ana@x.pt', titulo_obra: 'Livro X', consentimento: true, periodo_pagamento: 'mensal', paypal_email: 'ana@paypal.pt', confirmacao_paypal: true };
ok('sem tipo_autor recusado', validarCandidatura(base).erro === 'tipo_autor_invalido');
ok('particular sem NIF aceite', validarCandidatura({ ...base, tipo_autor: 'particular',
  confirmacao_tipo_autor: true }).ok);
ok('sem confirmacao tipo recusado', validarCandidatura({ ...base,
  tipo_autor: 'particular' }).erro === 'confirmacao_tipo_autor_em_falta');
ok('ENI sem nome fiscal recusado', validarCandidatura({ ...base, tipo_autor: 'eni',
  confirmacao_tipo_autor: true, nif: '123456789' }).erro === 'nome_fiscal_em_falta');
ok('ENI sem NIF recusado', validarCandidatura({ ...base, tipo_autor: 'eni',
  confirmacao_tipo_autor: true, nome_fiscal: 'Ana' }).erro === 'nif_em_falta');
ok('empresa NIF invalido recusado', validarCandidatura({ ...base, tipo_autor: 'empresa',
  confirmacao_tipo_autor: true, nome_fiscal: 'Ana Lda', nif: '123456780' }).erro === 'nif_invalido');
const vEmp = validarCandidatura({ ...base, tipo_autor: 'empresa',
  confirmacao_tipo_autor: true, nome_fiscal: 'Ana Lda', nif: '123456789' });
ok('empresa valida com dados fiscais', vEmp.ok && vEmp.dados.tipo_autor === 'empresa'
  && vEmp.dados.nif === '123456789');

// ---- resumo dashboard ----
const resumo = resumoComissoes([
  { estado: 'pendente', valor_autor: 4.79, valor_divindade: 1.20, preco_sem_iva: 5.99,
    valor_iva: 0.36, iva_retido_divindade: 0.36, iva_a_entregar_autor: 0,
    valor_a_transferir_autor: 4.79 },
  { estado: 'pendente', valor_autor: 4.79, valor_divindade: 1.20, preco_sem_iva: 5.99,
    valor_iva: 0.36, iva_retido_divindade: 0, iva_a_entregar_autor: 0.36,
    valor_a_transferir_autor: 5.15 },
]);
ok('resumo: transferir total 9,94', eq(resumo[0].total_a_transferir_autor, 9.94));
ok('resumo: IVA autor 0,36 / IVA DIVINDADE 0,36',
  eq(resumo[0].total_iva_a_entregar_autor, 0.36)
  && eq(resumo[0].total_iva_retido_divindade, 0.36));

// ---- integracao candidatura + painel + pagamentos (mock D1) ----
class DB {
  constructor() { this.autores = []; this.cand = []; this.rate = new Map();
    this.tokens = []; this.notif = []; this.hist = []; this.pagamentos = [];
    this.comissoesPagamento = []; this.sessao = null; }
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
            nome_fiscal: a[6], nif: a[7], periodo_pagamento: a[9], paypal_email: a[10], proximo_pagamento_at: a[11], estado: a[13] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('/*autor_tipo_preencher*/')) {
          const au = db.autores.find(x => x.id === a[5]);
          if (au && !au.tipo_autor) { au.tipo_autor = a[0]; au.nome_fiscal = a[1]; au.nif = a[2];
            return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('/*autor_aprovacao_automatica*/')) {
          const au = db.autores.find(x => x.id === a[2]);
          if (au && au.estado === 'pendente') { au.estado = 'aprovado'; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        }
        if (sql.includes('/*autor_tipo_update*/') || sql.includes('/*autor_tipo_admin_update*/')) {
          const au = db.autores.find(x => x.id === a[5]);
          if (au) { au.tipo_autor = a[0]; au.nome_fiscal = a[1]; au.nif = a[2]; }
          return { meta: { changes: au ? 1 : 0 } };
        }
        if (sql.includes('INSERT INTO autor_candidaturas')) {
          db.cand.push({ autor_id: a[1], titulo_obra: a[2], estado: a[6] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('INSERT INTO autores_historico')) { db.hist.push(a); return { meta: { changes: 1 } }; }
        if (sql.includes('/*autor_token_insert*/')) { db.tokens.push({ autor_id: a[1], hash: a[2] }); return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO notificacoes')) { db.notif.push({ dest: a[0], msg: a[2] }); return { meta: { changes: 1 } }; }
        if (sql.includes('INSERT INTO comissoes_pagamentos')) {
          db.pagamentos.push({ id: a[0], autor_id: a[1], referencia: a[2], total_autor: a[4],
            total_sem_iva_autor: a[5], total_iva_autor: a[6],
            total_iva_retido_divindade: a[7], total_transferencia: a[8] });
          return { meta: { changes: 1 } };
        }
        if (sql.includes('INSERT INTO admin_audit')) return { meta: { changes: 1 } };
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
        if (sql.includes('SELECT id,estado,tipo_autor FROM autores')) {
          return db.autores.find(x => x.id === a[0]) || null; }
        if (sql.includes('SELECT 1 AS um')) return { um: 1 };
        return null;
      },
      async all() {
        if (sql.includes('FROM comissoes WHERE autor_id=? AND estado=')) {
          return { results: db.comissoesPagamento }; }
        return { results: [] };
      } };
    return st;
  }
}
const ORIG = 'https://ho1986-collab.github.io';
const mk = db => ({ DB: db, AUTORES_CANDIDATURAS_ATIVAS: 'true', ADMIN_TOKEN: 'adm',
  PAYPAL_ENV: 'live', PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y', PAYPAL_WEBHOOK_ID: 'z' });
const postCand = (env, body, ip = '1.1.1.1') => worker.fetch(new Request(
  'https://x/autores/candidatura', { method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, origin: ORIG },
    body: JSON.stringify(body) }), env);

let db = new DB(), env = mk(db);
let r = await worker.fetch(new Request('https://x/health'), env);
ok('health v20', (await r.json()).version===20);
r = await postCand(env, { ...base, tipo_autor: 'eni', confirmacao_tipo_autor: true,
  nome_fiscal: 'Ana', nif: '123456789' });
let j = await r.json();
ok('registo ENI aprovado automatico com tipo', r.status === 202 && j.estado === 'aprovado'
  && j.tipo_autor === 'eni' && j.responsabilidade_iva === 'autor'
  && db.autores[0].tipo_autor === 'eni' && db.autores[0].nif === '123456789');
ok('email token explica IVA do ENI', db.notif[0].msg.includes('ENI')
  && db.notif[0].msg.includes('entrega esse IVA ao Estado'));
r = await postCand(env, { ...base, titulo_obra: 'Livro Y', tipo_autor: 'particular',
  confirmacao_tipo_autor: true }, '1.1.1.2');
ok('re-registo nao muda tipo sem autenticacao', db.autores[0].tipo_autor === 'eni');
// autor antigo sem tipo preenche
db = new DB(); db.autores.push({ id: 'old', nome: 'B', email: 'b@x.pt', estado: 'pendente', tipo_autor: null });
env = mk(db);
r = await postCand(env, { ...base, email: 'b@x.pt', tipo_autor: 'particular',
  confirmacao_tipo_autor: true });
ok('antigo sem tipo: preenche particular + aprova', db.autores[0].tipo_autor === 'particular'
  && db.autores[0].estado === 'aprovado');
// painel HTML mostra tipo/transferir
r = await worker.fetch(new Request('https://x/autores/painel'), env);
const painel = await r.text();
ok('painel autor: tipo fiscal + valor a transferir', painel.includes('Tipo fiscal')
  && painel.includes('total_a_transferir_autor') && painel.includes('IVA a entregar por si'));
// alterar tipo autenticado
db = new DB(); db.autores.push({ id: 'a1', nome: 'Ana', email: 'ana@x.pt', estado: 'aprovado',
  tipo_autor: 'particular', nome_fiscal: null, nif: null });
db.sessao = { token_id: 't1', expira_at: '2999-01-01', revogado_at: null, autor_id: 'a1',
  nome: 'Ana', email: 'ana@x.pt', estado: 'aprovado', pais: 'Portugal',
  tipo_autor: 'particular', nome_fiscal: null, nif: null };
env = mk(db);
r = await worker.fetch(new Request('https://x/autores/tipo-fiscal', { method: 'POST',
  headers: { authorization: 'Bearer tok', 'content-type': 'application/json' },
  body: JSON.stringify({ tipo_autor: 'empresa', nome_fiscal: 'Ana Lda',
    nif: '123456789', confirmacao_tipo_autor: true }) }), env);
j = await r.json();
ok('painel: mudar particular->empresa', r.status === 200 && j.responsabilidade_iva === 'autor'
  && db.autores[0].tipo_autor === 'empresa' && db.hist.length === 1);
// pagamento lote ENI transfere com IVA
db.comissoesPagamento = [{ id: 'c1', valor_autor: 4.79, valor_a_transferir_autor: 5.15,
  iva_a_entregar_autor: 0.36, iva_retido_divindade: 0, responsabilidade_iva: 'autor', moeda: 'EUR' }];
r = await worker.fetch(new Request('https://x/admin/comissoes/pagamentos', { method: 'POST',
  headers: { authorization: 'Bearer adm', 'content-type': 'application/json' },
  body: JSON.stringify({ autor_id: 'a1' }) }), env);
j = await r.json();
ok('lote empresa: transfere 5,15 com IVA', r.status === 201 && eq(j.total_transferencia, 5.15)
  && eq(j.total_sem_iva_autor, 4.79) && eq(j.total_iva_autor, 0.36)
  && eq(db.pagamentos[0].total_transferencia, 5.15));
// lote bloqueado sem snapshot
db.comissoesPagamento = [{ id: 'c2', valor_autor: 4.79, valor_a_transferir_autor: null,
  iva_a_entregar_autor: null, iva_retido_divindade: null, responsabilidade_iva: null, moeda: 'EUR' }];
r = await worker.fetch(new Request('https://x/admin/comissoes/pagamentos', { method: 'POST',
  headers: { authorization: 'Bearer adm', 'content-type': 'application/json' },
  body: JSON.stringify({ autor_id: 'a1' }) }), env);
ok('lote sem snapshot IVA bloqueado', r.status === 422
  && (await r.json()).error === 'tipo_autor_ou_iva_em_falta');

// formulario dev
const form = readFileSync(new URL('../site/autores/index.html', import.meta.url), 'utf8');
ok('formulario: 3 tipos + nome fiscal/NIF + confirmacao',
  form.includes('value="particular"') && form.includes('value="eni"')
  && form.includes('value="empresa"') && form.includes('name="nome_fiscal"')
  && form.includes('name="nif"') && form.includes('confirmacao_tipo_autor'));

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
