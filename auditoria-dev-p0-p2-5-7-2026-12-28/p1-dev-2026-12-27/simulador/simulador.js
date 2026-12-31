/**
 * Simulador energético HO Energia — desenvolvimento (P1), não publicado.
 *
 * Função pura: não lê rede, DOM, relógio nem estado global.
 * Não contém tarifas de comercializadoras: todos os valores são
 * introduzidos por quem usa (a partir da fatura / proposta).
 *
 * Contrato de entrada (input):
 * {
 *   consumoKwh: number,          // >= 0, consumo no período (kWh)
 *   dias: number,                // inteiro 1..366, dias do período
 *   potenciaKva: number,         // >= 0, potência contratada (kVA)
 *   ivaPercentagem?: number,     // 0..100; se ausente aplica 0% e assinala
 *   atual: Tarifa,
 *   proposta: Tarifa,
 * }
 *
 * Tarifa = {
 *   precoEnergiaEurKwh: number,             // >= 0, €/kWh
 *   // Exatamente UM dos dois termos de potência (pode ser 0):
 *   termoPotenciaEurKvaDia?: number,        // >= 0, €/kVA/dia
 *   termoPotenciaEurDia?: number,           // >= 0, €/dia (valor fechado)
 *   outrosCustosFixosEur?: number,          // >= 0, € no período (total, não mensal)
 * }
 *
 * Cálculo por tarifa:
 *   energia  = consumoKwh × precoEnergiaEurKwh
 *   potência = termoPotenciaEurKvaDia × potenciaKva × dias
 *              OU termoPotenciaEurDia × dias
 *   subtotal = energia + potência + outrosCustosFixosEur
 *   IVA      = subtotal × ivaPercentagem / 100
 *   total    = subtotal + IVA
 *   mensal equivalente = total × 30,44 / dias   (mês médio)
 *   anual              = mensal equivalente × 12
 *
 * Diferença = total atual − total proposta (positiva = proposta mais barata).
 * "poupanca" só é preenchida quando a diferença é positiva; caso contrário
 * é null (nunca se apresenta uma poupança negativa como poupança).
 *
 * Valores monetários devolvidos arredondados a 2 casas decimais;
 * o cálculo interno usa precisão completa.
 */

export const DIAS_MES_MEDIO = 30.44;

function numeroValido(valor, nome) {
  if (typeof valor !== "number" || !Number.isFinite(valor)) {
    throw new TypeError(`${nome} tem de ser um número válido.`);
  }
  return valor;
}

function naoNegativo(valor, nome) {
  numeroValido(valor, nome);
  if (valor < 0) {
    throw new RangeError(`${nome} não pode ser negativo.`);
  }
  return valor;
}

function validarTarifa(tarifa, nome) {
  if (tarifa === null || typeof tarifa !== "object" || Array.isArray(tarifa)) {
    throw new TypeError(`${nome} tem de ser um objeto com a tarifa.`);
  }

  const precoEnergiaEurKwh = naoNegativo(
    tarifa.precoEnergiaEurKwh,
    `${nome}.precoEnergiaEurKwh`,
  );

  const temPorKva = tarifa.termoPotenciaEurKvaDia !== undefined;
  const temPorDia = tarifa.termoPotenciaEurDia !== undefined;
  if (temPorKva && temPorDia) {
    throw new TypeError(
      `${nome}: indique apenas um termo de potência ` +
        `(termoPotenciaEurKvaDia ou termoPotenciaEurDia), não os dois.`,
    );
  }
  if (!temPorKva && !temPorDia) {
    throw new TypeError(
      `${nome}: falta o termo de potência ` +
        `(termoPotenciaEurKvaDia ou termoPotenciaEurDia; pode ser 0).`,
    );
  }
  const termoPotenciaEurKvaDia = temPorKva
    ? naoNegativo(tarifa.termoPotenciaEurKvaDia, `${nome}.termoPotenciaEurKvaDia`)
    : null;
  const termoPotenciaEurDia = temPorDia
    ? naoNegativo(tarifa.termoPotenciaEurDia, `${nome}.termoPotenciaEurDia`)
    : null;

  const outrosCustosFixosEur =
    tarifa.outrosCustosFixosEur === undefined
      ? 0
      : naoNegativo(tarifa.outrosCustosFixosEur, `${nome}.outrosCustosFixosEur`);

  return {
    precoEnergiaEurKwh,
    termoPotenciaEurKvaDia,
    termoPotenciaEurDia,
    outrosCustosFixosEur,
  };
}

