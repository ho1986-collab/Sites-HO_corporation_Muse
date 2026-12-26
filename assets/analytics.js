// Analytics gratuito (GoatCounter) — ativo.
// Conta: hocorporation (https://hocorporation.goatcounter.com)
window.GOATCOUNTER_CODE = 'hocorporation';
(function () {
  var code = window.GOATCOUNTER_CODE;
  if (!code) return;
  var s = document.createElement('script');
  s.async = true;
  s.src = '//gc.zgo.at/count.js';
  s.dataset.goatcounter = 'https://' + code + '.goatcounter.com/count';
  document.head.appendChild(s);
})();
