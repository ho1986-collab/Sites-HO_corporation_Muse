import pathlib
p = pathlib.Path.home()/"workspace/grupo-ho/github/pontos-5-6-dev-2026-12-27/worker-ho-grupo-v15-dev.js"
s = p.read_text()
def rep(old, new, n=1):
    global s
    assert s.count(old) >= n, old[:120]
    s = s.replace(old, new, n)

rep("version: 14", "version: 15")
rep("// ===== P1 DEV v14 (NAO PUBLICADO): autores detalhe/extrato, contratos",
    "// ===== DEV v15 (NAO PUBLICADO) pontos 5+6: entrega robusta (falhado/\n// reenvio/reparar/cancelar/historico/idempotencia) + gestao autores\n// (transicoes validadas, historico, notificacao, checklist, fila).\n// Base P1 DEV v14: autores detalhe/extrato, contratos")

# --- schema: historicos + colunas entregas ---
rep("""    db.prepare(`CREATE INDEX IF NOT EXISTS idx_partilhas_estado ON dropbox_partilhas(estado, titulo)`),
  ]);""",
"""    db.prepare(`CREATE INDEX IF NOT EXISTS idx_partilhas_estado ON dropbox_partilhas(estado, titulo)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS entregas_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, transaction_id TEXT NOT NULL,
      evento TEXT NOT NULL, detalhe TEXT, ator TEXT, criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS autores_historico (
      id INTEGER PRIMARY KEY AUTOINCREMENT, autor_id TEXT NOT NULL,
      estado_anterior TEXT, estado_novo TEXT NOT NULL, nota TEXT, ator TEXT,
      criado_em TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_entregas_hist_tx ON entregas_historico(transaction_id, criado_em)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_autores_hist ON autores_historico(autor_id, criado_em)`),
  ]);""")
rep("""  const colsCom = await db.prepare(`PRAGMA table_info(comissoes)`).all();""",
"""  for (const [col, tipo] of [['reenvios','INTEGER NOT NULL DEFAULT 0'],
      ['idempotency_key','TEXT'], ['cancelado_em','TEXT']]) {
    if (!(cols.results || []).some(c => c.name === col)) {
      await db.prepare(`ALTER TABLE entregas ADD COLUMN ${col} ${tipo}`).run();
    }
  }
  const colsCom = await db.prepare(`PRAGMA table_info(comissoes)`).all();""")

# --- helpers v15 antes de enviarEmailResend ---
rep("async function enviarEmailResend(env, para, assunto, texto) {",
"""async function registarHistoricoEntrega(env, tx, evento, detalhe, ator) {
  try { await env.DB.prepare(
    `INSERT INTO entregas_historico (transaction_id,evento,detalhe,ator,criado_em) VALUES (?,?,?,?,?)`
  ).bind(tx, evento, detalhe ? String(detalhe).slice(0, 300) : null, ator || 'sistema',
    new Date().toISOString()).run(); } catch { /* historico nao parte entrega */ }
}
function mascararEmail(email) {
  const [u, d] = String(email || '').split('@');
  if (!d) return null;
  return (u.slice(0, 1) || '*') + '***@' + d;
}
function idiomaEntrega(titulo) {
  const m = String(titulo || '').match(/\\((PT|EN|DE|ES|FR|IT)\\)\\s*$/);
  return m ? m[1] : 'PT';
}
const TEXTOS_ENTREGA = {
  PT: ['DIVINDADE — o seu livro', 'Obrigado pela compra.', 'Download', 'Referencia', 'Guarde este email.'],
  EN: ['DIVINDADE — your book', 'Thank you for your purchase.', 'Download', 'Reference', 'Please keep this email.'],
  DE: ['DIVINDADE — Ihr Buch', 'Vielen Dank für Ihren Kauf.', 'Download', 'Referenz', 'Bitte bewahren Sie diese E-Mail auf.'],
  ES: ['DIVINDADE — tu libro', 'Gracias por tu compra.', 'Descarga', 'Referencia', 'Guarda este correo.'],
  FR: ['DIVINDADE — votre livre', 'Merci pour votre achat.', 'Téléchargement', 'Référence', 'Conservez cet e-mail.'],
  IT: ['DIVINDADE — il tuo libro', "Grazie per l'acquisto.", 'Download', 'Riferimento', 'Conserva questa e-mail.'],
};
const TRANSICOES_AUTOR = {
  pendente: ['aprovado', 'rejeitado'],
  aprovado: ['suspenso'],
  suspenso: ['aprovado', 'rejeitado'],
  rejeitado: ['pendente'],
};
async function enviarEmailResend(env, para, assunto, texto, idempotencyKey) {""")
rep("    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },",
    "    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json',\n      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },")

