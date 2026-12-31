import pathlib, sys
p = pathlib.Path(__file__).parent / 'worker-ho-grupo-v16-dev.js'
s = p.read_text()
def rep(old, new, n=1):
    global s
    if s.count(old) < n:
        print('FALHA nao encontrado:', old[:120]); sys.exit(1)
    s = s.replace(old, new, n)

rep("version: 15", "version: 16")
rep("// ===== DEV v15 (NAO PUBLICADO) pontos 5+6:",
    "// ===== DEV v16 (NAO PUBLICADO) ponto 7 contratos autores; base v15 pontos 5+6:")

# --- schema: contratos_historico + migrations ---
rep("""    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_hist_tx ON entregas_historico(transaction_id, criado_em)`),""",
"""    db.prepare(`CREATE TABLE IF NOT EXISTS contratos_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, versao TEXT NOT NULL,
      evento TEXT NOT NULL, detalhe TEXT, ator TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_contratos_hist ON contratos_historico(versao, criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_hist_tx ON entregas_historico(transaction_id, criado_em)`),""")

rep("""  const colsCom = await db.prepare(`PRAGMA table_info(comissoes)`).all();""",
"""  const colsContratos = await db.prepare(`PRAGMA table_info(contratos_autores)`).all();
  for (const [col, tipo] of [['url_texto','TEXT'], ['revisao_referencia','TEXT'],
      ['revisao_em','TEXT'], ['avisos_json','TEXT']]) {
    if (!(colsContratos.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE contratos_autores ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  const colsAceites = await db.prepare(`PRAGMA table_info(autor_contrato_aceites)`).all();
  if (!(colsAceites.results || []).some(c => c.name === 'metodo')) {
    await db.prepare(`ALTER TABLE autor_contrato_aceites ADD COLUMN metodo TEXT`).run();
  }
  const colsCom = await db.prepare(`PRAGMA table_info(comissoes)`).all();""")

rep("'entregas_historico', 'autores_historico'];",
    "'entregas_historico', 'autores_historico', 'contratos_historico'];")

# --- helpers contratos (antes de resumoComissoes) ---
rep("""// ---- P1 DEV: helpers autores/contratos/comissoes/partilhas/restauro ----
function resumoComissoes(linhas) {""",
"""// ---- P1 DEV: helpers autores/contratos/comissoes/partilhas/restauro ----
// Ponto 7 DEV: analise do texto do contrato antes de ativar. Placeholders e
// falta da base 80/20 sem IVA sao criticos (bloqueiam ativacao); prazos de
// pagamento por definir sao aviso (decisao de Hugo/revisao juridica).
function analisarTextoContrato(texto) {
  const t = String(texto || '');
  const criticos = [], avisos = [];
  if (/\\[[^\\]]{1,80}\\]/.test(t)) criticos.push('placeholders_por_preencher');
  if (/\\b(TBD|TODO|XXX|por definir|a definir)\\b/i.test(t)) criticos.push('campos_por_definir');
  if (!/80\\s*%/.test(t) || !/20\\s*%/.test(t)) criticos.push('reparticao_80_20_em_falta');
  if (!/sem IVA/i.test(t)) criticos.push('base_sem_iva_em_falta');
  if (!/(prazo|periodicidade|mensal|trimestral)/i.test(t)) avisos.push('prazos_pagamento_por_confirmar');
  if (!/reembolso/i.test(t)) avisos.push('reembolsos_por_confirmar');
  if (!/prote[cç][aã]o de dados|RGPD/i.test(t)) avisos.push('rgpd_por_confirmar');
  return { criticos, avisos };
}
async function registarHistoricoContrato(env, versao, evento, detalhe, ator) {
  try {
    await env.DB.prepare(
      `INSERT INTO contratos_historico (versao,evento,detalhe,ator,criado_em) VALUES (?,?,?,?,?)`)
      .bind(versao, evento, detalhe ? String(detalhe).slice(0, 500) : null,
        ator || null, new Date().toISOString()).run();
  } catch { /* historico nunca bloqueia a operacao */ }
}
async function contratoAtivo(env) {
  return env.DB.prepare(
    `/*contrato_ativo*/ SELECT versao,titulo,texto_hash,url_texto,ativado_em
       FROM contratos_autores WHERE estado='ativo' ORDER BY ativado_em DESC LIMIT 1`).first();
}
async function aceiteDoAutor(env, autorId, versao) {
  return env.DB.prepare(
    `/*contrato_aceite_autor*/ SELECT versao,texto_hash,aceite_em,metodo
       FROM autor_contrato_aceites WHERE autor_id=? AND versao=? LIMIT 1`)
    .bind(autorId, versao).first();
}
async function notificarAutoresAprovados(env, tipo, assunto, mensagem, referencia, agora) {
  const autores = (await env.DB.prepare(
    `SELECT email FROM autores WHERE estado='aprovado' AND email IS NOT NULL`).all()).results || [];
  for (const a of autores) {
    await env.DB.prepare(
      `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
       VALUES (?,?,?,?,?,?)`).bind(tipo, a.email, assunto, mensagem, referencia, agora).run();
  }
  return autores.length;
}
function resumoComissoes(linhas) {""")

