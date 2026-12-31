#!/usr/bin/env node
/**
 * validar-catalogo.mjs — P1 dev DIVINDADE (validação local, sem rede)
 *
 * Lê as duas fontes de verdade locais e valida coerência interna/cruzada
 * das 34 variantes. NÃO abre PayPal, NÃO cria links Dropbox, NÃO usa
 * segredos, NÃO publica nada.
 *
 * Saída (JSON + MD) mascarada:
 *   - links PayPal nunca completos (só últimos 4 caracteres do ID);
 *   - caminhos Dropbox nunca completos (só nome base do ficheiro);
 *   - links de partilha Dropbox nunca reproduzidos (só contagens/estado).
 *
 * Uso:
 *   node validar-catalogo.mjs [--fonte <json>] [--entregas <json>]
 *                             [--out-dir <dir>] [--esperado 34]
 * Código de saída: 0 sem erros (avisos permitidos), 1 com erros,
 *                  2 falha de leitura/argumentos.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
function argValue(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const HOME = homedir();
const FONTE = resolve(argValue("--fonte",
  join(HOME, "workspace/goals/automatiza-o-das-vendas-divindade/files/catalogo-fonte-verdade.json")));
const ENTREGAS = resolve(argValue("--entregas",
  join(HOME, "workspace/goals/automatiza-o-das-vendas-divindade/files/catalogo-entregas.json")));
const OUT_DIR = resolve(argValue("--out-dir",
  fileURLToPath(new URL(".", import.meta.url))));
const ESPERADO = Number(argValue("--esperado", "34"));

const LINGUAS = new Set(["PT", "DE", "ES", "FR", "IT", "EN", "TODAS"]);
const TIPOS = new Set(["História infantil", "Livro de colorir", "Pack digital"]);
const PAYPAL_RE = /^https:\/\/www\.paypal\.com\/ncp\/payment\/([A-Z0-9]{10,20})$/;
const EPS = 0.005; // meio cêntimo

const erros = [];
const avisos = [];
const erro = (codigo, sku, detalhe) => erros.push({ codigo, sku: sku ?? null, detalhe });
const aviso = (codigo, sku, detalhe) => avisos.push({ codigo, sku: sku ?? null, detalhe });

/** Remove qualquer URL/caminho completo de texto livre antes de o emitir. */
function sanitizar(texto) {
  if (typeof texto !== "string") return texto;
  return texto
    .replace(/https?:\/\/\S+/g, "[url-omitido]")
    .replace(/(?:\/[^\s/]+){2,}\/?/g, "[caminho-omitido]");
}
const mascaraPaypal = (id) => (id ? `…${id.slice(-4)}` : null);
const normLingua = (l) => (typeof l === "string" ? l.trim().toUpperCase() : l);
const dinheiro = (n) => Math.round(n * 100) / 100;

function lerJson(path, rotulo) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.error(`FALHA leitura ${rotulo}: ${e.message}`);
    process.exit(2);
  }
}

const fonte = lerJson(FONTE, "catalogo-fonte-verdade.json");
const entregas = lerJson(ENTREGAS, "catalogo-entregas.json");
const variantes = Array.isArray(fonte.variantes) ? fonte.variantes : [];
const entregasVar = Array.isArray(entregas.variantes) ? entregas.variantes : [];

/* ---------- contagens globais ---------- */
if (variantes.length !== ESPERADO)
  erro("TOTAL_FONTE", null, `fonte-verdade tem ${variantes.length} variantes, esperado ${ESPERADO}`);
if (entregasVar.length !== ESPERADO)
  erro("TOTAL_ENTREGAS", null, `entregas tem ${entregasVar.length} variantes, esperado ${ESPERADO}`);
if (fonte.total_variantes !== variantes.length)
  erro("TOTAL_DECLARADO_FONTE", null,
    `total_variantes declarado=${fonte.total_variantes} != variantes=${variantes.length}`);
if (entregas.total_variantes !== entregasVar.length)
  erro("TOTAL_DECLARADO_ENTREGAS", null,
    `total_variantes declarado=${entregas.total_variantes} != variantes=${entregasVar.length}`);
if (fonte.moeda !== "EUR")
  aviso("MOEDA", null, `moeda declarada na fonte: ${sanitizar(String(fonte.moeda))} (esperado EUR)`);

