import worker from '../worker-ho-grupo-v20-dev.js';
let pass=0,fail=0;const ok=(n,c)=>{c?pass++:fail++;console.log((c?'OK ':'FALHA ')+n)};
class DB{constructor(){this.autores=[];this.cand=[];this.rate=new Map();this.tokens=[];this.notif=[];this.hist=[]}
 async batch(s){for(const x of s)await x.run();return[]}
 prepare(sql){const db=this;let a=[];const st={bind(...x){a=x;return st},
  async run(){
   if(sql.startsWith('CREATE')||sql.includes('/*rate_limpeza*/'))return{meta:{changes:0}};
   if(sql.includes('INSERT OR IGNORE INTO autores')){if(db.autores.some(x=>x.email===a[2]))return{meta:{changes:0}};
     db.autores.push({id:a[0],nome:a[1],email:a[2],tipo_autor:a[5],periodo_pagamento:a[9],paypal_email:a[10],estado:a[13]});return{meta:{changes:1}}}
   if(sql.includes('/*autor_aprovacao_automatica*/')){const au=db.autores.find(x=>x.id===a[2]);if(au&&au.estado==='pendente'){au.estado='aprovado';return{meta:{changes:1}}}return{meta:{changes:0}}}
   if(sql.includes('INSERT INTO autor_candidaturas')){db.cand.push({autor_id:a[1],titulo_obra:a[2],estado:a[6]});return{meta:{changes:1}}}
   if(sql.includes('INSERT INTO autores_historico')){db.hist.push(a);return{meta:{changes:1}}}
   if(sql.includes('/*autor_token_insert*/')){db.tokens.push({autor_id:a[1],hash:a[2]});return{meta:{changes:1}}}
   if(sql.includes('INSERT INTO notificacoes')){db.notif.push({dest:a[0],msg:a[2]});return{meta:{changes:1}}}
   return{meta:{changes:0}}},
  async first(){
   if(sql.includes('/*rate_upsert*/')){const k=a[0]+'|'+a[1];const n=(db.rate.get(k)||0)+1;db.rate.set(k,n);return{contagem:n}}
   if(sql.includes('/*autor_existente*/'))return db.autores.find(x=>x.email===a[0])||null;
   if(sql.includes('/*candidatura_dup*/')){const au=db.autores.find(x=>x.email===a[0]);if(!au)return null;
     return db.cand.find(c=>c.autor_id===au.id&&c.titulo_obra.toLowerCase()===a[1].toLowerCase()&&['pendente','aprovada'].includes(c.estado))||null}
   return null},
  async all(){return{results:[]}}};return st}}
const ORIG='https://ho1986-collab.github.io';
const mk=db=>({DB:db,AUTORES_CANDIDATURAS_ATIVAS:'true',ADMIN_TOKEN:'t',PAYPAL_ENV:'live',PAYPAL_CLIENT_ID:'x',PAYPAL_CLIENT_SECRET:'y',PAYPAL_WEBHOOK_ID:'z'});
const post=(env,body,ip='1.1.1.1')=>worker.fetch(new Request('https://x/autores/candidatura',{method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':ip,origin:ORIG},body:JSON.stringify(body)}),env);
const base={nome:'Ana',email:'ana@x.pt',titulo_obra:'Livro X',consentimento:true,tipo_autor:'particular',confirmacao_tipo_autor:true,periodo_pagamento:'mensal',paypal_email:'ana@paypal.pt',confirmacao_paypal:true};
let db=new DB(),env=mk(db);
let r=await worker.fetch(new Request('https://x/health'),env);ok('health v20',(await r.json()).version===20);
r=await post(env,base);let j=await r.json();
ok('registo aprovado automatico',r.status===202&&j.estado==='aprovado'&&db.autores[0].estado==='aprovado'&&db.cand[0].estado==='aprovada');
ok('token so por email, nao na resposta',db.tokens.length===1&&db.notif.length===1&&db.notif[0].msg.includes('div_aut_')&&!JSON.stringify(j).includes('div_aut_'));
ok('hash token != token claro',!db.notif[0].msg.includes(db.tokens[0].hash));
ok('historico sistema',db.hist.length===1);
r=await post(env,base,'1.1.1.2');ok('duplicado sem novo token',r.status===202&&db.tokens.length===1&&db.cand.length===1);
r=await post(env,{...base,titulo_obra:'Livro Y'},'1.1.1.3');ok('2a obra aprovado sem novo token',db.cand.length===2&&db.tokens.length===1);
// pendente antigo aprova
db=new DB();db.autores.push({id:'old',nome:'B',email:'b@x.pt',estado:'pendente'});env=mk(db);
r=await post(env,{...base,email:'b@x.pt'});ok('pendente antigo aprovado+token',db.autores[0].estado==='aprovado'&&db.tokens.length===1);
// suspenso nao reativa
db=new DB();db.autores.push({id:'s',nome:'C',email:'c@x.pt',estado:'suspenso'});env=mk(db);
r=await post(env,{...base,email:'c@x.pt'});j=await r.json();
ok('suspenso nao reativado',j.estado==='em_analise'&&db.autores[0].estado==='suspenso'&&db.tokens.length===0&&db.cand.length===0);
// flag false volta manual
db=new DB();env={...mk(db),AUTORES_APROVACAO_AUTOMATICA:'false'};
r=await post(env,base);j=await r.json();ok('flag false manual',j.estado==='pendente'&&db.autores[0].estado==='pendente'&&db.tokens.length===0);
console.log(`\n${pass} OK, ${fail} falhas`);process.exit(fail?1:0);
