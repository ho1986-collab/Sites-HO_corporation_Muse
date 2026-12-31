/**
 * ⚠️ TABELAS SIMULADAS — VALORES DE EXEMPLO, NÃO REAIS ⚠️
 * Colocadas a pedido do Hugo (2026-12-29) só para testar o simulador e o
 * cruzamento de dados dos vendedores. NÃO são preços das comercializadoras,
 * NÃO vêm da Master Vantagem e NÃO devem ser apresentados a clientes.
 * Hugo altera depois, empresa a empresa, pelos preços validados.
 * TAR marcada como incluída nos preços só para simplificar o exemplo.
 */
export const AVISO_TABELAS_SIMULADAS =
  "⚠️ TABELAS SIMULADAS: preços de exemplo para testar o simulador. " +
  "Não são preços reais das comercializadoras — não apresentar a clientes. " +
  "Substituir pelos valores validados (Master Vantagem) antes de usar.";

const t = (nome, ponta, cheia, vazio, precoPotencia, descontoPercentagem = 0) => ({
  nome, ativo: true, simulada: true,
  precos: { ponta, cheia, vazio },
  precoPotencia, unidadePotencia: "eur_kva_dia",
  modoTar: "incluida", tar: 0,
  descontoPercentagem, outrosCustosEur: 0,
});

export const TABELAS_SIMULADAS = [
  t("Audax Energia", 0.2410, 0.1980, 0.1190, 0.2890),
  t("Galp",          0.2580, 0.2140, 0.1320, 0.3010, 5),
  t("Plenitude",     0.2360, 0.1920, 0.1140, 0.2760),
  t("Yes Energy",    0.2290, 0.1870, 0.1090, 0.2680),
  t("Acciona",       0.2450, 0.2010, 0.1210, 0.2840),
  t("Axpo",          0.2330, 0.1900, 0.1120, 0.2720),
  t("MEO Energia",   0.2520, 0.2080, 0.1280, 0.2950, 3),
  t("ZUG Power",     0.2380, 0.1950, 0.1170, 0.2800),
  t("Luzboa",        0.2260, 0.1840, 0.1070, 0.2640),
];
