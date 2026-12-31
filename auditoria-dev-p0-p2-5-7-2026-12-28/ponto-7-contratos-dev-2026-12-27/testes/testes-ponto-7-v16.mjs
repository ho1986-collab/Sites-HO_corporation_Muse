import worker, { sha256Hex } from '../worker-ho-grupo-v16-dev.js';
import { DatabaseSync } from 'node:sqlite';
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'OK ' : 'FALHA ') + n); };
const sqlite = new DatabaseSync(':memory:');
class DB {
  async batch(stmts) { for (const s of stmts) await s.run(); return []; }
  prepare(sql) { let a = [];
    const st = { bind(...x) { a = x; return st; },
      async run() { const r = sqlite.prepare(sql).run(...a);
        return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
      async first() { return sqlite.prepare(sql).get(...a) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...a) }; } };
    return st; }
}
const env = { DB: new DB(), ADMIN_TOKEN: 'admin-teste', PAYPAL_ENV: 'sandbox',
  AUTORES_CANDIDATURAS_ATIVAS: 'true', TAXA_IVA_PADRAO: '0.06' };
const ctx = { waitUntil(p) { this.p = p; } };
const req = (u, { method = 'GET', token, body } = {}) =>
  worker.fetch(new Request('https://x' + u, { method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined }), env, ctx);
const agora = new Date().toISOString();
const TEXTO_OK = ('Contrato autores DIVINDADE: 80% autor, 20% DIVINDADE sobre preco sem IVA. '
  + 'Prazo mensal de pagamento, reembolso ajusta comissoes, protecao de dados RGPD. ').repeat(3);

let r = await req('/health');
ok('health v16', (await r.json()).version === 16);
await req('/admin/contratos', { token: 'admin-teste' }); // ensureSchema

// autores aprovados (2) + token de um
for (const [id, nome, email] of [['a1', 'Ana', 'ana@x.pt'], ['a2', 'Bruno', 'bruno@x.pt']]) {
  sqlite.prepare(`INSERT INTO autores (id,nome,email,estado,consentimento_at,created_at,updated_at)
    VALUES (?,?,?,'aprovado',?,?,?)`).run(id, nome, email, agora, agora, agora);
}
sqlite.prepare(`INSERT INTO autor_tokens (id,autor_id,token_hash,created_at,expira_at) VALUES ('t1','a1',?,?,?)`)
  .run(await sha256Hex('token-ana'), agora, new Date(Date.now() + 86400000).toISOString());

// rascunho com placeholders: avisos criticos e ativacao bloqueada
r = await req('/admin/contratos', { method: 'POST', token: 'admin-teste',
  body: { versao: 'v0.9', texto: ('Entidade [Nome] NIF [NIF] 80% 20% sem IVA. ').repeat(8) } });
let j = await r.json();
ok('rascunho placeholders critico', r.status === 201 && j.avisos.criticos.includes('placeholders_por_preencher'));
r = await req('/admin/contratos/v0.9/ativar', { method: 'POST', token: 'admin-teste',
  body: { revisao_juridica_confirmada: true, revisao_referencia: 'rev-1' } });
ok('ativar com placeholders 422', r.status === 422 && (await r.json()).error === 'contrato_com_pendencias_criticas');
r = await req('/admin/contratos/v0.9/retirar', { method: 'POST', token: 'admin-teste', body: {} });
ok('retirar rascunho invalido 409', r.status === 409);

// rascunho limpo -> ativar sem referencia 422 -> com referencia ok + notifica aprovados
r = await req('/admin/contratos', { method: 'POST', token: 'admin-teste',
  body: { versao: 'v1.0', texto: TEXTO_OK, url_texto: 'https://exemplo.pt/contrato-autores' } });
j = await r.json();
ok('rascunho limpo sem criticos', r.status === 201 && j.avisos.criticos.length === 0);
r = await req('/admin/contratos', { method: 'POST', token: 'admin-teste',
  body: { versao: 'v1.1', texto: TEXTO_OK, url_texto: 'http://inseguro.pt/x' } });