# --- GET /autores/contrato + comprovativo + aceitar idempotente ---
old = s[s.index("      if (request.method === 'GET' && url.pathname === '/autores/contrato') {"):
        s.index("      if (request.method === 'GET' && url.pathname === '/autores/extrato') {")]
new = """      if (request.method === 'GET' && url.pathname === '/autores/contrato') {
        const ativo = await contratoAtivo(env);
        const aceites = (await env.DB.prepare(
          `SELECT versao,texto_hash,aceite_em,metodo FROM autor_contrato_aceites WHERE autor_id=? ORDER BY aceite_em DESC`)
          .bind(autorId).all()).results || [];
        const aceiteAtivo = ativo ? aceites.find(a => a.versao === ativo.versao) || null : null;
        return json({ ok: true, contrato_ativo: ativo || null, aceites,
          aceite_ativo: aceiteAtivo, pendente_aceite: Boolean(ativo && !aceiteAtivo),
          nota: ativo ? 'Texto integral no url_texto; aqui fica versao+hash do aceite.'
                      : 'Sem contrato ativo: rascunho aguarda revisao juridica.' });
      }
      if (request.method === 'GET' && url.pathname === '/autores/contrato/comprovativo') {
        const versao = String(url.searchParams.get('versao') || '').trim();
        const aceite = versao ? await aceiteDoAutor(env, autorId, versao) : null;
        if (!aceite) return json({ ok: false, error: 'aceite_nao_encontrado' }, 404);
        const contrato = await env.DB.prepare(
          `SELECT versao,titulo,url_texto,estado FROM contratos_autores WHERE versao=?`)
          .bind(versao).first();
        return json({ ok: true, comprovativo: {
          autor: { id: autorId, nome: sessao.nome, email: sessao.email },
          contrato: contrato || { versao }, texto_hash: aceite.texto_hash,
          aceite_em: aceite.aceite_em, metodo: aceite.metodo || 'checkbox',
          comissao: { percentagem_autor: 80, percentagem_divindade: 20, base: 'preco_sem_iva' } } });
      }
      if (request.method === 'POST' && url.pathname === '/autores/contrato/aceitar') {
        const body = await lerJson();
        if (!body || body.aceite !== true) return json({ ok: false, error: 'aceite_em_falta' }, 400);
        const versao = String(body.versao || '').trim();
        const contrato = await env.DB.prepare(
          `SELECT versao,texto_hash,estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!contrato) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        if (contrato.estado !== 'ativo') return json({ ok: false, error: 'contrato_nao_ativo' }, 409);
        const existente = await aceiteDoAutor(env, autorId, versao);
        if (existente) {
          return json({ ok: true, versao, texto_hash: existente.texto_hash,
            aceite_em: existente.aceite_em, ja_aceite: true });
        }
        const ip = request.headers.get('cf-connecting-ip') || '';
        const ipHash = ip ? await chaveRate(env, 'contrato-ip', ip) : null;
        await env.DB.prepare(
          `INSERT OR IGNORE INTO autor_contrato_aceites (id,autor_id,versao,texto_hash,aceite_em,ip_hash,metodo)
           VALUES (?,?,?,?,?,?,'checkbox')`).bind(crypto.randomUUID(), autorId, versao, contrato.texto_hash, agoraIso, ipHash).run();
        await registarHistoricoContrato(env, versao, 'aceite', autorId, 'autor');
        if (sessao.email) {
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('contrato_aceite',?,?,?,?,?)`)
            .bind(sessao.email, 'DIVINDADE — contrato de autor aceite',
              'Registamos o aceite do contrato de autores DIVINDADE versao ' + versao + '.',
              versao, agoraIso).run();
        }
        return json({ ok: true, versao, texto_hash: contrato.texto_hash, aceite_em: agoraIso, ja_aceite: false });
      }
"""
s = s.replace(old, new)