# --- motor entrega: idioma, idempotencia, falhado, historico ---
rep("""    } else {
      res = await enviarEmailResend(env, e.buyer_email,
        `DIVINDADE — o seu livro: ${e.titulo || 'entrega digital'}`,
        `Obrigado pela compra.\\n\\nLivro: ${e.titulo || ''}\\nDownload: ${link}\\nReferencia: ${e.transaction_id}\\n\\nGuarde este email.`);
    }""",
"""    } else {
      const t = TEXTOS_ENTREGA[idiomaEntrega(e.titulo)] || TEXTOS_ENTREGA.PT;
      res = await enviarEmailResend(env, e.buyer_email,
        `${t[0]}: ${e.titulo || 'entrega digital'}`,
        `${t[1]}\\n\\n${e.titulo || ''}\\n${t[2]}: ${link}\\n${t[3]}: ${e.transaction_id}\\n\\n${t[4]}`,
        e.idempotency_key || `entrega-${e.transaction_id}`);
    }""")
rep("""      await env.DB.prepare(`UPDATE vendas SET delivery_status='enviado' WHERE transaction_id=?`)
        .bind(e.transaction_id).run();
    } else {
      const tentativas = (e.attempts || 0) + 1;
      const esperaMin = Math.min(24 * 60, 30 * (2 ** Math.min(tentativas, 5)));
      await env.DB.prepare(`UPDATE entregas SET delivery_link=COALESCE(?,delivery_link),attempts=?,
        last_error=?,next_attempt_at=?,updated_at=? WHERE transaction_id=?`)
        .bind(link, tentativas, res.motivo, new Date(Date.now() + esperaMin * 60000).toISOString(), agora, e.transaction_id).run();
    }""",
"""      await env.DB.prepare(`UPDATE vendas SET delivery_status='enviado' WHERE transaction_id=?`)
        .bind(e.transaction_id).run();
      await registarHistoricoEntrega(env, e.transaction_id, 'enviado', null);
    } else {
      const tentativas = (e.attempts || 0) + 1;
      const maxTent = Math.max(1, Number(env.ENTREGAS_MAX_TENTATIVAS) || 8);
      const falhado = tentativas >= maxTent;
      const esperaMin = Math.min(24 * 60, 30 * (2 ** Math.min(tentativas, 5)));
      await env.DB.prepare(`UPDATE entregas SET delivery_link=COALESCE(?,delivery_link),attempts=?,
        last_error=?,next_attempt_at=?,status=?,updated_at=? WHERE transaction_id=?`)
        .bind(link, tentativas, res.motivo,
          falhado ? null : new Date(Date.now() + esperaMin * 60000).toISOString(),
          falhado ? 'falhado' : 'pendente', agora, e.transaction_id).run();
      if (falhado) {
        await env.DB.prepare(`UPDATE vendas SET delivery_status='falhado' WHERE transaction_id=?`)
          .bind(e.transaction_id).run();
        await env.DB.prepare(
          `INSERT INTO alertas (chave,tipo,transaction_id,detalhe,occurrences,created_at,last_seen_at)
           VALUES (?,?,?,?,1,?,?) ON CONFLICT(chave) DO UPDATE SET occurrences=occurrences+1,
             last_seen_at=excluded.last_seen_at, resolved_at=NULL`
        ).bind('entrega_falhada:' + e.transaction_id, 'entrega_falhada', e.transaction_id,
          res.motivo, agora, agora).run();
      }
      await registarHistoricoEntrega(env, e.transaction_id,
        falhado ? 'falhado' : 'tentativa_falhou', res.motivo);
    }""")
# webhook delivery payload idempotency too
rep("body: JSON.stringify({ to: e.buyer_email, titulo: e.titulo, transaction_id: e.transaction_id, delivery_link: link }),",
    "body: JSON.stringify({ to: e.buyer_email, titulo: e.titulo, transaction_id: e.transaction_id, delivery_link: link, idempotency_key: e.idempotency_key || `entrega-${e.transaction_id}` }),")

