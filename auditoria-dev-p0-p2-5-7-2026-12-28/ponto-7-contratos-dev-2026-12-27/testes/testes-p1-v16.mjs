import worker, { sha256Hex, resumoComissoes } from '../worker-ho-grupo-v16-dev.js';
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
  AUTORES_CANDIDATURAS_ATIVAS: 'true', TAXA_IVA_PADRAO: '0.06' };
const ctx = { waitUntil(p) { this.p = p; } };
const req = (u, { method = 'GET', token, body } = {}, e = env) =>
  worker.fetch(new Request('https://x' + u, { method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined }), e, ctx);
globalThis.fetch = async (url) => {
  if (String(url).includes('create_shared_link'))
    return Response.json({ url: 'https://dropbox.example/partilha' });
  return new Response('{}', { status: 404 });
};

let r = await req('/health');
ok('health v16', (await r.json()).version === 16);
r = await req('/admin/contratos', { token: 'admin-teste' });
ok('contratos vazio inicial', r.status === 200 && (await r.json()).contratos.length === 0);

// Seed autor aprovado + token + comissoes 80/20 sem IVA
const agora = new Date().toISOString();
sqlite.prepare(`INSERT INTO autores (id,nome,email,pais,estado,consentimento_at,created_at,updated_at)
  VALUES ('autor1','Autora Teste','autora@x.pt','PT','aprovado',?,?,?)`).run(agora, agora, agora);
sqlite.prepare(`INSERT INTO autor_tokens (id,autor_id,token_hash,created_at,expira_at) VALUES ('t1','autor1',?,?,?)`)
  .run(await sha256Hex('token-autor'), agora, new Date(Date.now() + 86400000).toISOString());
// 6,35 com IVA 6% -> sem IVA 5,99; autor 4,79; divindade 1,20 (arredondamentos)
sqlite.prepare(`INSERT INTO comissoes (id,transaction_id,autor_id,titulo,moeda,preco_total,taxa_iva,valor_iva,preco_sem_iva,valor_autor,valor_divindade,estado,created_at,updated_at)
  VALUES ('c1','TX1','autor1','Livro A','EUR',6.35,0.06,0.36,5.99,4.79,1.20,'pendente',?,?)`).run(agora, agora);
sqlite.prepare(`INSERT INTO comissoes (id,transaction_id,autor_id,titulo,moeda,preco_total,taxa_iva,valor_iva,preco_sem_iva,valor_autor,valor_divindade,estado,created_at,updated_at)
  VALUES ('c2','TX2','autor1','Livro B','EUR',4.49,0.06,0.25,4.24,3.39,0.85,'pendente',?,?)`).run(agora, agora);
ok('resumoComissoes soma', resumoComissoes([{ estado: 'pendente', valor_autor: 4.79, valor_divindade: 1.2, preco_sem_iva: 5.99 }])[0].total_autor === 4.79);

// Contrato: rascunho -> ativar sem revisao 422 -> ativar com revisao -> autor aceita
const texto = ('Contrato autores DIVINDADE: 80% autor, 20% DIVINDADE, preco sem IVA, prazo mensal, reembolso e RGPD protecao de dados. ').repeat(4);
r = await req('/admin/contratos', { method: 'POST', token: 'admin-teste', body: { versao: 'v1.0', texto } });
const contrato = await r.json();
ok('contrato rascunho so hash', r.status === 201 && contrato.estado === 'rascunho' && contrato.texto_hash.length === 64);
const rowC = sqlite.prepare(`SELECT * FROM contratos_autores WHERE versao='v1.0'`).get();
ok('texto integral nao guardado na BD', !JSON.stringify(rowC).includes('Contrato de autores DIVINDADE. Contrato'));
r = await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-autor', body: { versao: 'v1.0', aceite: true } });
ok('aceitar rascunho recusado 409', r.status === 409);
r = await req('/admin/contratos/v1.0/ativar', { method: 'POST', token: 'admin-teste', body: {} });
ok('ativar sem revisao juridica 422', r.status === 422);
r = await req('/admin/contratos/v1.0/ativar', { method: 'POST', token: 'admin-teste', body: { revisao_juridica_confirmada: true, revisao_referencia: 'revisao-teste-2026' } });
ok('ativar com revisao ok', r.status === 200 && (await r.json()).estado === 'ativo');
r = await req('/autores/contrato', { token: 'token-autor' });
ok('autor ve contrato ativo', (await r.json()).contrato_ativo.versao === 'v1.0');
r = await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-autor', body: { versao: 'v1.0', aceite: true } });
ok('aceite registado', r.status === 200);
r = await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-autor', body: { versao: 'v1.0', aceite: true } });
ok('aceite duplicado idempotente', r.status === 200 && sqlite.prepare(`SELECT COUNT(*) n FROM autor_contrato_aceites`).get().n === 1);