ok('url_texto http recusado 400', r.status === 400);
r = await req('/admin/contratos/v1.0/ativar', { method: 'POST', token: 'admin-teste',
  body: { revisao_juridica_confirmada: true } });
ok('ativar sem referencia revisao 422', r.status === 422);
r = await req('/admin/contratos/v1.0/ativar', { method: 'POST', token: 'admin-teste',
  body: { revisao_juridica_confirmada: true, revisao_referencia: 'revisao juridica 2026-12-27' } });
j = await r.json();
ok('ativar ok notifica 2 aprovados', r.status === 200 && j.estado === 'ativo' && j.autores_notificados === 2);
ok('outbox nova versao', sqlite.prepare(
  `SELECT COUNT(*) n FROM notificacoes WHERE tipo='contrato_nova_versao'`).get().n === 2);
r = await req('/admin/contratos/v1.0/ativar', { method: 'POST', token: 'admin-teste',
  body: { revisao_juridica_confirmada: true, revisao_referencia: 'x' } });
ok('reativar ativo invalido 409', r.status === 409);
r = await req('/admin/contratos', { method: 'POST', token: 'admin-teste',
  body: { versao: 'v1.0', texto: TEXTO_OK } });
ok('reescrever versao ativa 409', r.status === 409);

// pendentes antes/depois do aceite
r = await req('/admin/contratos/v1.0/pendentes', { token: 'admin-teste' });
ok('pendentes 2 antes aceite', (await r.json()).pendentes.length === 2);
r = await req('/autores/contrato', { token: 'token-ana' });
j = await r.json();
ok('autor ve pendente_aceite', j.pendente_aceite === true && j.contrato_ativo.url_texto.includes('contrato-autores'));

// submeter sem aceite registado -> 422; versao errada -> 409
sqlite.prepare(`INSERT INTO autor_livros_submissoes
  (id,autor_id,titulo,sku,lingua,preco,moeda,capa_dropbox_path,pdf_dropbox_path,estado,created_at,updated_at)
  VALUES ('s1','a1','Livro Ana','SKU-A','pt',6.35,'EUR','/c/capa.jpg','/l/livro.pdf','rascunho',?,?)`).run(agora, agora);
r = await req('/autores/livros/s1/submeter', { method: 'POST', token: 'token-ana',
  body: { contrato_aceite: true, contrato_versao: 'v1.0' } });
ok('submeter sem aceite registado 422', r.status === 422);
r = await req('/autores/livros/s1/submeter', { method: 'POST', token: 'token-ana',
  body: { contrato_aceite: true, contrato_versao: 'v9.9' } });
j = await r.json();
ok('submeter versao desatualizada 409', r.status === 409 && j.versao_ativa === 'v1.0');

// aceite + idempotente com data original + comprovativo
r = await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-ana',
  body: { versao: 'v1.0', aceite: true } });
const aceite1 = await r.json();
ok('aceite registado', r.status === 200 && aceite1.ja_aceite === false);
r = await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-ana',
  body: { versao: 'v1.0', aceite: true } });
const aceite2 = await r.json();
ok('aceite duplicado devolve original', aceite2.ja_aceite === true && aceite2.aceite_em === aceite1.aceite_em
  && sqlite.prepare(`SELECT COUNT(*) n FROM autor_contrato_aceites`).get().n === 1);
ok('confirmacao aceite na outbox', sqlite.prepare(
  `SELECT COUNT(*) n FROM notificacoes WHERE tipo='contrato_aceite' AND destinatario='ana@x.pt'`).get().n === 1);
r = await req('/autores/contrato/comprovativo?versao=v1.0', { token: 'token-ana' });
j = await r.json();
ok('comprovativo autor', r.status === 200 && j.comprovativo.texto_hash === aceite1.texto_hash
  && j.comprovativo.comissao.percentagem_autor === 80);