# backup inclui historicos (opcionais: obrigatorias continuam slice 0,12)
rep("'contratos_autores', 'autor_contrato_aceites', 'comissoes_pagamentos', 'dropbox_partilhas'];",
    "'contratos_autores', 'autor_contrato_aceites', 'comissoes_pagamentos', 'dropbox_partilhas',\n  'entregas_historico', 'autores_historico'];")

# --- autores: transicoes validadas + historico + notificacao + efeitos suspender/rejeitar ---
rep("""      const mAutor = url.pathname.match(/^\\/admin\\/autores\\/([^/]+)\\/(aprovar|rejeitar|suspender)$/);
      if (request.method === 'POST' && mAutor) {
        const novo = { aprovar: 'aprovado', rejeitar: 'rejeitado', suspender: 'suspenso' }[mAutor[2]];
        const now = new Date().toISOString();
        const upd = await env.DB.prepare(
          'UPDATE autores SET estado = ?, decidido_at = ?, updated_at = ? WHERE id = ?'
        ).bind(novo, now, now, decodeURIComponent(mAutor[1])).run();
        if ((upd.meta?.changes ?? 0) === 0) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        return json({ ok: true, estado: novo });
      }""",
"""      const mAutor = url.pathname.match(/^\\/admin\\/autores\\/([^/]+)\\/(aprovar|rejeitar|suspender|reabrir)$/);
      if (request.method === 'POST' && mAutor) {
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        const novo = { aprovar: 'aprovado', rejeitar: 'rejeitado', suspender: 'suspenso', reabrir: 'pendente' }[mAutor[2]];
        const idAutor = decodeURIComponent(mAutor[1]);
        let bodyA = {}; try { bodyA = await request.json(); } catch { /* opcional */ }
        const autorA = await env.DB.prepare('SELECT id,nome,email,estado FROM autores WHERE id=?').bind(idAutor).first();
        if (!autorA) return json({ ok: false, error: 'autor_nao_encontrado' }, 404);
        if (!(TRANSICOES_AUTOR[autorA.estado] || []).includes(novo)) {
          return json({ ok: false, error: 'transicao_invalida', de: autorA.estado, para: novo }, 409);
        }
        const now = new Date().toISOString();
        const nota = bodyA.nota ? String(bodyA.nota).slice(0, 1000) : null;
        await env.DB.prepare(
          'UPDATE autores SET estado = ?, decidido_at = ?, notas_admin = COALESCE(?, notas_admin), updated_at = ? WHERE id = ?'
        ).bind(novo, now, nota, now, idAutor).run();
        await env.DB.prepare(
          `INSERT INTO autores_historico (autor_id,estado_anterior,estado_novo,nota,ator,criado_em)
           VALUES (?,?,?,?,?,?)`).bind(idAutor, autorA.estado, novo, nota, auth.ator, now).run();
        let tokensRevogados = 0, livrosInativados = 0;
        if (novo === 'suspenso' || novo === 'rejeitado') {
          const rt = await env.DB.prepare(
            'UPDATE autor_tokens SET revogado_at=? WHERE autor_id=? AND revogado_at IS NULL')
            .bind(now, idAutor).run();
          tokensRevogados = rt.meta?.changes ?? 0;
          const rl = await env.DB.prepare(
            "UPDATE livros_autores SET estado='inativo', updated_at=? WHERE autor_id=? AND estado='ativo'")
            .bind(now, idAutor).run();
          livrosInativados = rl.meta?.changes ?? 0;
        }
        if (bodyA.notificar !== false && autorA.email) {
          const msgs = { aprovado: 'A sua candidatura de autor DIVINDADE foi aprovada.',
            rejeitado: 'A sua candidatura de autor DIVINDADE não foi aprovada nesta fase.',
            suspenso: 'A sua conta de autor DIVINDADE foi suspensa. Contacte-nos para mais informações.',
            pendente: 'A sua candidatura de autor DIVINDADE voltou a análise.' };
          await env.DB.prepare(
            `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em)
             VALUES ('autor_decisao',?,?,?,?,?)`
          ).bind(autorA.email, 'DIVINDADE — autores', msgs[novo], idAutor, now).run();
        }
        await auditar(env, auth, 'autor_' + novo, idAutor, request);
        return json({ ok: true, estado: novo, tokens_revogados: tokensRevogados,
          livros_inativados: livrosInativados });
      }
      // Fila de trabalho editorial + checklist de publicacao por submissao
      if (request.method === 'GET' && url.pathname === '/admin/autores/fila') {
        const [aut, sub, com, ent] = await Promise.all([
          env.DB.prepare(`SELECT estado, COUNT(*) n, MIN(created_at) mais_antigo FROM autores GROUP BY estado`).all(),
          env.DB.prepare(`SELECT estado, COUNT(*) n, MIN(created_at) mais_antigo FROM autor_livros_submissoes GROUP BY estado`).all(),
          env.DB.prepare(`SELECT estado, COUNT(*) n, COALESCE(SUM(valor_autor),0) total_autor FROM comissoes GROUP BY estado`).all(),
          env.DB.prepare(`SELECT status, COUNT(*) n FROM entregas GROUP BY status`).all(),
        ]);
        return json({ ok: true, autores: aut.results || [], submissoes: sub.results || [],
          comissoes: com.results || [], entregas: ent.results || [] });
      }
      const mCheck = url.pathname.match(/^\\/admin\\/submissoes\\/([^/]+)\\/checklist$/);
      if (request.method === 'GET' && mCheck) {
        const sub = await env.DB.prepare(
          `SELECT s.*, a.estado AS autor_estado FROM autor_livros_submissoes s
             JOIN autores a ON a.id=s.autor_id WHERE s.id=?`).bind(decodeURIComponent(mCheck[1])).first();
        if (!sub) return json({ ok: false, error: 'submissao_nao_encontrada' }, 404);
        const contratoAtivo = await env.DB.prepare(
          `SELECT versao FROM contratos_autores WHERE estado='ativo' ORDER BY ativado_em DESC LIMIT 1`).first();
        const itens = {
          autor_aprovado: sub.autor_estado === 'aprovado',
          pdf: Boolean(sub.pdf_dropbox_path), capa: Boolean(sub.capa_dropbox_path),
          preco: sub.preco > 0, sku: Boolean(sub.sku), lingua: Boolean(sub.lingua),
          contrato_ativo_existe: Boolean(contratoAtivo),
          contrato_aceite: Boolean(sub.contrato_aceite_at),
          estado_publicavel: sub.estado === 'aprovado',
        };
        const emFalta = Object.entries(itens).filter(([, v]) => !v).map(([k]) => k);
        return json({ ok: true, id: sub.id, estado: sub.estado, itens, em_falta: emFalta,
          pronto_publicar: emFalta.length === 0,
          passos_manuais: ['pagina_loja', 'link_paypal', 'capa_loja'] });
      }""")

