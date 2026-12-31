// DEV — NAO PUBLICADO. Extensao leads HO Consultoria para integrar no Worker
// apos aprovacao expressa. Reutiliza D1 + ADMIN_TOKEN existentes.
// Estados: novo -> contactado -> em_analise -> proposta_enviada -> ganho|perdido
export const ESTADOS = ['novo','contactado','em_analise','proposta_enviada','ganho','perdido'];
export const SERVICOS = ['Diagnóstico Empresarial','Otimização de Custos','Transformação Digital','Consultoria Estratégica','Gestão e Otimização Energética','Outro'];
export function validarLead(b){
  if(!b || typeof b!=='object') return 'corpo_invalido';
  if(b.website) return 'spam'; // honeypot
  if(!b.nome || String(b.nome).trim().length<2) return 'nome_em_falta';
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email||''))) return 'email_invalido';
  if(!SERVICOS.includes(b.servico)) return 'servico_invalido';
  if(b.consentimento!==true) return 'consentimento_em_falta';
  if(String(b.mensagem||'').length>4000) return 'mensagem_longa';
  return null;
}
export const SCHEMA_LEADS = `CREATE TABLE IF NOT EXISTS leads_consultoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT, referencia TEXT UNIQUE NOT NULL,
  nome TEXT NOT NULL, empresa TEXT, email TEXT NOT NULL, telefone TEXT,
  servico TEXT NOT NULL, dimensao_empresa TEXT, mensagem TEXT,
  origem TEXT, estado TEXT NOT NULL DEFAULT 'novo',
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
  proximo_seguimento TEXT);
CREATE TABLE IF NOT EXISTS leads_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id INTEGER NOT NULL,
  estado_anterior TEXT, estado_novo TEXT NOT NULL, nota TEXT, criado_em TEXT NOT NULL);`;
// POST /consultoria/leads (publico, rate-limit + CORS site, como candidaturas)
// GET/PATCH /admin/leads (Bearer ADMIN_TOKEN): lista, muda estado, historico,
// lembrete proximo_seguimento. Confirmacao cliente + notificacao responsavel:
// via fila Muse Mail (Worker nao chama Muse Mail diretamente) — pendente config.