/* ---------- unicidade SKU / PayPal / caminhos ---------- */
function duplicados(valores) {
  const vistos = new Map();
  for (const v of valores) if (v != null) vistos.set(v, (vistos.get(v) ?? 0) + 1);
  return [...vistos.entries()].filter(([, n]) => n > 1).map(([v]) => v);
}
for (const sku of duplicados(variantes.map((v) => v.sku)))
  erro("SKU_DUPLICADO", sku, "SKU repetido na fonte-verdade");
const paypalIds = variantes.map((v) => PAYPAL_RE.exec(v.paypal ?? "")?.[1] ?? null);
for (const id of duplicados(paypalIds))
  erro("PAYPAL_ID_DUPLICADO", null, `ID PayPal repetido (…${id.slice(-4)})`);
const caminhosFonte = variantes.flatMap((v) => v.dropbox_paths ?? []);
for (const p of duplicados(caminhosFonte))
  erro("CAMINHO_DUPLICADO_FONTE", null, `caminho de entrega repetido: ${basename(p)}`);
const caminhosEntregas = entregasVar.flatMap((v) => v.dropbox_paths ?? []);
for (const p of duplicados(caminhosEntregas))
  erro("CAMINHO_DUPLICADO_ENTREGAS", null, `caminho de entrega repetido: ${basename(p)}`);

/* Índice entregas por caminho exacto (entregas não tem SKU: o caminho é a chave). */
const entregaPorCaminho = new Map();
for (const e of entregasVar)
  for (const p of e.dropbox_paths ?? []) entregaPorCaminho.set(p, e);

/* ---------- validação por variante ---------- */
const linhas = [];
const porLingua = {};
const porTipo = {};
let packs = 0, comLink = 0, linkPublico = 0, linkNoOne = 0, semLink = 0;
let precosComparados = 0, precosCoerentes = 0;

