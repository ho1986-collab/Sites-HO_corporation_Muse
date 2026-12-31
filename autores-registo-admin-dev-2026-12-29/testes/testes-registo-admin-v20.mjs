import worker from '../worker-ho-grupo-v20-dev.js';
import prod from '../producao/worker-divindade-vendas-v12-registo-admin.js';
import fs from 'node:fs';
let pass=0,fail=0;const ok=(n,c)=>{c?pass++:fail++;console.log((c?'OK ':'FALHA ')+n)};
class DB{constructor(){this.autores=[];this.cand=[];this.rate=new Map();this.tokens=[];this.notif=[];this.hist=[]}
 async batch(s){for(const x of s)await x.run();return[]}
 prepare(sql){const db=this;let a=[];const st={bind(...x){a=x;return st},
  async run(){
   if(sql.startsWith('CREATE')||sql.includes('/*rate_limpeza*/'))return{meta:{changes:0}};
   if(sql.includes('INSERT OR IGNORE INTO autores')){if(db.autores.some(x=>x.email===a[2]))return{meta:{changes:0}};
     // dev v20 tem mais colunas que prod v12; estado por posicao conhecida de cada um
     const estado=a.includes('aprovado')?'aprovado':'pendente';
     db.autores.push({id:a[0],nome:a[1],email:a[2],estado,created_at:'2026-12-29T00:00:00Z'});return{meta:{changes:1}}}
   if(sql.includes('INSERT INTO autor_candidaturas')){db.cand.push({autor_id:a[1],titulo_obra:a[2],estado:a[6]});return{meta:{changes:1}}}
   if(sql.includes('INSERT INTO autores_historico')){db.hist.push(a);return{meta:{changes:1}}}
   if(sql.includes('/*autor_token_insert*/')){db.tokens.push({autor_id:a[1]});return{meta:{changes:1}}}
   if(sql.includes('INSERT INTO notificacoes')){db.notif.push({dest:a[0],assunto:a[1],msg:a[2]});return{meta:{changes:1}}}
   if(sql.includes('UPDATE autores SET estado')){const au=db.autores.find(x=>x.id===a[a.length-1]);if(au){au.estado=a[0];return{meta:{changes:1}}}return{meta:{changes:0}}}
   return{meta:{changes:0}}},
  async first(){
   if(sql.includes('/*rate_upsert*/')){const k=a[0]+'|'+a[1];const n=(db.rate.get(k)||0)+1;db.rate.set(k,n);return{contagem:n}}
   if(sql.includes('/*autor_existente*/'))return db.autores.find(x=>x.email===a[0])||null;
   if(sql.includes('SELECT id FROM autores WHERE email'))return db.autores.find(x=>x.email===a[0])||null;
   if(sql.includes('/*candidatura_dup*/')){const au=db.autores.find(x=>x.email===a[0]);if(!au)return null;
     return db.cand.find(c=>c.autor_id===au.id&&c.titulo_obra.toLowerCase()===a[1].toLowerCase())||null}
   return null},
  async all(){
   if(sql.includes('/*admin_autores_contagens*/')){const m={};for(const x of db.autores)m[x.estado]=(m[x.estado]||0)+1;
     return{results:Object.entries(m).map(([estado,n])=>({estado,n}))}}
   if(sql.includes('/*admin_autores_todos*/')){
     let rows=db.autores.map(x=>({...x,titulo_obra:db.cand.find(c=>c.autor_id===x.id)?.titulo_obra||null}));
     // binds: [estado?] [q,q,q?] [limite dev]
     const strs=a.filter(v=>typeof v==='string');
     const estado=strs.find(v=>['pendente','aprovado','rejeitado','suspenso'].includes(v));
     if(estado)rows=rows.filter(x=>x.estado===estado);
     const q=strs.find(v=>v.startsWith('%'));
     if(q){const t=q.replaceAll('%','').toLowerCase();rows=rows.filter(x=>[x.nome,x.email,x.titulo_obra].join(' ').toLowerCase().includes(t))}
     return{results:rows}}
   return{results:[]}}};return st}}
