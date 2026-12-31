import fs from 'node:fs'; import path from 'node:path';
const base=new URL('../repo/',import.meta.url).pathname;
let ok=0,fail=0; const t=(n,c)=>{c?ok++:fail++; console.log((c?'OK ':'FALHA ')+n)};
const pages=[]; (function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name); e.isDirectory()?walk(p):e.name==='index.html'&&pages.push(p)}})(base);
t('11 páginas dev',pages.length===11);
for(const p of pages){const h=fs.readFileSync(p,'utf8'),r=path.relative(base,p);
 t(r+' SEO completo',/lang="pt-PT"/.test(h)&&/rel="canonical"/.test(h)&&/og:image/.test(h)&&/twitter:card/.test(h)&&/application\/ld\+json/.test(h));
 t(r+' acessível/nav',/class="saltar"/.test(h)&&!/Consultoria geral, energia/.test(h)&&!/automaticamente pelo site/.test(h));
 for(const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){try{JSON.parse(m[1])}catch{t(r+' JSON-LD válido',false)}}
}
const loja=fs.readFileSync(base+'loja-divindade/index.html','utf8');
const paypal=[...loja.matchAll(/paypal\.com\/[^" ]+/g)].map(m=>m[0]);
t('loja mantém links PayPal (>=34 ocorrências)',paypal.length>=34);
t('loja conversões PayPal marcadas',(loja.match(/data-conversao="paypal_checkout"/g)||[]).length>=30);
const an=fs.readFileSync(base+'assets/analytics.js','utf8');
t('analytics sem PII/campos',!/\.value|innerText|textContent|formData/i.test(an)&&/conversao\//.test(an));
const sm=fs.readFileSync(base+'sitemap.xml','utf8');
t('sitemap 11 URLs sem gestao',(sm.match(/<loc>/g)||[]).length===11&&!/gestao/.test(sm));
t('robots exclui gestao',/Disallow: \/gestao\//.test(fs.readFileSync(base+'robots.txt','utf8')));
const csv=fs.readFileSync(new URL('../imagens-otimizadas.csv',import.meta.url),'utf8').trim().split('\n').slice(1);
let a=0,d=0; for(const l of csv){const c=l.split(',');a+=+c.at(-4);d+=+c.at(-3)}
t('37 imagens otimizadas',csv.length===37); t('redução imagens >40%',d<a*0.6);
console.log(`\n${ok} OK, ${fail} falhas; imagens ${a} -> ${d} bytes`);
process.exit(fail?1:0);