variantes.forEach((v, idx) => {
  const sku = typeof v.sku === "string" && v.sku.trim() ? v.sku.trim() : null;
  if (!sku) erro("SKU_EM_FALTA", null, `variante #${idx + 1} sem SKU`);
  if (!v.produto?.trim()) erro("PRODUTO_EM_FALTA", sku, "produto em falta/vazio");

  const lingua = normLingua(v.lingua);
  if (!LINGUAS.has(lingua)) erro("LINGUA_INVALIDA", sku, `língua inesperada: ${sanitizar(String(v.lingua))}`);
  else porLingua[lingua] = (porLingua[lingua] ?? 0) + 1;
  if (!TIPOS.has(v.tipo)) erro("TIPO_INVALIDO", sku, `tipo inesperado: ${sanitizar(String(v.tipo))}`);
  else porTipo[v.tipo] = (porTipo[v.tipo] ?? 0) + 1;
  const ehPack = v.tipo === "Pack digital";
  if (ehPack) packs++;

  // SKU deve terminar na língua declarada (convenção do catálogo).
  if (sku && lingua && !sku.endsWith(`-${lingua}`))
    aviso("SKU_LINGUA", sku, `SKU não termina em -${lingua}`);

  // Preço
  const preco = v.preco_total_eur;
  if (typeof preco !== "number" || !Number.isFinite(preco) || preco <= 0)
    erro("PRECO_INVALIDO", sku, `preco_total_eur inválido: ${preco}`);
  else if (Math.abs(preco - dinheiro(preco)) > EPS)
    aviso("PRECO_CASAS_DECIMAIS", sku, `preço com mais de 2 casas decimais: ${preco}`);
  if (typeof v.preco_base_eur === "number") {
    // Nota conhecida: base + 6% IVA ≈ total (Pack PT). Só coerência aritmética.
    const comIva = dinheiro(v.preco_base_eur * 1.06);
    if (Math.abs(comIva - preco) > 0.01)
      aviso("PRECO_BASE_IVA", sku, `base ${v.preco_base_eur} +6% = ${comIva} != total ${preco}`);
  }

  // PayPal: formato + ID
  const id = paypalIds[idx];
  if (!id) erro("PAYPAL_FORMATO", sku, "link PayPal fora do formato https://www.paypal.com/ncp/payment/<id>");
  else if (id.length !== 13)
    aviso("PAYPAL_ID_COMPRIMENTO", sku, `ID PayPal com ${id.length} caracteres (restantes: 13)`);

  // Ficheiro/caminho de entrega
  const paths = Array.isArray(v.dropbox_paths) ? v.dropbox_paths : [];
  if (!v.ficheiro_entrega?.trim()) erro("FICHEIRO_EM_FALTA", sku, "ficheiro_entrega em falta");
  if (paths.length === 0) erro("CAMINHO_EM_FALTA", sku, "sem dropbox_paths");
  if (paths.length > 1) aviso("VARIOS_CAMINHOS", sku, `${paths.length} caminhos de entrega`);
  const base = paths[0] ? basename(paths[0]) : null;
  if (base && v.ficheiro_entrega && base !== v.ficheiro_entrega)
    erro("FICHEIRO_NAO_BATE_CAMINHO", sku,
      `ficheiro_entrega "${v.ficheiro_entrega}" != nome base do caminho "${base}"`);
  const ext = base?.match(/\.(pdf|zip)$/i)?.[1]?.toLowerCase() ?? null;
  if (base && !ext) erro("EXTENSAO_INESPERADA", sku, `extensão inesperada: ${base}`);
  if (ehPack && ext && ext !== "zip") erro("PACK_NAO_ZIP", sku, `pack entrega .${ext}, esperado .zip`);
  if (!ehPack && ext && ext !== "pdf") erro("INDIVIDUAL_NAO_PDF", sku, `variante individual entrega .${ext}, esperado .pdf`);
  if (base && /\.pdf\.pdf$/i.test(base)) aviso("DUPLA_EXTENSAO", sku, `nome com dupla extensão: ${base}`);
  if (base && / \.(pdf|zip)$/i.test(base)) aviso("ESPACO_ANTES_EXTENSAO", sku, `espaço antes da extensão: ${base}`);
  if (base && / {2,}/.test(base)) aviso("ESPACO_DUPLO_NOME", sku, `espaço duplo no nome: ${base}`);

  // Conteúdo dos packs
  const conteudo = Array.isArray(v.ficheiros_conteudo) ? v.ficheiros_conteudo : [];
  if (ehPack && conteudo.length === 0) erro("PACK_SEM_CONTEUDO", sku, "pack sem ficheiros_conteudo");
  if (!ehPack && conteudo.length > 0)
    aviso("INDIVIDUAL_COM_CONTEUDO", sku, `variante individual com ${conteudo.length} ficheiros_conteudo`);
  for (const dup of duplicados(conteudo))
    erro("CONTEUDO_DUPLICADO", sku, `ficheiro repetido no conteúdo do pack: ${dup}`);
  // Soma de referência: livros de colorir individuais a 6,35 €.
  if (ehPack && conteudo.length && typeof preco === "number") {
    const soma = dinheiro(conteudo.length * 6.35);
    if (Math.abs(soma - preco) > 0.02)
      aviso("PACK_PRECO_VS_CONTEUDO", sku,
        `${conteudo.length} ficheiros × 6,35 € = ${soma} € != preço ${preco} €`);
    else if (Math.abs(soma - preco) > EPS)
      aviso("PACK_PRECO_ARREDONDAMENTO", sku,
        `${conteudo.length} ficheiros × 6,35 € = ${soma} €, preço ${preco} € (dif. ${dinheiro(preco - soma)} €)`);
  }

  // Notas: ambiguidade conhecida / duplicados — nunca reproduzir a nota crua
  // (pode conter caminhos); só assinalar a categoria.
  const nota = typeof v.nota_entrega === "string" ? v.nota_entrega : "";
  if (/amb[ií]guo/i.test(nota))
    aviso("AMBIGUIDADE_ENTREGA", sku, "nota assinala ficheiro de entrega ambíguo — Hugo confirmar final");
  if (/duplicado/i.test(nota))
    aviso("DUPLICADO_CONHECIDO", sku, "nota assinala duplicado conhecido no Dropbox");
  if (sku === "HISTORIAS-DE-JUBATUS-1-PT" && !/amb[ií]guo/i.test(nota))
    aviso("AMBIGUIDADE_1A_HISTORIA_PT", sku,
      "ambiguidade conhecida da 1ª História PT não assinalada na nota_entrega");

  /* Cruzamento com entregas (por caminho exacto) */
  const e = paths[0] ? entregaPorCaminho.get(paths[0]) : undefined;
  let estadoLink = "sem_correspondencia";
  if (!e) {
    erro("SEM_CORRESPONDENCIA_ENTREGAS", sku, "caminho não encontrado em catalogo-entregas.json");
  } else {
    if (typeof e.preco_eur === "number" && typeof preco === "number") {
      precosComparados++;
      if (Math.abs(e.preco_eur - preco) <= EPS) precosCoerentes++;
      else erro("PRECO_DIVERGENTE_ENTRE_FONTES", sku,
        `fonte ${preco} € != entregas ${e.preco_eur} €`);
    } else aviso("PRECO_NAO_COMPARAVEL", sku, "preço em falta numa das fontes");
    const linguaE = normLingua(e.lingua);
    if (linguaE !== lingua)
      erro("LINGUA_DIVERGENTE_ENTRE_FONTES", sku, `fonte ${lingua} != entregas ${linguaE}`);
    if (e.lingua !== lingua && linguaE === lingua)
      aviso("LINGUA_FORMATO_ENTRE_FONTES", sku,
        `língua igual mas grafia difere entre fontes ("${sanitizar(String(e.lingua))}" vs "${lingua}")`);
    if (ehPack && Array.isArray(e.conteudo_pdfs)) {
      const basesE = e.conteudo_pdfs.map((p) => basename(p)).sort();
      const basesF = [...conteudo].sort();
      if (JSON.stringify(basesE) !== JSON.stringify(basesF))
        erro("CONTEUDO_PACK_DIVERGENTE", sku,
          `conteúdo do pack difere entre fontes (fonte ${basesF.length} vs entregas ${basesE.length} ficheiros)`);
    }
    if (typeof e.nota === "string" && /amb[ií]guo/i.test(e.nota) && !/amb[ií]guo/i.test(nota))
      aviso("AMBIGUIDADE_SO_ENTREGAS", sku, "ambiguidade assinalada só em entregas, não na fonte");
    // Estado do link de partilha (sem reproduzir o URL)
    if (typeof e.dropbox_link === "string" && e.dropbox_link) {
      comLink++;
      if (e.dropbox_link_audience === "public") { linkPublico++; estadoLink = "publico"; }
      else if (e.dropbox_link_audience === "no_one") { linkNoOne++; estadoLink = "no_one"; }
      else { estadoLink = "audiencia_desconhecida";
        aviso("LINK_AUDIENCIA_DESCONHECIDA", sku, "link existe mas audiência não é public/no_one"); }
    } else { semLink++; estadoLink = "sem_link"; }
  }

  linhas.push({
    sku, produto: v.produto ?? null, tipo: v.tipo ?? null, lingua,
    preco_total_eur: typeof preco === "number" ? preco : null,
    paypal_id_mascarado: mascaraPaypal(id),
    ficheiro_entrega: v.ficheiro_entrega ?? null,
    n_caminhos: paths.length,
    n_conteudo_pack: ehPack ? conteudo.length : null,
    link_partilha: estadoLink,
  });
});

