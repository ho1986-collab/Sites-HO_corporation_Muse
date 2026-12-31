// P2 dev — GoatCounter + conversões sem dados pessoais. Não publicado.
window.GOATCOUNTER_CODE='hocorporation';
(function(){var code=window.GOATCOUNTER_CODE;if(!code)return;
var s=document.createElement('script');s.async=true;s.src='//gc.zgo.at/count.js';
s.dataset.goatcounter='https://'+code+'.goatcounter.com/count';document.head.appendChild(s);
function evento(nome){try{if(window.goatcounter&&window.goatcounter.count){window.goatcounter.count({path:'conversao/'+nome,event:true});}}catch(e){}}
document.addEventListener('click',function(e){var a=e.target.closest('[data-conversao]');if(a)evento(a.getAttribute('data-conversao'));});
document.addEventListener('submit',function(e){var f=e.target.closest('form[data-conversao]');if(f)evento(f.getAttribute('data-conversao'));});
})();
