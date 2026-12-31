import worker, { periodoVendas, escaparCsv } from '../worker-ho-grupo-v14-dev.js';
import { DatabaseSync } from 'node:sqlite';
let pass=0, fail=0; const ok=(n,c)=>{c?pass++:fail++;console.log((c?'OK ':'FALHA ')+n);};

const sqlite = new DatabaseSync(':memory:');
class DB {
  async batch(stmts){ for (const s of stmts) await s.run(); return []; }
  prepare(sql){ let a=[]; const st={ bind(...x){a=x;return st;},
    async run(){ const r=sqlite.prepare(sql).run(...a); return {meta:{changes:Number(r.changes)}}; },
    async first(){ return sqlite.prepare(sql).get(...a) ?? null; },
    async all(){ return {results: sqlite.prepare(sql).all(...a)}; } };
    return st; }
}
const env={DB:new DB(),ADMIN_TOKEN:'admin-teste',PAYPAL_ENV:'live',
  PAYPAL_CLIENT_ID:'x',PAYPAL_CLIENT_SECRET:'y',PAYPAL_WEBHOOK_ID:'z',
  AUTORES_CANDIDATURAS_ATIVAS:'true',TAXA_IVA_PADRAO:'0.06'};
const get=(u,token='admin-teste',e=env)=>worker.fetch(new Request('https://x'+u,
  {headers:token?{authorization:'Bearer '+token}:{}}),e);

let r=await get('/health',null); ok('health v14',(await r.json()).version===14);
r=await get('/admin/vendas',null); ok('sem token 401',r.status===401);
r=await get('/admin/vendas','errado'); ok('token errado 401',r.status===401);
r=await get('/admin/vendas','admin-teste',{...env,ADMIN_TOKEN:undefined});
ok('sem ADMIN_TOKEN 503',r.status===503);
r=await get('/admin/dashboard',null);
const html=await r.text();
ok('dashboard filtros/exportar/sair',r.status===200&&html.includes('id="periodo"')
  &&html.includes('id="autor"')&&html.includes('Exportar CSV')&&html.includes('id="sair"'));
ok('dashboard sem token no HTML/CSP nonce',!html.includes('admin-teste')
  &&(r.headers.get('content-security-policy')||'').includes("script-src 'nonce-"));
ok('periodo invalido helper',periodoVendas('999')===null&&periodoVendas('todos').rotulo==='todos');
ok('csv anti-formula',escaparCsv('=cmd')==='"\'=cmd"'&&escaparCsv('a"b')==='"a""b"');

// cria schema via endpoint admin e semeia dados reais SQLite
r=await get('/admin/resumo'); ok('schema criado',r.status===200);
const agora=new Date().toISOString();
const ontem=new Date(Date.now()-86400000).toISOString();
const antigo=new Date(Date.now()-100*86400000).toISOString();
sqlite.exec(`INSERT INTO autores(id,nome,email,estado,consentimento_at,created_at,updated_at)
  VALUES('a1','Ana Autor','ana@x.pt','aprovado','${agora}','${agora}','${agora}');
INSERT INTO livros_autores(id,autor_id,titulo,estado,created_at,updated_at)
  VALUES('l1','a1','Livro da Ana','ativo','${agora}','${agora}');`);
const venda=(tx,produto,valor,moeda,data,email)=>sqlite.prepare(
 `INSERT INTO vendas(transaction_id,buyer_name,buyer_email,product,amount,currency,received_at,delivery_status)
  VALUES(?,?,?,?,?,?,?,?)`).run(tx,'Comprador Secreto',email,produto,valor,moeda,data,'pendente');
venda('TX1','Livro da Ana','6.35','EUR',agora,'comprador1@x.pt');
venda('TX2','A Minha Quinta','6.35','EUR',ontem,'comprador2@x.pt');
venda('TX3',null,'0.48','USD',agora,null);
venda('TX4','=cmd','10.00','EUR',antigo,'comprador4@x.pt');
sqlite.prepare(`INSERT INTO entregas(transaction_id,buyer_email,titulo,status,created_at,updated_at,sent_at)
 VALUES('TX1','comprador1@x.pt','Livro da Ana','enviado',?,?,?)`).run(agora,agora,agora);
