import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularSimulacao } from "./simulador.js";

// Exemplo conhecido, calculado à mão:
// consumo 300 kWh, 30 dias, 6,9 kVA, IVA 23%
// Atual:    energia 300×0,20=60,00; potência 0,30×6,9×30=62,10
//           subtotal 122,10; IVA 28,08; total 150,18
// Proposta: energia 300×0,16=48,00; potência 0,25×6,9×30=51,75
//           subtotal 99,75; IVA 22,94; total 122,69
// Diferença período 27,49 (18,30%); mensal atual 152,39 / proposta 124,49
const base = {
  consumoKwh: 300,
  dias: 30,
  potenciaKva: 6.9,
  ivaPercentagem: 23,
  atual: { precoEnergiaEurKwh: 0.2, termoPotenciaEurKvaDia: 0.3 },
  proposta: { precoEnergiaEurKwh: 0.16, termoPotenciaEurKvaDia: 0.25 },
};

test("cálculo conhecido: atual vs proposta com IVA", () => {
  const r = calcularSimulacao(base);
  assert.equal(r.atual.energiaEur, 60);
  assert.equal(r.atual.potenciaEur, 62.1);
  assert.equal(r.atual.subtotalEur, 122.1);
  assert.equal(r.atual.ivaEur, 28.08);
  assert.equal(r.atual.totalPeriodoEur, 150.18);
  assert.equal(r.atual.mensalEquivalenteEur, 152.39);
  assert.equal(r.atual.anualEur, 1828.63);

  assert.equal(r.proposta.energiaEur, 48);
  assert.equal(r.proposta.potenciaEur, 51.75);
  assert.equal(r.proposta.subtotalEur, 99.75);
  assert.equal(r.proposta.ivaEur, 22.94);
  assert.equal(r.proposta.totalPeriodoEur, 122.69);
  assert.equal(r.proposta.mensalEquivalenteEur, 124.49);
  assert.equal(r.proposta.anualEur, 1493.9);

  assert.equal(r.diferenca.periodoEur, 27.49);
  assert.equal(r.diferenca.percentagem, 18.3);
  assert.equal(r.poupanca.periodoEur, 27.49);
  assert.equal(r.poupanca.mensalEur, 27.89);
  assert.equal(r.poupanca.anualEur, 334.72);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.entrada.ivaIndicado, true);
});

test("poupança negativa: proposta mais cara não gera poupança", () => {
  const r = calcularSimulacao({
    ...base,
    proposta: { precoEnergiaEurKwh: 0.25, termoPotenciaEurKvaDia: 0.35 },
  });
  assert.ok(r.diferenca.periodoEur < 0);
  assert.ok(r.diferenca.percentagem < 0);
  assert.equal(r.poupanca, null);
});

test("proposta igual: diferença zero e sem poupança", () => {
  const r = calcularSimulacao({ ...base, proposta: { ...base.atual } });
  assert.equal(r.diferenca.periodoEur, 0);
  assert.equal(r.diferenca.percentagem, 0);
  assert.equal(r.poupanca, null);
});

test("IVA ausente: aplica 0% e assinala em avisos", () => {
  const { ivaPercentagem, ...semIva } = base;
  const r = calcularSimulacao(semIva);
  assert.equal(r.entrada.ivaPercentagem, 0);
  assert.equal(r.entrada.ivaIndicado, false);
  assert.equal(r.atual.ivaEur, 0);
  assert.equal(r.atual.totalPeriodoEur, r.atual.subtotalEur);
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0], /IVA não indicado/);
});

test("termo de potência em €/dia e outros custos fixos do período", () => {
  const r = calcularSimulacao({
    consumoKwh: 100,
    dias: 10,
    potenciaKva: 3.45,
    ivaPercentagem: 0,
    atual: {
      precoEnergiaEurKwh: 0.1,
      termoPotenciaEurDia: 0.5,
      outrosCustosFixosEur: 2,
    },
    proposta: { precoEnergiaEurKwh: 0.1, termoPotenciaEurDia: 0.4 },
  });
  // atual: 10 + 5 + 2 = 17; proposta: 10 + 4 = 14
  assert.equal(r.atual.totalPeriodoEur, 17);
  assert.equal(r.proposta.totalPeriodoEur, 14);
  assert.equal(r.poupanca.periodoEur, 3);
  // mensal equivalente usa 30,44 dias: 17 × 30,44 / 10 = 51,748 → 51,75
  assert.equal(r.atual.mensalEquivalenteEur, 51.75);
});

test("consumo zero é válido (só termo de potência)", () => {
  const r = calcularSimulacao({ ...base, consumoKwh: 0 });
  assert.equal(r.atual.energiaEur, 0);
  assert.ok(r.atual.totalPeriodoEur > 0);
});

test("validações: rejeita negativos, NaN e dias fora de 1..366", () => {
  assert.throws(() => calcularSimulacao({ ...base, consumoKwh: -1 }), /consumoKwh/);
  assert.throws(() => calcularSimulacao({ ...base, consumoKwh: NaN }), /consumoKwh/);
  assert.throws(() => calcularSimulacao({ ...base, dias: 0 }), /dias/);
  assert.throws(() => calcularSimulacao({ ...base, dias: 367 }), /dias/);
  assert.throws(() => calcularSimulacao({ ...base, dias: 30.5 }), /dias/);
  assert.throws(() => calcularSimulacao({ ...base, potenciaKva: -6.9 }), /potenciaKva/);
  assert.throws(() => calcularSimulacao({ ...base, ivaPercentagem: -1 }), /ivaPercentagem/);
  assert.throws(() => calcularSimulacao({ ...base, ivaPercentagem: 101 }), /ivaPercentagem/);
  assert.throws(
    () =>
      calcularSimulacao({
        ...base,
        atual: { precoEnergiaEurKwh: -0.2, termoPotenciaEurKvaDia: 0.3 },
      }),
    /precoEnergiaEurKwh/,
  );
  assert.throws(
    () =>
      calcularSimulacao({
        ...base,
        proposta: { precoEnergiaEurKwh: 0.16, termoPotenciaEurDia: Infinity },
      }),
    /termoPotenciaEurDia/,
  );
});

test("validações: termo de potência obrigatório e único", () => {
  assert.throws(
    () => calcularSimulacao({ ...base, atual: { precoEnergiaEurKwh: 0.2 } }),
    /termo de potência/,
  );
  assert.throws(
    () =>
      calcularSimulacao({
        ...base,
        atual: {
          precoEnergiaEurKwh: 0.2,
          termoPotenciaEurKvaDia: 0.3,
          termoPotenciaEurDia: 2,
        },
      }),
    /apenas um termo/,
  );
});

test("validações: tipos errados e input em falta", () => {
  assert.throws(() => calcularSimulacao(null), /input/);
  assert.throws(() => calcularSimulacao({ ...base, consumoKwh: "300" }), /consumoKwh/);
  const { proposta, ...semProposta } = base;
  assert.throws(() => calcularSimulacao(semProposta), /proposta/);
});
