      // ---- P0 DEV: tokens por papel (so admin principal cria/revoga) ----
      if (request.method === 'POST' && url.pathname === '/admin/tokens') {
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        if (!PAPEIS_ADMIN.includes(b.papel) || b.papel === 'admin') return json({ ok: false, error: 'papel_invalido' }, 400);
        const empresas = Array.isArray(b.empresas) ? b.empresas.filter(e => EMPRESAS_LEADS.includes(e)) : [];
        if (!empresas.length) return json({ ok: false, error: 'empresas_em_falta' }, 400);
        const dias = Math.min(365, Math.max(1, Number(b.dias) || 90));
        const token = gerarSegredoAleatorio('ho_');
        const id = crypto.randomUUID();
        const agora = new Date();
        await env.DB.prepare(
          `INSERT INTO admin_tokens (id,ator,papel,empresas_json,token_hash,criado_em,expira_at)
           VALUES (?,?,?,?,?,?,?)`
        ).bind(id, String(b.ator || b.papel).slice(0, 80), b.papel, JSON.stringify(empresas),
          await sha256Hex(token), agora.toISOString(),
          new Date(agora.getTime() + dias * 86400000).toISOString()).run();
        await auditar(env, auth, 'token_criado', id, request);
        // Token em claro so nesta resposta; na BD fica apenas o hash.
        return json({ ok: true, id, papel: b.papel, empresas, token, expira_em_dias: dias }, 201);
      }
      const mRevogar = url.pathname.match(/^\/admin\/tokens\/([^/]+)\/revogar$/);
      if (request.method === 'POST' && mRevogar) {
        const upd = await env.DB.prepare(
          `UPDATE admin_tokens SET revogado_at=? WHERE id=? AND revogado_at IS NULL`
        ).bind(new Date().toISOString(), decodeURIComponent(mRevogar[1])).run();
        if (!(upd.meta?.changes > 0)) return json({ ok: false, error: 'token_nao_encontrado' }, 404);
        await auditar(env, auth, 'token_revogado', decodeURIComponent(mRevogar[1]), request);
        return json({ ok: true, revogado: true });
      }

      // ---- P0 DEV: CRM leads (ambito por empresa) ----
      if (request.method === 'GET' && url.pathname === '/admin/leads') {
        const empresa = url.searchParams.get('empresa') || '';
        const estado = url.searchParams.get('estado') || '';
        const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
        const formato = url.searchParams.get('formato') || 'json';
        if (empresa && !EMPRESAS_LEADS.includes(empresa)) return json({ ok: false, error: 'empresa_invalida' }, 400);
        if (empresa && !podeEmpresa(auth, empresa)) return json({ ok: false, error: 'sem_acesso_empresa' }, 403);
        if (estado && !ESTADOS_LEADS.includes(estado)) return json({ ok: false, error: 'estado_invalido' }, 400);
        if (!['json', 'csv'].includes(formato)) return json({ ok: false, error: 'formato_invalido' }, 400);
        const permitidas = auth.empresas.includes('*') ? EMPRESAS_LEADS : auth.empresas;
        const where = [`empresa IN (${permitidas.map(() => '?').join(',')})`];
        const binds = [...permitidas];
        if (empresa) { where.push('empresa=?'); binds.push(empresa); }
        if (estado) { where.push('estado=?'); binds.push(estado); }
        if (q) { where.push('(referencia LIKE ? OR nome LIKE ? OR email LIKE ? OR servico LIKE ?)');
          binds.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
        const rows = (await env.DB.prepare(
          `SELECT id,referencia,empresa,nome,empresa_cliente,email,telefone,servico,dimensao_empresa,
                  mensagem,origem,estado,responsavel,proximo_seguimento,criado_em,atualizado_em
           FROM leads WHERE ${where.join(' AND ')} ORDER BY criado_em DESC LIMIT 500`
        ).bind(...binds).all()).results || [];
        await auditar(env, auth, 'leads_listados', empresa || 'todas_permitidas', request);
        if (formato === 'csv') {
          const cols = ['referencia', 'empresa', 'nome', 'empresa_cliente', 'email', 'telefone',
            'servico', 'estado', 'responsavel', 'proximo_seguimento', 'criado_em'];
          const csv = [cols.join(';'), ...rows.map(r => cols.map(c => escaparCsv(r[c])).join(';'))].join('\n');
          return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="leads-ho.csv"', ...CABECALHOS_SEGURANCA } });
        }
        return json({ ok: true, papel: auth.papel, empresas_permitidas: permitidas, leads: rows });
      }
      const mLead = url.pathname.match(/^\/admin\/leads\/(\d+)$/);
      if (request.method === 'PATCH' && mLead) {
        if (auth.papel === 'leitura') return json({ ok: false, error: 'papel_sem_escrita' }, 403);
        const lead = await env.DB.prepare('SELECT * FROM leads WHERE id=?').bind(Number(mLead[1])).first();
        if (!lead) return json({ ok: false, error: 'lead_nao_encontrado' }, 404);
        if (!podeEmpresa(auth, lead.empresa)) return json({ ok: false, error: 'sem_acesso_empresa' }, 403);
        let b = {}; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const novoEstado = b.estado || lead.estado;
        if (!transicaoLeadValida(lead.estado, novoEstado)) return json({ ok: false, error: 'transicao_invalida', de: lead.estado, para: novoEstado }, 400);
        const agoraIso = new Date().toISOString();
        await env.DB.prepare(
          `UPDATE leads SET estado=?,responsavel=COALESCE(?,responsavel),
            proximo_seguimento=COALESCE(?,proximo_seguimento),atualizado_em=? WHERE id=?`
        ).bind(novoEstado, b.responsavel ? String(b.responsavel).slice(0, 80) : null,
          b.proximo_seguimento || null, agoraIso, lead.id).run();
        await env.DB.prepare(
          `INSERT INTO leads_historico (lead_id,estado_anterior,estado_novo,nota,autor,criado_em) VALUES (?,?,?,?,?,?)`
        ).bind(lead.id, lead.estado, novoEstado, String(b.nota || '').slice(0, 1000) || null, auth.ator, agoraIso).run();
        await auditar(env, auth, 'lead_atualizado', lead.referencia, request);
        return json({ ok: true, referencia: lead.referencia, estado: novoEstado });
      }

      // ---- P0 DEV: backup exportar/verificar (restauro destrutivo nao automatico) ----
      if (request.method === 'GET' && url.pathname === '/admin/backup') {
        const backup = await exportarBackup(env);
        await auditar(env, auth, 'backup_exportado', backup.checksum_sha256, request);
        return new Response(JSON.stringify(backup), { headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': 'attachment; filename="backup-ho-grupo.json"', ...CABECALHOS_SEGURANCA } });
      }
      if (request.method === 'POST' && url.pathname === '/admin/backup/verificar') {
        let b = null; try { b = await request.json(); } catch { return json({ ok: false, error: 'json_invalido' }, 400); }
        const v = await verificarBackup(b);
        await auditar(env, auth, 'backup_verificado', v.ok ? 'ok' : v.erro, request);
        return json({ ok: v.ok, ...v }, v.ok ? 200 : 400);
      }

      // ---- P0 DEV: processar outbox/entregas manualmente (admin/editorial) ----
      if (request.method === 'POST' && url.pathname === '/admin/entregas/processar') {
        const r = await processarEntregasAutomaticas(env);
        await auditar(env, auth, 'entregas_processadas', JSON.stringify(r), request);
        return json({ ok: true, ...r });
      }
      if (request.method === 'POST' && url.pathname === '/admin/notificacoes/processar') {
        const r = await processarNotificacoes(env);
        await auditar(env, auth, 'notificacoes_processadas', JSON.stringify(r), request);
        return json({ ok: true, ...r });
      }

