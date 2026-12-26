// Analytics gratuito (GoatCounter) — preparado, ainda NÃO ativo.
// Passo manual: criar conta gratuita em https://www.goatcounter.com
// e substituir o código abaixo pelo código escolhido (ex.: 'hocorporation').
// Enquanto estiver vazio, nada é carregado nem medido.
window.GOATCOUNTER_CODE = '';
(function () {
  var code = window.GOATCOUNTER_CODE;
  if (!code) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = '//gc.zgo.at/count.js';
  s.dataset.goatcounter = 'https://' + code + '.goatcounter.com/count';
  document.head.appendChild(s);
})();
