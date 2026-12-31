import test from "node:test";
import assert from "node:assert/strict";
import { compararEmpresas, calcularTarifa, analisarCliente, camposEmFalta, COMERCIALIZADORAS } from "../simulador-analise.js";

const clienteTri = { segmento:"particular", ciclo:"tri", potenciaKva:6.9, dias:30, ivaPercentagem:23,
  consumos:{ ponta:100, cheia:150, vazio:50 } };
const atual = { nome:"Atual", precos:{ponta:.30,cheia:.20,vazio:.12}, precoPotencia:.30,
  unidadePotencia:"eur_kva_dia", tar:.05, modoTar:"eur_kwh" };

test("9 comercializadoras do Canva", () => assert.equal(COMERCIALIZADORAS.length, 9));
test("tri-horário: energia+potência+TAR+IVA", () => {
  const r = calcularTarifa(atual, clienteTri);
  // energia 30+30+6=66; potência .3*6.9*30=62.10; TAR .05*300=15; subtotal 143.10; IVA 32.91
  assert.equal(r.energiaEur, 66); assert.equal(r.potenciaEur, 62.1);
  assert.equal(r.tarEur, 15); assert.equal(r.totalPeriodoEur, 176.01);
});
test("simples usa só consumo total; bi usa fora de vazio+vazio", () => {
  const s = calcularTarifa({nome:"S",precos:{ponta:.2},precoPotencia:0,unidadePotencia:"eur_dia",modoTar:"incluida"},
    {segmento:"empresa",ciclo:"simples",potenciaKva:10,dias:30,ivaPercentagem:0,consumos:{ponta:300,cheia:999,vazio:999}});
  assert.equal(s.totalPeriodoEur, 60);
  const b = calcularTarifa({nome:"B",precos:{ponta:.25,vazio:.10},precoPotencia:0,unidadePotencia:"eur_dia",modoTar:"incluida"},
    {segmento:"particular",ciclo:"bi",potenciaKva:6.9,dias:30,ivaPercentagem:0,consumos:{ponta:200,cheia:999,vazio:100}});
  assert.equal(b.totalPeriodoEur, 60);
});
test("TAR modos e desconto", () => {
  const base = {nome:"X",precos:{ponta:.2,cheia:.2,vazio:.2},precoPotencia:0,unidadePotencia:"eur_dia"};
  assert.equal(calcularTarifa({...base,modoTar:"eur_periodo",tar:10}, clienteTri).tarEur, 10);
  assert.equal(calcularTarifa({...base,modoTar:"eur_kva_dia",tar:.1}, clienteTri).tarEur, 20.7);
  const d = calcularTarifa({...base,modoTar:"incluida",descontoPercentagem:10,outrosCustosEur:5}, clienteTri);
  assert.equal(d.descontoEur, 6); assert.equal(d.subtotalEur, 59);
});
test("ranking ordena, poupança só positiva, incompletas fora", () => {
  const empresas = [
    {nome:"Cara",precos:{ponta:.4,cheia:.4,vazio:.4},precoPotencia:.5,unidadePotencia:"eur_kva_dia",modoTar:"incluida"},
    {nome:"Barata",precos:{ponta:.2,cheia:.15,vazio:.08},precoPotencia:.2,unidadePotencia:"eur_kva_dia",modoTar:"incluida"},
    {nome:"Galp",precos:{},modoTar:"incluida"},
    {nome:"Inativa",ativo:false,precos:{ponta:.01,cheia:.01,vazio:.01},precoPotencia:0,unidadePotencia:"eur_dia",modoTar:"incluida"},
  ];
  const r = compararEmpresas(clienteTri, atual, empresas);
  assert.equal(r.melhor.nome, "Barata"); assert.equal(r.ranking.length, 2);
  assert.equal(r.ranking[0].poupanca, true); assert.equal(r.ranking[1].poupanca, false);
  assert.ok(r.ranking[0].diferencaAnualEur > r.ranking[0].diferencaPeriodoEur);
  assert.deepEqual(r.incompletas.map(i=>i.nome), ["Galp"]);
});
test("análise: distribuição, kWh/dia, observações", () => {
  const a = analisarCliente({...clienteTri, consumos:{ponta:50,cheia:50,vazio:200}});
  assert.equal(a.totalKwh, 300); assert.equal(a.kwhPorDia, 10);
  assert.equal(a.distribuicao.vazio.percentagem, 66.67);
  assert.ok(a.observacoes.some(o=>o.includes("em vazio")));
});
test("validações e campos em falta por ciclo", () => {
  assert.throws(()=>compararEmpresas({...clienteTri,dias:0}, atual, []), RangeError);
  assert.throws(()=>calcularTarifa({...atual,precos:{ponta:-1,cheia:.2,vazio:.1}}, clienteTri), TypeError);
  assert.ok(camposEmFalta({nome:"Y",precos:{ponta:.2},precoPotencia:.2,unidadePotencia:"eur_dia",modoTar:"incluida"},"tri").length>=2);
  assert.equal(camposEmFalta({nome:"Y",precos:{ponta:.2},precoPotencia:.2,unidadePotencia:"eur_dia",modoTar:"incluida"},"simples").length,0);
});
test("IVA ausente avisa e aplica 0", () => {
  const {ivaPercentagem, ...semIva} = clienteTri;
  const r = compararEmpresas(semIva, atual, []);
  assert.equal(r.atual.ivaEur, 0); assert.ok(r.analise.avisos[0].includes("IVA"));
});

import { TABELAS_SIMULADAS, AVISO_TABELAS_SIMULADAS } from "../tabelas-simuladas.js";
test("tabelas simuladas: 9 empresas completas e marcadas", () => {
  assert.equal(TABELAS_SIMULADAS.length, 9);
  assert.deepEqual(TABELAS_SIMULADAS.map(t=>t.nome), COMERCIALIZADORAS);
  for (const t of TABELAS_SIMULADAS) {
    assert.equal(t.simulada, true);
    assert.deepEqual(camposEmFalta(t, "tri"), []);
    assert.deepEqual(camposEmFalta(t, "bi"), []);
    assert.deepEqual(camposEmFalta(t, "simples"), []);
  }
  assert.ok(AVISO_TABELAS_SIMULADAS.includes("SIMULADAS"));
  assert.ok(AVISO_TABELAS_SIMULADAS.includes("não apresentar a clientes"));
});
test("ranking com simuladas propaga marca e aviso na nota", () => {
  const r = compararEmpresas(clienteTri, atual, TABELAS_SIMULADAS);
  assert.equal(r.ranking.length, 9);
  assert.equal(r.tabelasSimuladas, 9);
  assert.ok(r.ranking.every(x => x.simulada === true));
  assert.ok(r.nota.includes("SIMULADA"));
  assert.ok(r.melhor.totalPeriodoEur <= r.ranking[8].totalPeriodoEur);
});