# --- submeter: validar contrato ativo + aceite registado ---
rep("""        if (!sub.pdf_dropbox_path || !sub.capa_dropbox_path || !(sub.preco > 0)) {
          return json({ ok: false, error: 'submissao_incompleta_pdf_capa_preco' }, 422);
        }
        await env.DB.prepare(
          `/*submissao_submeter*/ UPDATE autor_livros_submissoes
              SET estado = 'submetido', contrato_versao = ?, contrato_aceite_at = ?,
                  updated_at = ? WHERE id = ? AND autor_id = ?`
        ).bind(String(body.contrato_versao).slice(0, 40), agoraIso, agoraIso,
          sub.id, autorId).run();""",
"""        if (!sub.pdf_dropbox_path || !sub.capa_dropbox_path || !(sub.preco > 0)) {
          return json({ ok: false, error: 'submissao_incompleta_pdf_capa_preco' }, 422);
        }
        const ativo = await contratoAtivo(env);
        if (!ativo) return json({ ok: false, error: 'sem_contrato_ativo',
          nota: 'Contrato aguarda revisao juridica; submissao fica em rascunho.' }, 409);
        if (String(body.contrato_versao).trim() !== ativo.versao) {
          return json({ ok: false, error: 'contrato_desatualizado', versao_ativa: ativo.versao }, 409);
        }
        const aceite = await aceiteDoAutor(env, autorId, ativo.versao);
        if (!aceite) return json({ ok: false, error: 'contrato_sem_aceite_registado',
          versao_ativa: ativo.versao }, 422);
        await env.DB.prepare(
          `/*submissao_submeter*/ UPDATE autor_livros_submissoes
              SET estado = 'submetido', contrato_versao = ?, contrato_aceite_at = ?,
                  updated_at = ? WHERE id = ? AND autor_id = ?`
        ).bind(ativo.versao, aceite.aceite_em, agoraIso, sub.id, autorId).run();""")

# --- checklist: aceite tem de ser da versao ativa ---
rep("""        const contratoAtivo = await env.DB.prepare(
          `SELECT versao FROM contratos_autores WHERE estado='ativo' ORDER BY ativado_em DESC LIMIT 1`).first();
        const itens = {
          autor_aprovado: sub.autor_estado === 'aprovado',
          pdf: Boolean(sub.pdf_dropbox_path), capa: Boolean(sub.capa_dropbox_path),
          preco: sub.preco > 0, sku: Boolean(sub.sku), lingua: Boolean(sub.lingua),
          contrato_ativo_existe: Boolean(contratoAtivo),
          contrato_aceite: Boolean(sub.contrato_aceite_at),
          estado_publicavel: sub.estado === 'aprovado',
        };""",
"""        const ativo = await contratoAtivo(env);
        const aceite = ativo ? await aceiteDoAutor(env, sub.autor_id, ativo.versao) : null;
        const itens = {
          autor_aprovado: sub.autor_estado === 'aprovado',
          pdf: Boolean(sub.pdf_dropbox_path), capa: Boolean(sub.capa_dropbox_path),
          preco: sub.preco > 0, sku: Boolean(sub.sku), lingua: Boolean(sub.lingua),
          contrato_ativo_existe: Boolean(ativo),
          contrato_versao_atual: Boolean(ativo && sub.contrato_versao === ativo.versao),
          contrato_aceite: Boolean(aceite),
          estado_publicavel: sub.estado === 'aprovado',
        };""")

# --- publicar: exigir aceite da versao ativa ---
rep("""          if (!sub.pdf_dropbox_path || !(sub.preco > 0) || !sub.contrato_aceite_at) {
            return json({ ok: false, error: 'submissao_incompleta_para_publicar' }, 422);
          }""",
"""          if (!sub.pdf_dropbox_path || !(sub.preco > 0) || !sub.contrato_aceite_at) {
            return json({ ok: false, error: 'submissao_incompleta_para_publicar' }, 422);
          }
          const ativoPub = await contratoAtivo(env);
          const aceitePub = ativoPub ? await aceiteDoAutor(env, sub.autor_id, ativoPub.versao) : null;
          if (!ativoPub || sub.contrato_versao !== ativoPub.versao || !aceitePub) {
            return json({ ok: false, error: 'contrato_nao_atual_para_publicar',
              versao_ativa: ativoPub?.versao || null }, 422);
          }""")