const ORIG='https://ho1986-collab.github.io';
const mk=db=>({DB:db,AUTORES_CANDIDATURAS_ATIVAS:'true',ADMIN_TOKEN:'t',PAYPAL_ENV:'live',PAYPAL_CLIENT_ID:'x',PAYPAL_CLIENT_SECRET:'y',PAYPAL_WEBHOOK_ID:'z'});
const base={nome:'Ana',email:'ana@x.pt',titulo_obra:'Livro X',consentimento:true,tipo_autor:'particular',confirmacao_tipo_autor:true,periodo_pagamento:'mensal',paypal_email:'ana@paypal.pt',confirmacao_paypal:true};
const post=(w,env,path,body,ip='1.1.1.1')=>w.fetch(new Request('https://x'+path,{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':ip,origin:ORIG},body:JSON.stringify(body)}),env);
const adm=(w,env,path,method='GET')=>w.fetch(new Request('https://x'+path,{method,headers:{authorization:'Bearer t','content-type':'application/json'},body:method==='POST'?'{}':undefined}),env);

// DEV v20
let db=new DB(),env=mk(db);
let r=await worker.fetch(new Request('https://x/health'),env);ok('health v20',(await r.json()).version===20);
r=await post(worker,env,'/autores/registo',base);let j=await r.json();
ok('dev registo alias novo aprovado',r.status===202&&j.estado==='aprovado');
ok('dev confirmacao clara',j.confirmacao?.titulo==='Registo de Autor confirmado'&&/aprovada automaticamente/.test(j.confirmacao.mensagem)&&j.confirmacao.proximos_passos.length>=3&&j.confirmacao.painel_url.endsWith('/autores/painel'));
ok('dev email confirmacao Registo de Autor',db.notif[0]?.assunto.includes('Registo de Autor confirmado'));
r=await post(worker,env,'/autores/candidatura',base,'1.1.1.2');j=await r.json();
ok('dev alias antigo compativel + confirmacao duplicado',r.status===202&&j.confirmacao?.titulo==='Registo de Autor confirmado'&&db.tokens.length===1);
// admin todos
db.autores.push({id:'2',nome:'Bruno',email:'bruno@x.pt',estado:'pendente',created_at:'2026-12-29'},{id:'3',nome:'Carla',email:'carla@x.pt',estado:'suspenso',created_at:'2026-12-29'});
r=await adm(worker,env,'/admin/autores?estado=todos');j=await r.json();
ok('dev admin todos + contagens',j.autores.length===3&&j.contagens.todos===3&&j.contagens.aprovado===1&&j.contagens.pendente===1&&j.contagens.suspenso===1);
r=await adm(worker,env,'/admin/autores');j=await r.json();ok('dev admin default todos',j.autores.length===3);
r=await adm(worker,env,'/admin/autores?estado=pendente');j=await r.json();ok('dev admin filtro pendente',j.autores.length===1&&j.autores[0].nome==='Bruno');
r=await adm(worker,env,'/admin/autores?q=carla');j=await r.json();ok('dev admin pesquisa',j.autores.length===1&&j.autores[0].nome==='Carla');
r=await adm(worker,env,'/admin/autores?estado=x');ok('dev admin estado invalido 400',r.status===400);
r=await worker.fetch(new Request('https://x/admin/autores'),env);ok('dev admin sem token recusado',r.status===401||r.status===403);
r=await adm(worker,env,'/admin/dashboard');const dash=await r.text();
ok('dev dashboard autores registados + acoes',dash.includes('Autores registados')&&dash.includes('aut-estado')&&dash.includes('data-autor')&&dash.includes('/admin/autores?estado=todos')&&!dash.includes('Autores pendentes'));

// PROD v12 patch
db=new DB();env=mk(db);
r=await post(prod,env,'/autores/registo',{nome:'Ana',email:'ana@x.pt',titulo_obra:'Livro X',consentimento:true});j=await r.json();
ok('prod registo alias + confirmacao',r.status===202&&j.estado==='registado'&&j.confirmacao?.titulo==='Registo de Autor confirmado'&&j.confirmacao.proximos_passos.length>=3);
ok('prod nao promete aprovacao automatica',!/aprovada automaticamente/.test(JSON.stringify(j)));
db.autores.push({id:'2',nome:'Bruno',email:'bruno@x.pt',estado:'aprovado',created_at:'2026-12-29'});
r=await adm(prod,env,'/admin/autores?estado=todos');j=await r.json();
ok('prod admin todos + contagens',j.autores.length===2&&j.contagens.todos===2);
r=await adm(prod,env,'/admin/autores?q=bruno');j=await r.json();ok('prod admin pesquisa',j.autores.length===1);
r=await adm(prod,env,'/admin/dashboard');const dashP=await r.text();
ok('prod dashboard autores registados + acoes',dashP.includes('Autores registados')&&dashP.includes('data-autor')&&!dashP.includes('Autores pendentes'));

// linguagem sites
for(const [nome,path] of [['dev site','../site/autores/index.html'],['prod site','../producao/autores/index.html']]){
  const html=fs.readFileSync(new URL(path,import.meta.url),'utf8');
  ok(nome+' Registo de Autor sem avaliacao manual',html.includes('Registo de Autor')&&!/avaliad[ao] manualmente|avaliação manual|sobre esta candidatura/.test(html));
  ok(nome+' caixa confirmacao + endpoint registo',html.includes('id="confirmacao"')&&html.includes('/autores/registo'));
}
console.log(`\n${pass} OK, ${fail} falhas`);process.exit(fail?1:0);
