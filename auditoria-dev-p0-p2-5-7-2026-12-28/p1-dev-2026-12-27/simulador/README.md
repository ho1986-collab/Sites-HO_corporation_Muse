# Simulador HO Energia — dev P1 (2026-12-27)

Estado: **desenvolvimento local, não publicado**. Não altera os sites live
(Canva oficial nem GitHub Pages) e não foi feito commit.

## Ficheiros

- `simulador.js` — função pura ESM `calcularSimulacao(input)`, sem DOM/rede.
  Contrato completo no comentário do topo do ficheiro. Resumo:
  consumo kWh do período, dias (1–366), potência kVA, tarifa atual e
  proposta (preço energia €/kWh + termo de potência em €/kVA/dia **ou**
  €/dia + outros custos fixos opcionais em € no período) e IVA %
  parametrizável (se ausente, aplica 0% e devolve aviso). Devolve por
  tarifa energia, potência, subtotal, IVA, total do período, mensal
  equivalente (30,44 dias) e anual (mensal × 12), mais diferença €/%
  e `poupanca` apenas quando positiva (senão `null`).
  Rejeita negativos, NaN/Infinity, tipos errados e os dois termos de
  potência ao mesmo tempo.
- `index.html` — página dev standalone responsiva pt-PT (sem recursos
  externos). Importa `./simulador.js`, por isso deve ser servida por HTTP
  local, ex.: `python3 -m http.server` nesta pasta e abrir
  `http://localhost:8000/`. Botão WhatsApp para +351 911 168 607 abre a
  conversa com o resumo preenchido; **nada é enviado automaticamente**.
- `simulador.test.js` — testes Node: `node --test simulador.test.js`

## Exemplo numérico (o dos testes, valores ilustrativos)

300 kWh / 30 dias / 6,9 kVA / IVA 23%; atual 0,20 €/kWh + 0,30 €/kVA/dia;
proposta 0,16 €/kWh + 0,25 €/kVA/dia.
Atual: subtotal 122,10 €, IVA 28,08 €, total 150,18 € (152,39 €/mês equiv.).
Proposta: subtotal 99,75 €, IVA 22,94 €, total 122,69 € (124,49 €/mês equiv.).
Diferença: 27,49 € no período (18,30%), 27,89 €/mês, 334,72 €/ano.

## Ligação futura (só após aprovação do Hugo)

1. **Página HO Energia:** copiar `simulador.js` para os assets do site e
   embeber o formulário/resultado de `index.html` na secção do simulador,
   mantendo o aviso "estimativa com valores introduzidos, confirmar
   fatura/condições" e o botão WhatsApp manual. Sem promessas de poupança.
2. **CRM `/leads` (atrás de flag):** só com a flag ligada e consentimento
   explícito do utilizador (checkbox própria, nunca automático ao
   calcular), fazer `POST /leads` com os inputs e o resultado da
   simulação (consumo, dias, potência, tarifas introduzidas, totais e
   diferença) + contacto que o utilizador fornecer. Com a flag desligada,
   a página funciona só com cálculo local + WhatsApp. Validar outra vez
   no servidor com a mesma `calcularSimulacao` antes de gravar.

## O que falta

- **Tarifas reais validadas pelo Hugo / Master Vantagem** (comercializadoras,
  preços energia e termos de potência, campanhas e condições). Até lá, o
  simulador só calcula com valores introduzidos pelo utilizador — não
  inventar tarifas nem poupanças garantidas.
- Decisão sobre IVA por escalão/potência e sobre taxas/impostos a incluir
  (hoje entram apenas se forem introduzidos em "outros custos fixos").
- Aprovação do Hugo para publicar e para ligar a flag do CRM `/leads`
  (inclui texto de consentimento/privacidade).