# --- fila: contratos pendentes de aceite ---
rep("""        return json({ ok: true, autores: aut.results || [], submissoes: sub.results || [],
          comissoes: com.results || [], entregas: ent.results || [] });""",
"""        const ativoFila = await contratoAtivo(env);
        let pendentesAceite = null;
        if (ativoFila) {
          pendentesAceite = (await env.DB.prepare(
            `SELECT COUNT(*) n FROM autores a WHERE a.estado='aprovado' AND NOT EXISTS
               (SELECT 1 FROM autor_contrato_aceites ac WHERE ac.autor_id=a.id AND ac.versao=?)`)
            .bind(ativoFila.versao).first())?.n ?? 0;
        }
        return json({ ok: true, autores: aut.results || [], submissoes: sub.results || [],
          comissoes: com.results || [], entregas: ent.results || [],
          contratos: { versao_ativa: ativoFila?.versao || null, pendentes_aceite: pendentesAceite } });""")

# --- admin contratos: lista/draft/ativar/retirar + aceites/pendentes/historico ---
old = s[s.index("      if (request.method === 'GET' && url.pathname === '/admin/contratos') {"):
        s.index("      if (request.method === 'GET' && url.pathname === '/admin/comissoes/pagamentos') {")]
new = """      if (request.method === 'GET' && url.pathname === '/admin/contratos') {
        const rows = (await env.DB.prepare(
          `SELECT versao,titulo,texto_hash,texto_tamanho,estado,url_texto,
                  revisao_referencia,revisao_em,avisos_json,criado_em,ativado_em,retirado_em
             FROM contratos_autores ORDER BY criado_em DESC`).all()).results || [];
        for (const c of rows) {
          c.avisos = c.avisos_json ? JSON.parse(c.avisos_json) : null; delete c.avisos_json;
          c.n_aceites = (await env.DB.prepare(
            `SELECT COUNT(*) n FROM autor_contrato_aceites WHERE versao=?`).bind(c.versao).first())?.n ?? 0;
        }
        return json({ ok: true, contratos: rows });
      }
      if (request.method === 'POST' && url.pathname === '/admin/contratos') {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const versao = String(b.versao || '').trim().slice(0, 40);
        const texto = String(b.texto || '');
        if (!versao || texto.length < 200) return json({ ok: false, error: 'versao_ou_texto_invalido' }, 400);
        const urlTexto = b.url_texto ? String(b.url_texto).trim().slice(0, 500) : null;
        if (urlTexto && !/^https:\\/\\//.test(urlTexto)) return json({ ok: false, error: 'url_texto_invalido' }, 400);
        const existente = await env.DB.prepare(
          `SELECT estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (existente && existente.estado !== 'rascunho') {
          return json({ ok: false, error: 'versao_ja_fechada', estado: existente.estado,
            nota: 'Versao ativa/retirada nao se reescreve: cria nova versao.' }, 409);
        }
        const hash = await sha256Hex(texto);
        const analise = analisarTextoContrato(texto);
        const agora = new Date().toISOString();
        // So hash+tamanho+avisos na BD: texto integral vive no repositorio/site apos revisao.
        await env.DB.prepare(
          `INSERT INTO contratos_autores (versao,titulo,texto_hash,texto_tamanho,estado,url_texto,avisos_json,criado_em)
           VALUES (?,?,?,?, 'rascunho', ?, ?, ?)
           ON CONFLICT(versao) DO UPDATE SET titulo=excluded.titulo, texto_hash=excluded.texto_hash,
             texto_tamanho=excluded.texto_tamanho, url_texto=excluded.url_texto,
             avisos_json=excluded.avisos_json WHERE contratos_autores.estado='rascunho'`)
          .bind(versao, String(b.titulo || 'Contrato de autores DIVINDADE').slice(0, 160),
            hash, texto.length, urlTexto, JSON.stringify(analise), agora).run();
        await registarHistoricoContrato(env, versao, existente ? 'rascunho_atualizado' : 'rascunho_criado',
          analise.criticos.join(',') || null, auth.ator);
        await auditar(env, auth, 'contrato_rascunho', versao, request);
        return json({ ok: true, versao, estado: 'rascunho', texto_hash: hash,
          texto_tamanho: texto.length, avisos: analise }, 201);
      }
      const mContratoInfo = url.pathname.match(/^\\/admin\\/contratos\\/([^/]+)\\/(aceites|pendentes|historico)$/);
      if (request.method === 'GET' && mContratoInfo) {
        const versao = decodeURIComponent(mContratoInfo[1]);
        const c = await env.DB.prepare(`SELECT versao,estado FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!c) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        if (mContratoInfo[2] === 'aceites') {
          const rows = (await env.DB.prepare(
            `SELECT ac.autor_id,a.nome,ac.aceite_em,ac.metodo FROM autor_contrato_aceites ac
               JOIN autores a ON a.id=ac.autor_id WHERE ac.versao=? ORDER BY ac.aceite_em ASC`)
            .bind(versao).all()).results || [];
          return json({ ok: true, versao, aceites: rows });
        }
        if (mContratoInfo[2] === 'pendentes') {
          const rows = (await env.DB.prepare(
            `SELECT a.id,a.nome,a.email,a.created_at FROM autores a
              WHERE a.estado='aprovado' AND NOT EXISTS
                (SELECT 1 FROM autor_contrato_aceites ac WHERE ac.autor_id=a.id AND ac.versao=?)
              ORDER BY a.created_at ASC`).bind(versao).all()).results || [];
          return json({ ok: true, versao, pendentes: rows });
        }
        const rows = (await env.DB.prepare(
          `SELECT evento,detalhe,ator,criado_em FROM contratos_historico
            WHERE versao=? ORDER BY criado_em ASC, id ASC`).bind(versao).all()).results || [];
        return json({ ok: true, versao, historico: rows });
      }
      const mContrato = url.pathname.match(/^\\/admin\\/contratos\\/([^/]+)\\/(ativar|retirar)$/);
      if (request.method === 'POST' && mContrato) {
        if (!escritaP1()) return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let b = {}; try { b = await request.json(); } catch { /* opcional */ }
        const versao = decodeURIComponent(mContrato[1]);
        const c = await env.DB.prepare(
          `SELECT estado,avisos_json FROM contratos_autores WHERE versao=?`).bind(versao).first();
        if (!c) return json({ ok: false, error: 'contrato_nao_encontrado' }, 404);
        const agora = new Date().toISOString();
        if (mContrato[2] === 'ativar') {
          if (c.estado !== 'rascunho') return json({ ok: false, error: 'transicao_invalida', estado: c.estado }, 409);
          if (b.revisao_juridica_confirmada !== true) {
            return json({ ok: false, error: 'revisao_juridica_nao_confirmada',
              nota: 'Contrato so ativa apos revisao juridica/fiscal confirmada por Hugo.' }, 422);
          }
          const referencia = String(b.revisao_referencia || '').trim().slice(0, 200);
          if (!referencia) return json({ ok: false, error: 'revisao_referencia_em_falta',
            nota: 'Indica referencia da revisao (quem/quando/documento).' }, 422);
          const analise = c.avisos_json ? JSON.parse(c.avisos_json) : { criticos: [] };
          if (analise.criticos?.length) {
            return json({ ok: false, error: 'contrato_com_pendencias_criticas',
              criticos: analise.criticos }, 422);
          }
          const anterior = await contratoAtivo(env);
          if (anterior) {
            await env.DB.prepare(`UPDATE contratos_autores SET estado='retirado',retirado_em=? WHERE versao=?`)
              .bind(agora, anterior.versao).run();
            await registarHistoricoContrato(env, anterior.versao, 'substituido', versao, auth.ator);
          }
          await env.DB.prepare(
            `UPDATE contratos_autores SET estado='ativo',ativado_em=?,revisao_referencia=?,revisao_em=?
              WHERE versao=?`).bind(agora, referencia, agora, versao).run();
          await registarHistoricoContrato(env, versao, 'ativado', referencia, auth.ator);
          const notificados = b.notificar === false ? 0 : await notificarAutoresAprovados(env,
            'contrato_nova_versao', 'DIVINDADE — novo contrato de autor',
            'Esta disponivel a versao ' + versao + ' do contrato de autores DIVINDADE. '
            + 'Aceite na area de autor para submeter/publicar obras.', versao, agora);
          await auditar(env, auth, 'contrato_ativar', versao, request);
          return json({ ok: true, versao, estado: 'ativo', substitui: anterior?.versao || null,
            autores_notificados: notificados });
        }
        if (c.estado !== 'ativo') return json({ ok: false, error: 'transicao_invalida', estado: c.estado }, 409);
        await env.DB.prepare(`UPDATE contratos_autores SET estado='retirado',retirado_em=? WHERE versao=?`)
          .bind(agora, versao).run();
        await registarHistoricoContrato(env, versao, 'retirado',
          b.motivo ? String(b.motivo).slice(0, 500) : null, auth.ator);
        const notificados = b.notificar === false ? 0 : await notificarAutoresAprovados(env,
          'contrato_retirado', 'DIVINDADE — contrato de autor retirado',
          'A versao ' + versao + ' do contrato de autores foi retirada. '
          + 'Novas submissoes aguardam nova versao.', versao, agora);
        await auditar(env, auth, 'contrato_retirar', versao, request);
        return json({ ok: true, versao, estado: 'retirado', autores_notificados: notificados });
      }
"""
s = s.replace(old, new)
p.write_text(s)
print('patch v16 ok', len(s))
