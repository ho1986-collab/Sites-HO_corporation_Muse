// ===== P0 DEV v13 (NAO PUBLICADO): auth por papeis, CRM central,
// notificacoes, backup verificavel e motor de entrega automatica. =====
const EMPRESAS_LEADS = ['consultoria', 'energia', 'corporation', 'divindade'];
const ESTADOS_LEADS = ['novo', 'contactado', 'em_analise', 'proposta_enviada', 'ganho', 'perdido'];
const PAPEIS_ADMIN = ['admin', 'comercial', 'editorial', 'leitura'];

function validarLead(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'corpo_invalido';
  if (b.website) return 'spam';
  if (!EMPRESAS_LEADS.includes(b.empresa)) return 'empresa_invalida';
  if (String(b.nome || '').trim().length < 2 || String(b.nome).length > 120) return 'nome_invalido';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email || '')) || String(b.email).length > 254) return 'email_invalido';
  if (b.telefone && String(b.telefone).length > 40) return 'telefone_invalido';
  if (b.empresa_cliente && String(b.empresa_cliente).length > 160) return 'empresa_cliente_longa';
  if (b.servico && String(b.servico).length > 120) return 'servico_longo';
  if (String(b.mensagem || '').length > 4000) return 'mensagem_longa';
  if (b.consentimento !== true) return 'consentimento_em_falta';
  return null;
}
function transicaoLeadValida(de, para) {
  if (!ESTADOS_LEADS.includes(para)) return false;
  if (de === para) return true;
  const ordem = { novo: 0, contactado: 1, em_analise: 2, proposta_enviada: 3, ganho: 4, perdido: 4 };
  // Avanco normal; reabrir ganho/perdido so para em_analise (com historico).
  if (ordem[de] === 4) return para === 'em_analise';
  return ordem[para] >= ordem[de];
}
function podeEmpresa(auth, empresa) {
  return Boolean(auth && (auth.empresas.includes('*') || auth.empresas.includes(empresa)));
}
function autorizadoRotaAdmin(auth, pathname) {
  if (!auth) return false;
  if (auth.papel === 'admin') return true;
  if (pathname.startsWith('/admin/leads')) return auth.papel !== 'editorial' || podeEmpresa(auth, 'divindade');
  if (pathname.startsWith('/admin/tokens') || pathname.startsWith('/admin/backup')) return false;
  // Vendas/autores/entregas/comissoes: editorial DIVINDADE.
  return auth.papel === 'editorial' && podeEmpresa(auth, 'divindade');
}
async function auditar(env, auth, acao, alvo, request) {
  try {
    const ip = request?.headers?.get('cf-connecting-ip') || '';
    const ipHash = ip ? await chaveRate(env, 'audit-ip', ip) : null;
    await env.DB.prepare(
      `INSERT INTO admin_audit (ator,papel,acao,alvo,ip_hash,criado_em) VALUES (?,?,?,?,?,?)`
    ).bind(auth?.ator || 'sistema', auth?.papel || 'sistema', acao, alvo || null,
      ipHash, new Date().toISOString()).run();
  } catch { /* auditoria nao deve partir a operacao principal */ }
}
async function autenticarAdmin(request, env) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.length > 300) return null;
  if (env.ADMIN_TOKEN && await tokenValido(token, env.ADMIN_TOKEN)) {
    return { ator: 'admin_principal', papel: 'admin', empresas: ['*'], token_id: null };
  }
  if (!env.DB) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT id,ator,papel,empresas_json,expira_at,revogado_at FROM admin_tokens WHERE token_hash=?`
  ).bind(hash).first();
  if (!row || row.revogado_at || Date.parse(row.expira_at) <= Date.now()) return null;
  let empresas = [];
  try { empresas = JSON.parse(row.empresas_json || '[]'); } catch { empresas = []; }
  if (!PAPEIS_ADMIN.includes(row.papel) || !Array.isArray(empresas)) return null;
  await env.DB.prepare('UPDATE admin_tokens SET ultimo_uso_at=? WHERE id=?')
    .bind(new Date().toISOString(), row.id).run();
  return { ator: row.ator, papel: row.papel, empresas, token_id: row.id };
}
async function enviarEmailResend(env, para, assunto, texto) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !para) return { ok: false, motivo: 'email_nao_configurado' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [para], subject: assunto, text: texto }),
  });
  return r.ok ? { ok: true } : { ok: false, motivo: 'email_http_' + r.status };
}
async function processarNotificacoes(env, limite = 20) {
  if (!env.DB) return { processadas: 0, enviadas: 0, pendentes: 0 };
  await ensureSchema(env.DB);
  const rows = (await env.DB.prepare(
    `SELECT * FROM notificacoes WHERE estado='pendente' AND (proxima_tentativa_at IS NULL OR proxima_tentativa_at<=?)
     ORDER BY criado_em ASC LIMIT ?`).bind(new Date().toISOString(), limite).all()).results || [];
  let enviadas = 0;
  for (const n of rows) {
    let res;
    if (env.NOTIFICACOES_WEBHOOK_URL) {
      try {
        const r = await fetch(env.NOTIFICACOES_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json',
            ...(env.NOTIFICACOES_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.NOTIFICACOES_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify({ tipo: n.tipo, destinatario: n.destinatario, assunto: n.assunto, mensagem: n.mensagem, referencia: n.referencia }),
        });
        res = r.ok ? { ok: true } : { ok: false, motivo: 'webhook_http_' + r.status };
      } catch { res = { ok: false, motivo: 'webhook_erro_rede' }; }
    } else {
      res = await enviarEmailResend(env, n.destinatario, n.assunto, n.mensagem);
    }
    const agora = new Date().toISOString();
    if (res.ok) {
      enviadas++;
      await env.DB.prepare(`UPDATE notificacoes SET estado='enviada',tentativas=tentativas+1,enviada_em=?,ultimo_erro=NULL WHERE id=?`)
        .bind(agora, n.id).run();
    } else {
      const tentativas = (n.tentativas || 0) + 1;
      const esperaMin = Math.min(24 * 60, 15 * (2 ** Math.min(tentativas, 6)));
      await env.DB.prepare(`UPDATE notificacoes SET tentativas=?,ultimo_erro=?,proxima_tentativa_at=?,
        estado=CASE WHEN ? >= 8 THEN 'falhada' ELSE 'pendente' END WHERE id=?`)
        .bind(tentativas, res.motivo, new Date(Date.now() + esperaMin * 60000).toISOString(), tentativas, n.id).run();
    }
  }
  const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM notificacoes WHERE estado='pendente'`).first();
  return { processadas: rows.length, enviadas, pendentes: pend?.n ?? 0 };
}
async function criarLinkDropbox(env, caminho) {
  if (!env.DROPBOX_ACCESS_TOKEN || !caminho) return null;
  const headers = { authorization: `Bearer ${env.DROPBOX_ACCESS_TOKEN}`, 'content-type': 'application/json' };
  let r = await fetch('https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings', {
    method: 'POST', headers,
    body: JSON.stringify({ path: caminho, settings: { requested_visibility: 'public' } }),
  });
  if (r.ok) return (await r.json())?.url || null;
  // Link ja existente: listar e reutilizar.
  r = await fetch('https://api.dropboxapi.com/2/sharing/list_shared_links', {
    method: 'POST', headers, body: JSON.stringify({ path: caminho, direct_only: true }),
  });
  if (!r.ok) return null;
  const links = (await r.json())?.links || [];
  return links[0]?.url || null;
}
async function processarEntregasAutomaticas(env, limite = 20) {
  if (!env.DB) return { processadas: 0, enviadas: 0, pendentes: 0, motivo: 'sem_db' };
  await ensureSchema(env.DB);
  if (env.ENTREGAS_AUTOMATICAS !== 'true') {
    const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM entregas WHERE status='pendente'`).first();
    return { processadas: 0, enviadas: 0, pendentes: pend?.n ?? 0, motivo: 'desativado' };
  }
  const rows = (await env.DB.prepare(
    `SELECT * FROM entregas WHERE status='pendente' AND buyer_email IS NOT NULL
     AND (next_attempt_at IS NULL OR next_attempt_at<=?) ORDER BY created_at ASC LIMIT ?`)
    .bind(new Date().toISOString(), limite).all()).results || [];
  let enviadas = 0;
  for (const e of rows) {
    let link = e.delivery_link || null;
    if (!link) link = await criarLinkDropbox(env, e.dropbox_path);
    let res;
    if (!link) res = { ok: false, motivo: 'sem_link_entrega' };
    else if (env.DELIVERY_WEBHOOK_URL) {
      try {
        const r = await fetch(env.DELIVERY_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json',
            ...(env.DELIVERY_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.DELIVERY_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify({ to: e.buyer_email, titulo: e.titulo, transaction_id: e.transaction_id, delivery_link: link }),
        });
        res = r.ok ? { ok: true } : { ok: false, motivo: 'delivery_http_' + r.status };
      } catch { res = { ok: false, motivo: 'delivery_erro_rede' }; }
    } else {
      res = await enviarEmailResend(env, e.buyer_email,
        `DIVINDADE — o seu livro: ${e.titulo || 'entrega digital'}`,
        `Obrigado pela compra.\n\nLivro: ${e.titulo || ''}\nDownload: ${link}\nReferencia: ${e.transaction_id}\n\nGuarde este email.`);
    }
    const agora = new Date().toISOString();
    if (res.ok) {
      enviadas++;
      await env.DB.prepare(`UPDATE entregas SET status='enviado',delivery_link=?,attempts=attempts+1,
        last_error=NULL,next_attempt_at=NULL,updated_at=?,sent_at=? WHERE transaction_id=?`)
        .bind(link, agora, agora, e.transaction_id).run();
      await env.DB.prepare(`UPDATE vendas SET delivery_status='enviado' WHERE transaction_id=?`)
        .bind(e.transaction_id).run();
    } else {
      const tentativas = (e.attempts || 0) + 1;
      const esperaMin = Math.min(24 * 60, 30 * (2 ** Math.min(tentativas, 5)));
      await env.DB.prepare(`UPDATE entregas SET delivery_link=COALESCE(?,delivery_link),attempts=?,
        last_error=?,next_attempt_at=?,updated_at=? WHERE transaction_id=?`)
        .bind(link, tentativas, res.motivo, new Date(Date.now() + esperaMin * 60000).toISOString(), agora, e.transaction_id).run();
    }
  }
  const pend = await env.DB.prepare(`SELECT COUNT(*) AS n FROM entregas WHERE status='pendente'`).first();
  return { processadas: rows.length, enviadas, pendentes: pend?.n ?? 0 };
}
const TABELAS_BACKUP = ['vendas', 'entregas', 'autores', 'autor_candidaturas', 'livros_autores',
  'comissoes', 'autor_livros_submissoes', 'leads', 'leads_historico', 'notificacoes', 'admin_audit', 'alertas'];
async function exportarBackup(env) {
  await ensureSchema(env.DB);
  const tabelas = {};
  for (const t of TABELAS_BACKUP) {
    tabelas[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results || [];
  }
  const base = { formato: 'ho-grupo-backup-v1', gerado_em: new Date().toISOString(),
    contagens: Object.fromEntries(Object.entries(tabelas).map(([k, v]) => [k, v.length])), tabelas };
  const checksum = await sha256Hex(JSON.stringify(base));
  return { ...base, checksum_sha256: checksum };
}
async function verificarBackup(obj) {
  if (!obj || obj.formato !== 'ho-grupo-backup-v1' || !obj.tabelas || !obj.checksum_sha256) return { ok: false, erro: 'formato_invalido' };
  const { checksum_sha256, ...base } = obj;
  const esperado = await sha256Hex(JSON.stringify(base));
  if (esperado !== checksum_sha256) return { ok: false, erro: 'checksum_invalido' };
  for (const t of TABELAS_BACKUP) {
    if (!Array.isArray(obj.tabelas[t])) return { ok: false, erro: 'tabela_em_falta_' + t };
    if (obj.contagens?.[t] !== obj.tabelas[t].length) return { ok: false, erro: 'contagem_invalida_' + t };
  }
  return { ok: true, contagens: obj.contagens, gerado_em: obj.gerado_em, restauro: 'dry_run_sem_escrever' };
}
async function backupAutomatico(env) {
  if (env.BACKUP_AUTOMATICO !== 'true' || !env.BACKUP_WEBHOOK_URL || !env.DB) return { ok: false, motivo: 'nao_configurado' };
  const backup = await exportarBackup(env);
  const r = await fetch(env.BACKUP_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json',
      ...(env.BACKUP_WEBHOOK_TOKEN ? { authorization: `Bearer ${env.BACKUP_WEBHOOK_TOKEN}` } : {}) },
    body: JSON.stringify(backup),
  });
  await auditar(env, { ator: 'sistema', papel: 'sistema' }, r.ok ? 'backup_automatico_ok' : 'backup_automatico_falhou', backup.checksum_sha256, null);
  return { ok: r.ok, checksum_sha256: backup.checksum_sha256, contagens: backup.contagens };
}
function paginaGestaoProtegida(nonce) {
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Gestao HO Corporation</title><style nonce="${nonce}">body{font-family:system-ui;margin:24px;max-width:1100px}
input,select,button{padding:10px;margin:4px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}</style></head>
<body><h1>Gestao HO Corporation</h1><p>Area protegida. Os dados so sao pedidos a API apos autenticacao; nada comercial fica guardado nesta pagina.</p>
<label>Token <input id="token" type="password" autocomplete="off"></label><button id="entrar">Entrar</button><button id="sair">Sair</button>
<label>Empresa <select id="empresa"><option value="">Todas permitidas</option><option>consultoria</option><option>energia</option><option>corporation</option><option>divindade</option></select></label>
<button id="carregar">Carregar leads</button><p id="msg"></p><div id="saida"></div>
<script nonce="${nonce}">
const $=id=>document.getElementById(id);
const cab=()=>({authorization:'Bearer '+(sessionStorage.getItem('ho_admin_token')||''),'content-type':'application/json'});
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function carregar(){const q=$('empresa').value?'?empresa='+encodeURIComponent($('empresa').value):'';
 const r=await fetch('/admin/leads'+q,{headers:cab()});const d=await r.json().catch(()=>({}));
 if(!r.ok){$('msg').textContent='Acesso recusado ('+r.status+').';return}
 $('msg').textContent=d.leads.length+' lead(s). Papel: '+d.papel;
 $('saida').innerHTML='<table><thead><tr><th>Referencia</th><th>Empresa</th><th>Nome</th><th>Servico</th><th>Estado</th><th>Seguimento</th></tr></thead><tbody>'+
 d.leads.map(l=>'<tr><td>'+esc(l.referencia)+'</td><td>'+esc(l.empresa)+'</td><td>'+esc(l.nome)+'</td><td>'+esc(l.servico)+'</td><td>'+esc(l.estado)+'</td><td>'+esc(l.proximo_seguimento)+'</td></tr>').join('')+'</tbody></table>';}
$('entrar').onclick=()=>{sessionStorage.setItem('ho_admin_token',$('token').value.trim());$('token').value='';carregar()};
$('sair').onclick=()=>{sessionStorage.removeItem('ho_admin_token');$('saida').innerHTML='';$('msg').textContent='Sessao terminada.'};
$('carregar').onclick=carregar;
</script></body></html>`;
}
