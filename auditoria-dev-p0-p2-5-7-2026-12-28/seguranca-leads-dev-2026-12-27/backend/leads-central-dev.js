// DEV NAO PUBLICADO - leads central Grupo HO + seguranca admin
export const EMPRESAS=['consultoria','energia','corporation','divindade'];
export const ESTADOS=['novo','contactado','em_analise','proposta_enviada','ganho','perdido'];
export const PAPEIS={admin:['*'],comercial_consultoria:['consultoria'],comercial_energia:['energia'],editorial_divindade:['divindade']};
export function podeAceder(papel,empresa){const a=PAPEIS[papel]||[];return a.includes('*')||a.includes(empresa)}
export function validarLead(b){
 if(!b||typeof b!=='object')return'corpo_invalido';
 if(b.website)return'spam';
 if(!EMPRESAS.includes(b.empresa))return'empresa_invalida';
 if(String(b.nome||'').trim().length<2)return'nome_em_falta';
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.email||'')))return'email_invalido';
 if(b.consentimento!==true)return'consentimento_em_falta';
 if(String(b.mensagem||'').length>4000)return'mensagem_longa';
 return null}
export function transicaoValida(de,para){
 if(de===para)return true;
 const ordem={novo:0,contactado:1,em_analise:2,proposta_enviada:3,ganho:4,perdido:4};
 return ESTADOS.includes(para)&&ordem[para]>=ordem[de]}
export const SCHEMA=`CREATE TABLE IF NOT EXISTS leads(
 id INTEGER PRIMARY KEY AUTOINCREMENT,referencia TEXT UNIQUE NOT NULL,empresa TEXT NOT NULL,
 nome TEXT NOT NULL,empresa_cliente TEXT,email TEXT NOT NULL,telefone TEXT,servico TEXT,
 mensagem TEXT,origem TEXT,estado TEXT NOT NULL DEFAULT 'novo',responsavel TEXT,
 criado_em TEXT NOT NULL,atualizado_em TEXT NOT NULL,proximo_seguimento TEXT,
 consentimento_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS leads_historico(id INTEGER PRIMARY KEY AUTOINCREMENT,lead_id INTEGER NOT NULL,
 estado_anterior TEXT,estado_novo TEXT NOT NULL,nota TEXT,autor TEXT,criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,ator TEXT,acao TEXT NOT NULL,
 alvo TEXT,ip_hash TEXT,criado_em TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_leads_empresa_estado ON leads(empresa,estado);
CREATE INDEX IF NOT EXISTS idx_leads_seguimento ON leads(proximo_seguimento);`;
// Endpoints dev: POST /leads (rate-limit 5/h IP,3/dia email,honeypot,CORS)
// GET/PATCH /admin/leads Bearer token por papel, audit log, CSV sem dados extra
// Login: rate-limit 5/15min, token hash, expira, revogavel. Sem segredos no codigo.