/* Caminhos em entregas sem variante na fonte (órfãos) */
const setFonte = new Set(caminhosFonte);
for (const p of caminhosEntregas)
  if (!setFonte.has(p))
    erro("CAMINHO_ORFAO_ENTREGAS", null, `caminho em entregas sem variante na fonte: ${basename(p)}`);

/* Coerência do bloco links_dropbox declarado em entregas */
const decl = entregas.links_dropbox ?? {};
const declarado = { com_link: decl.com_link, publicos: decl.publicos,
  privados_no_one: decl.privados_no_one, sem_link: decl.sem_link };
const contado = { com_link: comLink, publicos: linkPublico,
  privados_no_one: linkNoOne, sem_link: semLink };
for (const k of Object.keys(contado))
  if (typeof declarado[k] === "number" && declarado[k] !== contado[k])
    erro("LINKS_DECLARADOS_DIVERGEM", null,
      `links_dropbox.${k} declarado=${declarado[k]} != contado=${contado[k]}`);
if (Array.isArray(entregas.faltas_e_duvidas)) {
  const texto = entregas.faltas_e_duvidas.join(" ");
  if (/Anyone-with-link ainda por criar para todos exceto/i.test(texto) && linkPublico > 1)
    aviso("NOTA_LINKS_DESATUALIZADA", null,
      `faltas_e_duvidas diz links Anyone por criar exceto 1, mas há ${linkPublico} públicos contados — nota desatualizada`);
}

/* ---------- evidência ---------- */
const resultado = {
  gerado: new Date().toISOString(),
  ambito: "validação local sem rede; sem abrir PayPal; sem criar links Dropbox",
  fontes: ["catalogo-fonte-verdade.json", "catalogo-entregas.json"],
  contagens: {
    variantes_fonte: variantes.length,
    variantes_entregas: entregasVar.length,
    esperado: ESPERADO,
    sku_unicos: new Set(variantes.map((v) => v.sku)).size,
    paypal_ids_unicos: new Set(paypalIds.filter(Boolean)).size,
    paypal_formato_ok: paypalIds.filter(Boolean).length,
    caminhos_entrega_fonte: caminhosFonte.length,
    caminhos_entrega_unicos: new Set(caminhosFonte).size,
    precos_comparados_entre_fontes: precosComparados,
    precos_coerentes_entre_fontes: precosCoerentes,
    por_lingua: porLingua,
    por_tipo: porTipo,
    packs,
    individuais: variantes.length - packs,
    links_partilha: { ...contado, utilizaveis_publicos: linkPublico,
      conhecidos_nao_publicos: linkNoOne, em_falta_ou_nao_publicos: variantes.length - linkPublico },
  },
  erros, avisos,
  variantes: linhas,
  veredicto: erros.length === 0 ? "SEM_ERROS" : "COM_ERROS",
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "evidencia-validacao.json"),
  JSON.stringify(resultado, null, 2) + "\n");