// Detalhe + extrato admin/autor
r = await req('/admin/autores/autor1/detalhe', { token: 'admin-teste' });
const det = await r.json();
ok('detalhe autor com resumo+aceite', det.autor.nome === 'Autora Teste' && det.comissoes_resumo[0].total_autor === 8.18 && det.contrato_aceites.length === 1);
r = await req('/admin/autores/autor1/extrato?formato=csv', { token: 'admin-teste' });
const csv = await r.text();
ok('extrato csv', csv.includes('TX1') && csv.includes('valor_autor'));
r = await req('/autores/extrato', { token: 'token-autor' });
const ext = await r.json();
ok('extrato autor so seu', ext.comissoes.length === 2 && ext.resumo[0].total_divindade === 2.05);
r = await req('/admin/autores/inexistente/detalhe', { token: 'admin-teste' });
ok('detalhe inexistente 404', r.status === 404);

// Pagamento comissoes: registar -> pago sem referencia 400 -> pago com referencia
r = await req('/admin/comissoes/pagamentos', { method: 'POST', token: 'admin-teste', body: { autor_id: 'autor1', metodo: 'transferencia' } });
const pag = await r.json();
ok('pagamento registado total 8.18', r.status === 201 && pag.total_autor === 8.18 && pag.n_comissoes === 2);
r = await req('/admin/comissoes/pagamentos', { method: 'POST', token: 'admin-teste', body: { autor_id: 'autor1' } });
ok('segundo lote sem pendentes livres 409', r.status === 409);
r = await req(`/admin/comissoes/pagamentos/${pag.id}/pago`, { method: 'POST', token: 'admin-teste', body: {} });
ok('pago sem referencia externa 400', r.status === 400);
r = await req(`/admin/comissoes/pagamentos/${pag.referencia}/pago`, { method: 'POST', token: 'admin-teste', body: { referencia_externa: 'TRF-123' } });
const pago = await r.json();
ok('pago com referencia', r.status === 200 && pago.comissoes_pagas === 2);
ok('comissoes marcadas pagas', sqlite.prepare(`SELECT COUNT(*) n FROM comissoes WHERE estado='paga' AND paga_at IS NOT NULL`).get().n === 2);
r = await req(`/admin/comissoes/pagamentos/${pag.id}/anular`, { method: 'POST', token: 'admin-teste', body: {} });
ok('anular pago recusado 409', r.status === 409);

// Partilhas Dropbox: sincronizar catalogo, criar sem token 503, com token mock
r = await req('/admin/dropbox-partilhas', { token: 'admin-teste' });
const part = await r.json();
ok('partilhas sincronizadas catalogo', part.total >= 30 && part.por_estado.em_falta === part.total);
ok('listagem sem links/caminhos', !JSON.stringify(part).includes('/A Hugo Oliveira'));
r = await req('/admin/dropbox-partilhas/criar', { method: 'POST', token: 'admin-teste', body: { limite: 2 } });
ok('criar sem token 503 nada criado', r.status === 503);
env.DROPBOX_ACCESS_TOKEN = 'dropbox-teste';
r = await req('/admin/dropbox-partilhas/criar', { method: 'POST', token: 'admin-teste', body: { limite: 2 } });
const criadas = await r.json();
ok('criar partilhas mock 2', criadas.criados === 2 && criadas.erros === 0);
r = await req('/admin/dropbox-partilhas', { token: 'admin-teste' });
ok('estado criado refletido', (await r.json()).por_estado.criado === 2);

// Backup P1 + restauro simulado sem escrever
r = await req('/admin/backup', { token: 'admin-teste' });
const backup = await r.json();
ok('backup inclui tabelas P1', backup.contagens.contratos_autores === 1 && backup.contagens.comissoes_pagamentos === 1);
const antes = sqlite.prepare(`SELECT COUNT(*) n FROM autores`).get().n;
r = await req('/admin/backup/restauro-simulado', { method: 'POST', token: 'admin-teste', body: backup });
const plano = await r.json();
ok('restauro simulado plano', r.status === 200 && plano.restauro === 'simulado_sem_escrever' && plano.plano.length === 19);
ok('restauro simulado nao escreveu', sqlite.prepare(`SELECT COUNT(*) n FROM autores`).get().n === antes);
const adulterado = JSON.parse(JSON.stringify(backup)); adulterado.tabelas.autores[0].nome = 'X';
r = await req('/admin/backup/restauro-simulado', { method: 'POST', token: 'admin-teste', body: adulterado });
ok('restauro adulterado 400', r.status === 400);

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
