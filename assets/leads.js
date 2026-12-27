
// Pedidos HO — sem backend nem custos: o formulário prepara uma mensagem
// estruturada e abre o WhatsApp do grupo. Nada é guardado neste site.
(function(){
function ref(){var d=new Date(),p=function(n){return String(n).padStart(2,'0')};
 return 'HO-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+Math.random().toString(36).slice(2,6).toUpperCase();}
function origem(){var q=new URLSearchParams(location.search);
 return q.get('utm_source')||q.get('origem')||document.referrer||'site';}
document.querySelectorAll('form[data-pedido]').forEach(function(f){
 f.addEventListener('submit',function(e){e.preventDefault();
  if(!f.reportValidity())return;
  var dados=new FormData(f),linhas=['Novo pedido — Grupo HO Corporation','Referência: '+ref()];
  dados.forEach(function(v,k){if(k!=='consentimento'&&String(v).trim())linhas.push(k+': '+v);});
  linhas.push('Origem: '+origem());
  if(window.goatcounter&&goatcounter.count)goatcounter.count({path:'evento/pedido-'+f.dataset.pedido,event:true});
  window.open('https://wa.me/351911168607?text='+encodeURIComponent(linhas.join('\n')),'_blank','noopener');
  var ok=f.querySelector('[data-confirmacao]');if(ok){ok.hidden=false;ok.focus();}
 });});
})();