const eur = (n) => (n == null ? "—" : `${n.toFixed(2).replace(".", ",")} €`);
const md = [
  "# Evidência de validação do catálogo DIVINDADE (P1 dev)",
  "",
  `- Gerado: ${resultado.gerado}`,
  "- Âmbito: validação local sem rede; sem abrir PayPal; sem criar links Dropbox; sem segredos.",
  "- Mascaramento: IDs PayPal só últimos 4; caminhos Dropbox só nome base; links de partilha nunca reproduzidos.",
  `- Veredicto: **${resultado.veredicto}** (${erros.length} erros, ${avisos.length} avisos)`,
  "",
  "## Contagens",
  "",
  `- Variantes: fonte ${variantes.length} / entregas ${entregasVar.length} (esperado ${ESPERADO})`,
  `- SKU únicos: ${resultado.contagens.sku_unicos}; IDs PayPal únicos e formato OK: ${resultado.contagens.paypal_ids_unicos}`,
  `- Caminhos de entrega: ${caminhosFonte.length} (${resultado.contagens.caminhos_entrega_unicos} únicos)`,
  `- Preços comparados entre fontes: ${precosComparados}, coerentes: ${precosCoerentes}`,
  `- Por língua: ${Object.entries(porLingua).map(([k, n]) => `${k} ${n}`).join(" · ")}`,
  `- Por tipo: ${Object.entries(porTipo).map(([k, n]) => `${k} ${n}`).join(" · ")} (packs ${packs}, individuais ${variantes.length - packs})`,
  `- Links de partilha: conhecidos ${comLink}/${variantes.length} (públicos ${linkPublico}, no_one ${linkNoOne}), sem link ${semLink}`,
  "",
  "## Erros",
  "",
  ...(erros.length ? erros.map((e) => `- [${e.codigo}] ${e.sku ?? "—"}: ${e.detalhe}`) : ["- (nenhum)"]),
  "",
  "## Avisos",
  "",
  ...(avisos.length ? avisos.map((a) => `- [${a.codigo}] ${a.sku ?? "—"}: ${a.detalhe}`) : ["- (nenhum)"]),
  "",
  "## Variantes (mascarado)",
  "",
  "| SKU | Língua | Tipo | Preço | PayPal | Ficheiro | Link partilha |",
  "|---|---|---|---:|---|---|---|",
  ...linhas.map((l) =>
    `| ${l.sku} | ${l.lingua} | ${l.tipo} | ${eur(l.preco_total_eur)} | ${l.paypal_id_mascarado ?? "—"} | ${l.ficheiro_entrega ?? "—"} | ${l.link_partilha} |`),
  "",
].join("\n");
writeFileSync(join(OUT_DIR, "evidencia-validacao.md"), md);

console.log(`variantes fonte=${variantes.length} entregas=${entregasVar.length} esperado=${ESPERADO}`);
console.log(`sku_unicos=${resultado.contagens.sku_unicos} paypal_ok=${resultado.contagens.paypal_formato_ok} paypal_unicos=${resultado.contagens.paypal_ids_unicos}`);
console.log(`precos comparados=${precosComparados} coerentes=${precosCoerentes} packs=${packs}`);
console.log(`links conhecidos=${comLink} publicos=${linkPublico} no_one=${linkNoOne} sem_link=${semLink}`);
console.log(`erros=${erros.length} avisos=${avisos.length} veredicto=${resultado.veredicto}`);
for (const e of erros) console.log(`ERRO [${e.codigo}] ${e.sku ?? "-"}: ${e.detalhe}`);
for (const a of avisos) console.log(`AVISO [${a.codigo}] ${a.sku ?? "-"}: ${a.detalhe}`);
console.log(`evidencia: ${join(OUT_DIR, "evidencia-validacao.json")} + .md`);
process.exit(erros.length ? 1 : 0);
