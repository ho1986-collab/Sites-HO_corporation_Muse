    // ---- P0 DEV: registo central de leads (CRM) ----
    if (url.pathname === '/leads' && (request.method === 'OPTIONS' || request.method === 'POST')) {
      const cors = cabecalhosCors(request);
      const jsonCors = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
        status, headers: { 'content-type': 'application/json; charset=utf-8',
          ...CABECALHOS_SEGURANCA, ...cors, ...extra } });
      if (request.method === 'OPTIONS') {
        if (!cors['access-control-allow-origin']) return jsonCors({ ok: false, error: 'origem_nao_permitida' }, 403);
        return new Response(null, { status: 204, headers: { ...CABECALHOS_SEGURANCA, ...cors } });
      }
      if (env.LEADS_ATIVOS !== 'true') return jsonCors({ ok: false, error: 'leads_fechados' }, 503);
      if (!env.DB) return jsonCors({ ok: false, error: 'sem_binding_db' }, 500);
      const raw = await request.text();
      if (raw.length > 20000) return jsonCors({ ok: false, error: 'pedido_demasiado_grande' }, 413);
      let b = null;
      try { b = JSON.parse(raw); } catch { return jsonCors({ ok: false, error: 'json_invalido' }, 400); }
      const erro = validarLead(b);
      if (erro === 'spam') return jsonCors({ ok: true, registado: false });
      if (erro) return jsonCors({ ok: false, error: erro }, 400);
      await ensureSchema(env.DB);
      const agora = new Date(); const agoraIso = agora.toISOString();
      const ip = request.headers.get('cf-connecting-ip') || 'sem-ip';
      const okIp = await consumirRate(env.DB, await chaveRate(env, 'lead-ip', ip), janelaRate(agora, 'hora'), 5, agoraIso);
      const okEmail = await consumirRate(env.DB, await chaveRate(env, 'lead-email', String(b.email).toLowerCase()), janelaRate(agora, 'dia'), 3, agoraIso);
      if (!okIp || !okEmail) return jsonCors({ ok: false, error: 'limite_excedido' }, 429);
      const referencia = 'HO-' + agoraIso.slice(0, 10).replace(/-/g, '') + '-' +
        crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      const ins = await env.DB.prepare(
        `INSERT INTO leads (referencia,empresa,nome,empresa_cliente,email,telefone,servico,
          dimensao_empresa,mensagem,origem,estado,consentimento_em,criado_em,atualizado_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,'novo',?,?,?)`
      ).bind(referencia, b.empresa, String(b.nome).trim(), b.empresa_cliente || null,
        String(b.email).trim().toLowerCase(), b.telefone || null, b.servico || null,
        b.dimensao_empresa || null, b.mensagem || null, String(b.origem || 'site').slice(0, 80),
        agoraIso, agoraIso, agoraIso).run();
      const leadId = ins.meta?.last_row_id ?? null;
      await env.DB.prepare(
        `INSERT INTO leads_historico (lead_id,estado_anterior,estado_novo,nota,autor,criado_em)
         VALUES (?,NULL,'novo','Pedido registado no site','sistema',?)`).bind(leadId, agoraIso).run();
      // Confirmacao ao cliente + aviso interno ficam na outbox; envio so
      // acontece com fornecedor configurado (nunca fingir "enviado").
      await env.DB.prepare(
        `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em) VALUES (?,?,?,?,?,?)`
      ).bind('lead_confirmacao_cliente', String(b.email).trim().toLowerCase(),
        `HO Corporation — pedido recebido (${referencia})`,
        `Obrigado, ${String(b.nome).trim()}. Recebemos o seu pedido para ${b.empresa}. Referencia: ${referencia}. Entraremos em contacto.`,
        referencia, agoraIso).run();
      if (env.LEADS_NOTIFY_EMAIL) {
        await env.DB.prepare(
          `INSERT INTO notificacoes (tipo,destinatario,assunto,mensagem,referencia,criado_em) VALUES (?,?,?,?,?,?)`
        ).bind('lead_aviso_interno', env.LEADS_NOTIFY_EMAIL,
          `Novo lead ${b.empresa} (${referencia})`,
          `Nome: ${String(b.nome).trim()}\nEmpresa cliente: ${b.empresa_cliente || '-'}\nServico: ${b.servico || '-'}\nMensagem: ${b.mensagem || '-'}`,
          referencia, agoraIso).run();
      }
      if (ctx?.waitUntil) ctx.waitUntil(processarNotificacoes(env).catch(() => {}));
      return jsonCors({ ok: true, registado: true, referencia, estado: 'novo' }, 201);
    }

