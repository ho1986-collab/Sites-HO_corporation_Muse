import worker, { cabecalhosCors, janelaRate } from '../worker-ho-grupo-v15-dev.js';
let pass=0, fail=0; const ok=(n,c)=>{c?pass++:fail++;console.log((c?'OK ':'FALHA ')+n);};
class DB{constructor(){this.autores=[];this.cand=[];this.rate=new Map();}
 async batch(s){for(const x of s)await x.run();return[];}
 prepare(sql){const db=this;let a=[];const st={bind(...x){a=x;return st;},
  async run(){
   if(sql.startsWith('CREATE'))return{meta:{changes:0}};
   if(sql.includes('/*rate_limpeza*/'))return{meta:{changes:0}};
   if(sql.includes('INSERT OR IGNORE INTO autores')){if(db.autores.some(x=>x.email===a[2]))return{meta:{changes:0}};
     db.autores.push({id:a[0],nome:a[1],email:a[2],estado:'pendente'});return{meta:{changes:1}};}
   if(sql.includes('INSERT INTO autor_candidaturas')){db.cand.push({autor_id:a[1],titulo_obra:a[2],estado:'pendente'});return{meta:{changes:1}};}
   return{meta:{changes:0}};},
  async first(){
   if(sql.includes('SELECT 1'))return{um:1};
   if(sql.includes('/*rate_upsert*/')){const k=a[0]+'|'+a[1];const n=(db.rate.get(k)||0)+1;db.rate.set(k,n);return{contagem:n};}
   if(sql.includes('/*candidatura_dup*/')){const au=db.autores.find(x=>x.email===a[0]);
     if(!au)return null;return db.cand.find(c=>c.autor_id===au.id&&c.titulo_obra.toLowerCase()===a[1].toLowerCase()&&c.estado==='pendente')||null;}
   if(sql.includes('SELECT id FROM autores'))return db.autores.find(x=>x.email===a[0])||null;
   return null;},
  async all(){return{results:[]};}};return st;}}
const db=new DB();
const env={DB:db,AUTORES_CANDIDATURAS_ATIVAS:'true',ADMIN_TOKEN:'admin-teste',
 PAYPAL_ENV:'live',PAYPAL_CLIENT_ID:'x',PAYPAL_CLIENT_SECRET:'y',PAYPAL_WEBHOOK_ID:'z'};
const ORIG='https://ho1986-collab.github.io';
const post=(body,ip='1.2.3.4',origin=ORIG)=>worker.fetch(new Request('https://x/autores/candidatura',
 {method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':ip,origin},body:JSON.stringify(body)}),env);
const base={nome:'Ana',email:'ana@x.pt',titulo_obra:'Livro X',consentimento:true};

let r=await worker.fetch(new Request('https://x/health'),env);
ok('health v15',(await r.json()).version===15);
r=await worker.fetch(new Request('https://x/autores/candidatura',{method:'OPTIONS',headers:{origin:ORIG}}),env);
ok('preflight origem site 204+cors',r.status===204&&r.headers.get('access-control-allow-origin')===ORIG);
r=await worker.fetch(new Request('https://x/autores/candidatura',{method:'OPTIONS',headers:{origin:'https://evil.example'}}),env);
ok('preflight origem estranha 403 sem cors',r.status===403&&!r.headers.get('access-control-allow-origin'));
ok('cors helper vazio estranho',Object.keys(cabecalhosCors(new Request('https://x',{headers:{origin:'https://evil.example'}}))).length===0);
ok('janela hora/dia',janelaRate(new Date('2026-12-27T17:30:00Z'),'hora')==='2026-12-27T17'
 &&janelaRate(new Date('2026-12-27T17:30:00Z'),'dia')==='2026-12-27');

r=await post(base); ok('candidatura 202 + cors',r.status===202&&r.headers.get('access-control-allow-origin')===ORIG);
r=await post(base); ok('duplicado pendente 202 sem nova linha',r.status===202&&db.cand.length===1);
r=await post({...base,titulo_obra:'Livro Y'}); ok('mesmo email outra obra ok',r.status===202&&db.cand.length===2);
r=await post({...base,website:'spam'}); ok('honeypot 400',r.status===400);
r=await post({...base,email:'mau'}); ok('email invalido 400',r.status===400);
// IP 1.2.3.4 ja fez 5 tentativas -> 6a bloqueia
r=await post({...base,email:'outra@x.pt',titulo_obra:'Livro Z'});
ok('rate IP 429 + retry-after',r.status===429&&r.headers.get('retry-after')==='3600');
// email ana@x.pt: 2 aceites; com IP novo, 3a ok, 4a bloqueia por email
r=await post({...base,titulo_obra:'Livro W'},'5.6.7.8'); ok('email 3a candidatura ok',r.status===202);
r=await post({...base,titulo_obra:'Livro V'},'5.6.7.9');
ok('rate email 429',r.status===429&&r.headers.get('retry-after')==='86400');
// chaves rate sem IP/email em claro
const chaves=[...db.rate.keys()].join(' ');
ok('rate sem PII em claro',!chaves.includes('1.2.3.4')&&!chaves.includes('ana@x.pt'));
// fechado sem flag
r=await worker.fetch(new Request('https://x/autores/candidatura',{method:'POST',
 headers:{'content-type':'application/json'},body:JSON.stringify(base)}),{...env,AUTORES_CANDIDATURAS_ATIVAS:undefined});
ok('sem flag fechado 503',r.status===503);
console.log(`\n${pass} OK, ${fail} falhas`);process.exit(fail?1:0);
