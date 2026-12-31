/**
 * Simulador HO Energia — análise Uni-Fatura + comparação de comercializadoras.
 * Desenvolvimento local (2026-12-29), NÃO publicado.
 *
 * Preços reais são introduzidos/validados pelo Hugo (Master Vantagem).
 * Tabelas de exemplo vivem em tabelas-simuladas.js, marcadas simulada:true,
 * e essa marca propaga-se para ranking/nota. Empresa sem preços completos
 * fica "incompleta" e nunca entra no ranking.
 *
 * Cliente:
 * { segmento:'particular'|'empresa', ciclo:'simples'|'bi'|'tri',
 *   potenciaKva, dias, ivaPercentagem,
 *   consumos:{ ponta, cheia, vazio } }
 *   - simples: ponta = consumo total; cheia/vazio ignorados
 *   - bi:      ponta = fora de vazio; vazio = vazio; cheia ignorado
 *   - tri:     ponta + cheia + vazio
 *
 * Tarifa (atual ou empresa):
 * { nome, ativo?, precos:{ponta,cheia,vazio},
 *   precoPotencia, unidadePotencia:'eur_kva_dia'|'eur_dia',
 *   tar, modoTar:'incluida'|'eur_kwh'|'eur_kva_dia'|'eur_periodo',
 *   descontoPercentagem?, outrosCustosEur? }
 * Desconto aplica-se a energia+potência+TAR (antes de outros custos/IVA).
 * Outros custos = IEC/CAV/taxas do período, se o Hugo os quiser incluir.
 */
export const DIAS_MES_MEDIO = 30.44;
export const COMERCIALIZADORAS = [
  "Audax Energia", "Galp", "Plenitude", "Yes Energy", "Acciona",
  "Axpo", "MEO Energia", "ZUG Power", "Luzboa",
];