r = await req('/autores/contrato/comprovativo?versao=v2.0', { token: 'token-ana' });
ok('comprovativo inexistente 404', r.status === 404);
r = await req('/admin/contratos/v1.0/pendentes', { token: 'admin-teste' });
j = await r.json();
ok('pendentes so Bruno', j.pendentes.length === 1 && j.pendentes[0].id === 'a2');
r = await req('/admin/contratos/v1.0/aceites', { token: 'admin-teste' });
ok('lista aceites admin', (await r.json()).aceites[0].nome === 'Ana');
r = await req('/admin/autores/fila', { token: 'admin-teste' });
j = await r.json();
ok('fila contratos pendentes', j.contratos.versao_ativa === 'v1.0' && j.contratos.pendentes_aceite === 1);

// submeter agora ok, com data do aceite original
r = await req('/autores/livros/s1/submeter', { method: 'POST', token: 'token-ana',
  body: { contrato_aceite: true, contrato_versao: 'v1.0' } });
ok('submeter apos aceite ok', r.status === 200
  && sqlite.prepare(`SELECT contrato_aceite_at FROM autor_livros_submissoes WHERE id='s1'`).get().contrato_aceite_at === aceite1.aceite_em);

// nova versao substitui: checklist/publicar exigem aceite novo
await req('/admin/contratos', { method: 'POST', token: 'admin-teste', body: { versao: 'v2.0', texto: TEXTO_OK + ' Atualizacao.' } });
r = await req('/admin/contratos/v2.0/ativar', { method: 'POST', token: 'admin-teste',
  body: { revisao_juridica_confirmada: true, revisao_referencia: 'revisao 2' } });
j = await r.json();
ok('v2 substitui v1', r.status === 200 && j.substitui === 'v1.0'
  && sqlite.prepare(`SELECT estado FROM contratos_autores WHERE versao='v1.0'`).get().estado === 'retirado');
sqlite.prepare(`UPDATE autor_livros_submissoes SET estado='aprovado' WHERE id='s1'`).run();
r = await req('/admin/submissoes/s1/checklist', { token: 'admin-teste' });
j = await r.json();
ok('checklist exige versao atual', !j.pronto_publicar && j.em_falta.includes('contrato_versao_atual')
  && j.em_falta.includes('contrato_aceite'));
r = await req('/admin/submissoes/s1/publicar', { method: 'POST', token: 'admin-teste', body: {} });
ok('publicar sem aceite v2 422', r.status === 422);
await req('/autores/contrato/aceitar', { method: 'POST', token: 'token-ana', body: { versao: 'v2.0', aceite: true } });
sqlite.prepare(`UPDATE autor_livros_submissoes SET contrato_versao='v2.0' WHERE id='s1'`).run();
r = await req('/admin/submissoes/s1/publicar', { method: 'POST', token: 'admin-teste', body: {} });
ok('publicar com aceite v2 ok', r.status === 200);

// historico + retirar ativo notifica; sem contrato ativo submeter 409
r = await req('/admin/contratos/v2.0/historico', { token: 'admin-teste' });
j = await r.json();
ok('historico contrato', j.historico.some(h => h.evento === 'ativado') && j.historico.some(h => h.evento === 'aceite'));
r = await req('/admin/contratos/v2.0/retirar', { method: 'POST', token: 'admin-teste', body: { motivo: 'pausa' } });
ok('retirar ativo notifica', r.status === 200 && (await r.json()).autores_notificados === 2);
sqlite.prepare(`INSERT INTO autor_livros_submissoes
  (id,autor_id,titulo,preco,capa_dropbox_path,pdf_dropbox_path,estado,created_at,updated_at)
  VALUES ('s2','a1','Outro',6.35,'/c/c.jpg','/l/o.pdf','rascunho',?,?)`).run(agora, agora);
r = await req('/autores/livros/s2/submeter', { method: 'POST', token: 'token-ana',
  body: { contrato_aceite: true, contrato_versao: 'v2.0' } });
ok('submeter sem contrato ativo 409', r.status === 409 && (await r.json()).error === 'sem_contrato_ativo');

// backup inclui historico contratos
r = await req('/admin/backup', { token: 'admin-teste' });
j = await r.json();
ok('backup contratos_historico', j.contagens.contratos_historico >= 5 && j.contagens.contratos_autores === 3);

console.log(`\n${pass} OK, ${fail} falhas`);
process.exit(fail ? 1 : 0);