sqlite.prepare(`INSERT INTO entregas(transaction_id,titulo,status,created_at,updated_at)
 VALUES('TX2','A Minha Quinta (PT)','pendente',?,?)`).run(ontem,ontem);
sqlite.prepare(`INSERT INTO comissoes(id,transaction_id,autor_id,livro_id,titulo,moeda,preco_total,
 taxa_iva,valor_iva,preco_sem_iva,valor_autor,valor_divindade,estado,created_at,updated_at)
 VALUES('c1','TX1','a1','l1','Livro da Ana','EUR',6.35,0.06,0.36,5.99,4.79,1.20,'pendente',?,?)`).run(agora,agora);

r=await get('/admin/vendas?periodo=30'); const d=await r.json();
const eur=d.resumo.find(x=>x.moeda==='EUR'), usd=d.resumo.find(x=>x.moeda==='USD');
ok('resumo EUR vendas/receita/comissoes',eur.vendas===2&&eur.receita===12.7
  &&eur.total_autor===4.79&&eur.total_divindade===1.2&&eur.entregues===1);
ok('mock USD por atribuir',usd.vendas===1&&usd.por_atribuir===1);
ok('por autor Ana + sem autor (por moeda)',d.por_autor.some(x=>x.autor==='Ana Autor'&&x.vendas===1)
  &&d.por_autor.filter(x=>x.autor==='DIVINDADE / sem autor')
    .reduce((s,x)=>s+x.vendas,0)===2);
ok('por produto',d.por_produto.some(x=>x.produto==='Livro da Ana'&&x.autor==='Ana Autor')
  &&d.por_produto.some(x=>x.produto==='A Minha Quinta (PT)'));
ok('por dia 2 dias EUR/USD',d.por_dia.length>=2);
ok('atribuicao comissao/divindade/por_atribuir',
  d.recentes.find(x=>x.transaction_id==='TX1').atribuicao==='comissao'
  &&d.recentes.find(x=>x.transaction_id==='TX2').atribuicao==='divindade_sem_autor'
  &&d.recentes.find(x=>x.transaction_id==='TX3').atribuicao==='por_atribuir');
const txt=JSON.stringify(d);
ok('sem PII/links na resposta',!txt.includes('comprador1@x.pt')&&!txt.includes('Comprador Secreto')
  &&!txt.includes('buyer_email')&&!txt.includes('delivery_link')&&!txt.includes('dropbox_path'));
ok('opcoes filtros',d.opcoes.autores.some(a=>a.nome==='Ana Autor')
  &&d.opcoes.produtos.includes('Livro da Ana'));

r=await get('/admin/vendas?periodo=30&autor_id=a1'); const da=await r.json();
ok('filtro autor',da.recentes.length===1&&da.recentes[0].transaction_id==='TX1');
r=await get('/admin/vendas?periodo=todos&autor_id=por_atribuir'); const dp=await r.json();
ok('filtro por_atribuir inclui mock+antiga',dp.recentes.length===2);
r=await get('/admin/vendas?periodo=30&produto='+encodeURIComponent('A Minha Quinta (PT)'));
ok('filtro produto',(await r.json()).recentes.length===1);
r=await get('/admin/vendas?periodo=30&q=TX1'); ok('pesquisa transacao',(await r.json()).recentes.length===1);
r=await get('/admin/vendas?periodo=999'); ok('periodo invalido 400',r.status===400);
r=await get('/admin/vendas?formato=xml'); ok('formato invalido 400',r.status===400);

r=await get('/admin/vendas?periodo=todos&formato=csv'); const csv=await r.text();
ok('csv attachment+sem PII+anti-formula',r.status===200
  &&(r.headers.get('content-disposition')||'').includes('vendas-divindade.csv')
  &&csv.includes('Ana Autor')&&csv.includes("'=cmd")&&!csv.includes('comprador1@x.pt'));
console.log(`\n${pass} OK, ${fail} falhas`);process.exit(fail?1:0);
