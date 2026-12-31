# Integração formulários → CRM central (DEV, não publicado)

Endpoint: `POST https://divindade-vendas.hocorporation.workers.dev/leads`
(requer `LEADS_ATIVOS=true` no Worker; CORS já permite `https://ho1986-collab.github.io`.)

Corpo JSON: `empresa` (consultoria|energia|corporation|divindade), `nome`, `email`,
`empresa_cliente`, `telefone`, `servico`, `dimensao_empresa`, `mensagem`,
`origem`, `consentimento:true`, honeypot `website` vazio.

Resposta 201: `{ok:true, registado:true, referencia:"HO-...", estado:"novo"}`.
Mostrar a referência ao cliente. WhatsApp continua como alternativa visível,
mas o registo passa a existir mesmo se o cliente não abrir o WhatsApp.

```js
async function registarLead(empresa, dados) {
  const r = await fetch('https://divindade-vendas.hocorporation.workers.dev/leads', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ empresa, origem: location.pathname, consentimento: true, website: '', ...dados }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || ('http_' + r.status));
  return d.referencia;
}
```

Aplicar em: HO Consultoria (diagnóstico), HO Energia (simulador/pedido),
Corporation (contactos institucionais), DIVINDADE (contacto/autores continua
no endpoint próprio de candidaturas). Não publicar sem aprovação de Hugo.