# detalhe autor inclui historico
rep("          dropbox: dropbox || { estado: 'desligado', ligado_at: null } });",
"""          dropbox: dropbox || { estado: 'desligado', ligado_at: null },
          historico: ((await env.DB.prepare(
            `SELECT estado_anterior,estado_novo,nota,ator,criado_em FROM autores_historico
              WHERE autor_id=? ORDER BY criado_em DESC LIMIT 50`).bind(id).all()).results || []) });""")

# --- entregas admin: listagem mascarada, reenviar, cancelar, reparar, historico ---
rep("""      if (request.method === 'GET' && url.pathname === '/admin/entregas-pendentes') {""",
"""      if (request.method === 'GET' && url.pathname === '/admin/entregas') {
        const estado = url.searchParams.get('estado');
        const validosE = ['pendente','enviado','falhado','cancelado','sem_ficheiro_mapeado'];
        if (estado && !validosE.includes(estado)) return json({ ok: false, error: 'estado_invalido' }, 400);
        const rows = (await env.DB.prepare(
          `SELECT transaction_id,buyer_email,titulo,status,attempts,reenvios,last_error,
                  created_at,updated_at,sent_at,next_attempt_at FROM entregas
            ${estado ? 'WHERE status=?' : ''} ORDER BY created_at DESC LIMIT 200`
        ).bind(...(estado ? [estado] : [])).all()).results || [];
        // Minimizado: sem email completo, sem link, sem caminho Dropbox.
        return json({ ok: true, entregas: rows.map(r => ({ ...r, buyer_email: mascararEmail(r.buyer_email) })) });
      }
      const mEnt = url.pathname.match(/^\\/admin\\/entregas\\/([^/]+)\\/(reenviar|cancelar|reparar|historico)$/);
      if (mEnt && (request.method === 'POST' || (mEnt[2] === 'historico' && request.method === 'GET'))) {
        const tx = decodeURIComponent(mEnt[1]);
        const ent = await env.DB.prepare('SELECT * FROM entregas WHERE transaction_id=?').bind(tx).first();
        if (!ent) return json({ ok: false, error: 'entrega_nao_encontrada' }, 404);
        if (mEnt[2] === 'historico') {
          const hist = (await env.DB.prepare(
            `SELECT evento,detalhe,ator,criado_em FROM entregas_historico
              WHERE transaction_id=? ORDER BY criado_em ASC LIMIT 100`).bind(tx).all()).results || [];
          return json({ ok: true, transaction_id: tx, status: ent.status, historico: hist });
        }
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        let bodyE = {}; try { bodyE = await request.json(); } catch { /* opcional */ }
        const nowE = new Date().toISOString();
        if (mEnt[2] === 'cancelar') {
          if (ent.status === 'enviado') return json({ ok: false, error: 'ja_enviado_nao_cancela' }, 409);
          await env.DB.prepare(
            `UPDATE entregas SET status='cancelado',cancelado_em=?,next_attempt_at=NULL,updated_at=? WHERE transaction_id=?`
          ).bind(nowE, nowE, tx).run();
          await env.DB.prepare(`UPDATE vendas SET delivery_status='cancelado' WHERE transaction_id=?`).bind(tx).run();
          await registarHistoricoEntrega(env, tx, 'cancelado', bodyE.motivo || null, auth.ator);
          await auditar(env, auth, 'entrega_cancelada', tx, request);
          return json({ ok: true, transaction_id: tx, status: 'cancelado' });
        }
        if (mEnt[2] === 'reparar') {
          const caminho = bodyE.dropbox_path ? String(bodyE.dropbox_path).trim() : '';
          if (!validarCaminhoDropbox(caminho, ['pdf', 'zip'])) {
            return json({ ok: false, error: 'dropbox_path_invalido' }, 400);
          }
          await env.DB.prepare(
            `UPDATE entregas SET dropbox_path=?, titulo=COALESCE(?,titulo),
               status=CASE WHEN status='sem_ficheiro_mapeado' THEN 'pendente' ELSE status END,
               updated_at=? WHERE transaction_id=?`
          ).bind(caminho, bodyE.titulo ? String(bodyE.titulo).slice(0, 200) : null, nowE, tx).run();
          await registarHistoricoEntrega(env, tx, 'reparado', null, auth.ator);
          await auditar(env, auth, 'entrega_reparada', tx, request);
          const depois = await env.DB.prepare('SELECT status FROM entregas WHERE transaction_id=?').bind(tx).first();
          return json({ ok: true, transaction_id: tx, status: depois.status });
        }
        // reenviar: novo ciclo, nova chave de idempotencia
        if (!ent.buyer_email) return json({ ok: false, error: 'sem_email_comprador' }, 422);
        if (!ent.dropbox_path && !ent.delivery_link) return json({ ok: false, error: 'sem_ficheiro_mapeado' }, 422);
        const reenvios = (ent.reenvios || 0) + 1;
        await env.DB.prepare(
          `UPDATE entregas SET status='pendente',attempts=0,reenvios=?,idempotency_key=?,
             last_error=NULL,next_attempt_at=NULL,cancelado_em=NULL,updated_at=? WHERE transaction_id=?`
        ).bind(reenvios, `entrega-${tx}-r${reenvios}`, nowE, tx).run();
        await env.DB.prepare(`UPDATE vendas SET delivery_status='pendente' WHERE transaction_id=?`).bind(tx).run();
        await registarHistoricoEntrega(env, tx, 'reenvio_pedido', null, auth.ator);
        await auditar(env, auth, 'entrega_reenvio', tx, request);
        return json({ ok: true, transaction_id: tx, status: 'pendente', reenvios });
      }
      if (request.method === 'GET' && url.pathname === '/admin/entregas-pendentes') {""")

p.write_text(s)
print("patched", len(s))