const r2 = (v) => { const r = Math.round((v + Number.EPSILON) * 100) / 100; return r === 0 ? 0 : r; };
function num(v, nome, { min = 0, max = Infinity, inteiro = false } = {}) {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new TypeError(`${nome} tem de ser um número válido.`);
  if (v < min || v > max) throw new RangeError(`${nome} fora do intervalo permitido.`);
  if (inteiro && !Number.isInteger(v)) throw new RangeError(`${nome} tem de ser inteiro.`);
  return v;
}
export function periodosDoCiclo(ciclo) {
  if (ciclo === "simples") return ["ponta"];
  if (ciclo === "bi") return ["ponta", "vazio"];
  if (ciclo === "tri") return ["ponta", "cheia", "vazio"];
  throw new TypeError("ciclo tem de ser simples, bi ou tri.");
}
function validarCliente(c) {
  if (!c || typeof c !== "object") throw new TypeError("cliente em falta.");
  if (!["particular", "empresa"].includes(c.segmento)) throw new TypeError("segmento inválido.");
  const periodos = periodosDoCiclo(c.ciclo);
  const consumos = {};
  for (const p of ["ponta", "cheia", "vazio"])
    consumos[p] = periodos.includes(p) ? num(c.consumos?.[p] ?? 0, `consumos.${p}`) : 0;
  return {
    segmento: c.segmento, ciclo: c.ciclo, periodos, consumos,
    potenciaKva: num(c.potenciaKva, "potenciaKva"),
    dias: num(c.dias, "dias", { min: 1, max: 366, inteiro: true }),
    ivaPercentagem: c.ivaPercentagem == null ? 0 : num(c.ivaPercentagem, "ivaPercentagem", { max: 100 }),
    ivaIndicado: c.ivaPercentagem != null,
    totalKwh: periodos.reduce((s, p) => s + consumos[p], 0),
  };
}
/** Devolve lista de campos em falta; vazia = tarifa completa para o ciclo. */
export function camposEmFalta(tarifa, ciclo) {
  const falta = [];
  if (!tarifa || typeof tarifa !== "object") return ["tarifa"];
  if (!tarifa.nome?.trim()) falta.push("nome");
  for (const p of periodosDoCiclo(ciclo))
    if (typeof tarifa.precos?.[p] !== "number" || !Number.isFinite(tarifa.precos[p]) || tarifa.precos[p] < 0)
      falta.push(`preço kWh ${p}`);
  if (typeof tarifa.precoPotencia !== "number" || !(tarifa.precoPotencia >= 0)) falta.push("preço potência");
  if (!["eur_kva_dia", "eur_dia"].includes(tarifa.unidadePotencia)) falta.push("unidade potência");
  if (!["incluida", "eur_kwh", "eur_kva_dia", "eur_periodo"].includes(tarifa.modoTar)) falta.push("modo TAR");
  else if (tarifa.modoTar !== "incluida" && !(typeof tarifa.tar === "number" && tarifa.tar >= 0)) falta.push("valor TAR");
  return falta;
}
export function calcularTarifa(tarifa, clienteBruto) {
  const c = clienteBruto.periodos ? clienteBruto : validarCliente(clienteBruto);
  const falta = camposEmFalta(tarifa, c.ciclo);
  if (falta.length) throw new TypeError(`Tarifa incompleta (${tarifa?.nome || "sem nome"}): ${falta.join(", ")}.`);
  const energiaPorPeriodo = {};
  let energia = 0;
  for (const p of c.periodos) { energiaPorPeriodo[p] = c.consumos[p] * tarifa.precos[p]; energia += energiaPorPeriodo[p]; }
  const potencia = tarifa.unidadePotencia === "eur_kva_dia"
    ? tarifa.precoPotencia * c.potenciaKva * c.dias : tarifa.precoPotencia * c.dias;
  const tar = tarifa.modoTar === "incluida" ? 0
    : tarifa.modoTar === "eur_kwh" ? tarifa.tar * c.totalKwh
    : tarifa.modoTar === "eur_kva_dia" ? tarifa.tar * c.potenciaKva * c.dias
    : tarifa.tar;
  const descontoPct = tarifa.descontoPercentagem == null ? 0
    : num(tarifa.descontoPercentagem, "descontoPercentagem", { max: 100 });
  const desconto = (energia + potencia + tar) * descontoPct / 100;
  const outros = tarifa.outrosCustosEur == null ? 0 : num(tarifa.outrosCustosEur, "outrosCustosEur");
  const subtotal = energia + potencia + tar - desconto + outros;
  const iva = subtotal * c.ivaPercentagem / 100;
  const total = subtotal + iva;
  const mensal = total * DIAS_MES_MEDIO / c.dias;
  return {
    nome: tarifa.nome.trim(), simulada: tarifa.simulada === true,
    energiaPorPeriodoEur: Object.fromEntries(Object.entries(energiaPorPeriodo).map(([k, v]) => [k, r2(v)])),
    energiaEur: r2(energia), potenciaEur: r2(potencia), tarEur: r2(tar),
    descontoEur: r2(desconto), outrosCustosEur: r2(outros),
    subtotalEur: r2(subtotal), ivaEur: r2(iva), totalPeriodoEur: r2(total),
    mensalEquivalenteEur: r2(mensal), anualEur: r2(mensal * 12),
    precoMedioEfetivoEurKwh: c.totalKwh > 0 ? Math.round(total / c.totalKwh * 10000) / 10000 : null,
    _totalBruto: total,
  };
}
export function analisarCliente(clienteBruto, atual) {
  const c = validarCliente(clienteBruto);
  const distribuicao = {};
  for (const p of c.periodos)
    distribuicao[p] = { kwh: c.consumos[p], percentagem: c.totalKwh > 0 ? r2(c.consumos[p] / c.totalKwh * 100) : 0 };
  const obs = [];
  const pct = (p) => distribuicao[p]?.percentagem ?? 0;
  if (c.totalKwh === 0) obs.push("Sem consumo no período: a comparação resume-se a potência/TAR/custos fixos.");
  if (c.ciclo !== "simples" && pct("vazio") >= 40)
    obs.push(`Perfil com ${pct("vazio")}% em vazio: tarifas bi/tri-horárias com vazio barato tendem a favorecer este cliente.`);
  if (c.ciclo !== "simples" && pct("vazio") > 0 && pct("vazio") < 20)
    obs.push(`Só ${pct("vazio")}% em vazio: confirmar se deslocar consumos para o vazio compensa antes de mudar de ciclo.`);
  if (c.ciclo === "tri" && pct("ponta") >= 35)
    obs.push(`${pct("ponta")}% em ponta (período mais caro no tri-horário): comparar também bi-horário/simples.`);
  if (c.ciclo === "simples")
    obs.push("Ciclo simples: sem leitura por período não dá para avaliar bi/tri-horário; pedir fatura com repartição ou estimar o perfil.");
  let reparticaoCusto = null;
  if (atual && atual._totalBruto > 0) {
    const base = atual.energiaEur + atual.potenciaEur + atual.tarEur + atual.outrosCustosEur - atual.descontoEur;
    if (base > 0) {
      reparticaoCusto = {
        energiaPct: r2(atual.energiaEur / base * 100), potenciaPct: r2(atual.potenciaEur / base * 100),
        tarPct: r2(atual.tarEur / base * 100), outrosPct: r2(atual.outrosCustosEur / base * 100),
      };
      if (reparticaoCusto.potenciaPct >= 30)
        obs.push(`A potência pesa ${reparticaoCusto.potenciaPct}% do custo sem IVA: vale a pena rever a potência contratada (${c.potenciaKva} kVA).`);
    }
  }
  return {
    segmento: c.segmento, ciclo: c.ciclo, potenciaKva: c.potenciaKva, dias: c.dias,
    totalKwh: r2(c.totalKwh), kwhPorDia: r2(c.totalKwh / c.dias),
    distribuicao, reparticaoCustoAtual: reparticaoCusto, observacoes: obs,
    avisos: c.ivaIndicado ? [] : ["IVA não indicado: aplicado 0%. Indicar o IVA da fatura."],
  };
}
export function compararEmpresas(clienteBruto, tarifaAtual, empresas = []) {
  const c = validarCliente(clienteBruto);
  const atual = calcularTarifa(tarifaAtual, c);
  const ranking = [], incompletas = [];
  for (const e of empresas) {
    if (e?.ativo === false) continue;
    const falta = camposEmFalta(e, c.ciclo);
    if (falta.length) { incompletas.push({ nome: e?.nome?.trim() || "(sem nome)", camposEmFalta: falta }); continue; }
    const calc = calcularTarifa(e, c);
    const dif = atual._totalBruto - calc._totalBruto;
    ranking.push({
      ...calc,
      diferencaPeriodoEur: r2(dif),
      diferencaMensalEur: r2(dif * DIAS_MES_MEDIO / c.dias),
      diferencaAnualEur: r2(dif * DIAS_MES_MEDIO / c.dias * 12),
      diferencaPercentagem: atual._totalBruto > 0 ? r2(dif / atual._totalBruto * 100) : null,
      poupanca: dif > 0,
    });
  }
  ranking.sort((a, b) => a._totalBruto - b._totalBruto);
  ranking.forEach((r, i) => { r.posicao = i + 1; delete r._totalBruto; });
  const atualLimpo = { ...atual }; delete atualLimpo._totalBruto;
  const simuladas = ranking.filter((r) => r.simulada).length;
  return {
    analise: analisarCliente(clienteBruto, atual),
    atual: atualLimpo, ranking, incompletas,
    melhor: ranking[0] ?? null,
    tabelasSimuladas: simuladas,
    nota: (simuladas
      ? `⚠️ ${simuladas} tabela(s) SIMULADA(S) neste ranking: preços de exemplo, não reais — não apresentar a clientes. `
      : "") +
      "Estimativa com os valores introduzidos; confirmar fatura, TAR, taxas, IVA, campanhas e condições antes de propor ao cliente. Sem poupança garantida.",
  };
}
export default compararEmpresas;