function arredondar2(valor) {
  // Evita -0 nos resultados.
  const r = Math.round((valor + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

function calcularTarifa(tarifa, { consumoKwh, dias, potenciaKva, ivaPercentagem }) {
  const energiaEur = consumoKwh * tarifa.precoEnergiaEurKwh;
  const potenciaEur =
    tarifa.termoPotenciaEurKvaDia !== null
      ? tarifa.termoPotenciaEurKvaDia * potenciaKva * dias
      : tarifa.termoPotenciaEurDia * dias;
  const outrosCustosFixosEur = tarifa.outrosCustosFixosEur;
  const subtotalEur = energiaEur + potenciaEur + outrosCustosFixosEur;
  const ivaEur = (subtotalEur * ivaPercentagem) / 100;
  const totalPeriodoEur = subtotalEur + ivaEur;
  const mensalEquivalenteEur = (totalPeriodoEur * DIAS_MES_MEDIO) / dias;
  const anualEur = mensalEquivalenteEur * 12;

  return {
    bruto: { totalPeriodoEur, mensalEquivalenteEur, anualEur },
    resultado: {
      energiaEur: arredondar2(energiaEur),
      potenciaEur: arredondar2(potenciaEur),
      outrosCustosFixosEur: arredondar2(outrosCustosFixosEur),
      subtotalEur: arredondar2(subtotalEur),
      ivaEur: arredondar2(ivaEur),
      totalPeriodoEur: arredondar2(totalPeriodoEur),
      mensalEquivalenteEur: arredondar2(mensalEquivalenteEur),
      anualEur: arredondar2(anualEur),
    },
  };
}

/**
 * Calcula a simulação atual vs. proposta.
 * Lança TypeError/RangeError com mensagem em pt-PT se a entrada for inválida.
 */
export function calcularSimulacao(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("input tem de ser um objeto com os dados da simulação.");
  }

  const consumoKwh = naoNegativo(input.consumoKwh, "consumoKwh");

  numeroValido(input.dias, "dias");
  if (!Number.isInteger(input.dias) || input.dias < 1 || input.dias > 366) {
    throw new RangeError("dias tem de ser um inteiro entre 1 e 366.");
  }
  const dias = input.dias;

  const potenciaKva = naoNegativo(input.potenciaKva, "potenciaKva");

  const ivaIndicado = input.ivaPercentagem !== undefined && input.ivaPercentagem !== null;
  let ivaPercentagem = 0;
  if (ivaIndicado) {
    numeroValido(input.ivaPercentagem, "ivaPercentagem");
    if (input.ivaPercentagem < 0 || input.ivaPercentagem > 100) {
      throw new RangeError("ivaPercentagem tem de estar entre 0 e 100.");
    }
    ivaPercentagem = input.ivaPercentagem;
  }

  const atual = validarTarifa(input.atual, "atual");
  const proposta = validarTarifa(input.proposta, "proposta");

  const contexto = { consumoKwh, dias, potenciaKva, ivaPercentagem };
  const calcAtual = calcularTarifa(atual, contexto);
  const calcProposta = calcularTarifa(proposta, contexto);

  const diferencaPeriodo = calcAtual.bruto.totalPeriodoEur - calcProposta.bruto.totalPeriodoEur;
  const diferencaMensal =
    calcAtual.bruto.mensalEquivalenteEur - calcProposta.bruto.mensalEquivalenteEur;
  const diferencaAnual = calcAtual.bruto.anualEur - calcProposta.bruto.anualEur;

  const diferencaPercentagem =
    calcAtual.bruto.totalPeriodoEur > 0
      ? arredondar2((diferencaPeriodo / calcAtual.bruto.totalPeriodoEur) * 100)
      : null;

  const avisos = [];
  if (!ivaIndicado) {
    avisos.push(
      "IVA não indicado: foi aplicado 0%. Indique a percentagem de IVA da fatura para uma estimativa completa.",
    );
  }

  return {
    entrada: {
      consumoKwh,
      dias,
      potenciaKva,
      ivaPercentagem,
      ivaIndicado,
    },
    atual: calcAtual.resultado,
    proposta: calcProposta.resultado,
    diferenca: {
      periodoEur: arredondar2(diferencaPeriodo),
      mensalEur: arredondar2(diferencaMensal),
      anualEur: arredondar2(diferencaAnual),
      percentagem: diferencaPercentagem,
    },
    // Poupança só existe se a proposta for efetivamente mais barata.
    poupanca:
      diferencaPeriodo > 0
        ? {
            periodoEur: arredondar2(diferencaPeriodo),
            mensalEur: arredondar2(diferencaMensal),
            anualEur: arredondar2(diferencaAnual),
            percentagem: diferencaPercentagem,
          }
        : null,
    avisos,
  };
}

export default calcularSimulacao;
