import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// COPSOQ II — Versão Curta Portuguesa (41 itens, 26 subescalas)
// ─────────────────────────────────────────────────────────────────────────────
// Fonte: COPSOQ-Manual Portugal 2013 (Silva, C. et al.)
// Versão original: Kristensen, T. et al., 2000 / COPSOQ II reformulado 2007
// Tradução e adaptação: Silva, C. et al., 2011 — Universidade de Aveiro
// Licença: uso comercial autorizado (3 versões: curta, média, longa)
//
// Status: "in_review" — itens reais preenchidos, aguardando 2 aprovações
// científicas para transição a "production_approved".
//
// Escala: Likert 5 pontos
//   Escala A (frequência): 1-Nunca/quase nunca, 2-Raramente, 3-Às vezes,
//     4-Frequentemente, 5-Sempre → normalizado 0,25,50,75,100
//   Escala B (intensidade): 1-Nada/quase nada, 2-Um pouco, 3-Moderadamente,
//     4-Muito, 5-Extremamente → normalizado 0,25,50,75,100
//   Escala C (saúde geral): Excelente,Muito boa,Boa,Razoável,Deficitária
//     → normalizado 100,75,50,25,0
//
// Scoring: média por dimensão, normalizada 0-100. Dimensões "negative" são
// interpretadas inversamente (maior = pior) mas NÃO invertidas no cálculo
// (a inversão ocorre na interpretação/semáforo, não no score bruto).
// Exceção: itens explicitamente reverseScored (nenhum na versão curta).
// ─────────────────────────────────────────────────────────────────────────────

const SCALE_FREQ: InstrumentManifest["scales"][number] = {
  id: "copsoq_freq5",
  name: "Frequência (5 pontos)",
  type: "ordinal",
  points: [
    { value: 0, label: "Nunca/quase nunca" },
    { value: 25, label: "Raramente" },
    { value: 50, label: "Às vezes" },
    { value: 75, label: "Frequentemente" },
    { value: 100, label: "Sempre" },
  ],
};

const SCALE_INTENS: InstrumentManifest["scales"][number] = {
  id: "copsoq_intens5",
  name: "Intensidade (5 pontos)",
  type: "ordinal",
  points: [
    { value: 0, label: "Nada/quase nada" },
    { value: 25, label: "Um pouco" },
    { value: 50, label: "Moderadamente" },
    { value: 75, label: "Muito" },
    { value: 100, label: "Extremamente" },
  ],
};

const SCALE_SAUDE: InstrumentManifest["scales"][number] = {
  id: "copsoq_saude_geral",
  name: "Saúde geral (5 pontos, invertida)",
  type: "ordinal",
  points: [
    { value: 100, label: "Excelente" },
    { value: 75, label: "Muito boa" },
    { value: 50, label: "Boa" },
    { value: 25, label: "Razoável" },
    { value: 0, label: "Deficitária" },
  ],
};

// Dimensões: [key, label, polarity]
const DIMS: [string, string, "positive" | "negative"][] = [
  ["exigencias_quantitativas", "Exigências quantitativas", "negative"],
  ["ritmo_trabalho", "Ritmo de trabalho", "negative"],
  ["exigencias_cognitivas", "Exigências cognitivas", "negative"],
  ["exigencias_emocionais", "Exigências emocionais", "negative"],
  ["influencia_trabalho", "Influência no trabalho", "positive"],
  ["possibilidades_desenvolvimento", "Possibilidades de desenvolvimento", "positive"],
  ["previsibilidade", "Previsibilidade", "positive"],
  ["transparencia_papel", "Transparência do papel laboral", "positive"],
  ["recompensas", "Recompensas (Reconhecimento)", "positive"],
  ["apoio_social_superiores", "Apoio social de superiores", "positive"],
  ["comunidade_social", "Comunidade social no trabalho", "positive"],
  ["qualidade_lideranca", "Qualidade da liderança", "positive"],
  ["confianca_vertical", "Confiança vertical", "positive"],
  ["justica_respeito", "Justiça e respeito", "positive"],
  ["auto_eficacia", "Auto-eficácia", "positive"],
  ["significado_trabalho", "Significado do trabalho", "positive"],
  ["compromisso_local", "Compromisso face ao local de trabalho", "positive"],
  ["satisfacao_trabalho", "Satisfação no trabalho", "positive"],
  ["inseguranca_laboral", "Insegurança laboral", "negative"],
  ["saude_geral", "Saúde geral", "positive"],
  ["conflito_trabalho_familia", "Conflito trabalho-família", "negative"],
  ["problemas_dormir", "Problemas em dormir", "negative"],
  ["burnout", "Burnout", "negative"],
  ["stress", "Stress", "negative"],
  ["sintomas_depressivos", "Sintomas depressivos", "negative"],
  ["comportamentos_ofensivos", "Comportamentos ofensivos", "negative"],
];

// Itens extraídos da Versão Curta (páginas 23-25 do manual)
const ITEMS: InstrumentManifest["items"] = [
  // EXIGÊNCIAS QUANTITATIVAS (2 itens)
  {
    id: "vc_01",
    dimensionKey: "exigencias_quantitativas",
    text: "A sua carga de trabalho acumula-se por ser mal distribuída?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_02",
    dimensionKey: "exigencias_quantitativas",
    text: "Com que frequência não tem tempo para completar todas as tarefas do seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // RITMO DE TRABALHO (1 item)
  {
    id: "vc_03",
    dimensionKey: "ritmo_trabalho",
    text: "Precisa trabalhar muito rapidamente?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // EXIGÊNCIAS COGNITIVAS (2 itens)
  {
    id: "vc_04",
    dimensionKey: "exigencias_cognitivas",
    text: "O seu trabalho exige a sua atenção constante?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_05",
    dimensionKey: "exigencias_cognitivas",
    text: "O seu trabalho exige que tome decisões difíceis?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // EXIGÊNCIAS EMOCIONAIS (1 item)
  {
    id: "vc_06",
    dimensionKey: "exigencias_emocionais",
    text: "O seu trabalho exige emocionalmente de si?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // INFLUÊNCIA NO TRABALHO (1 item)
  {
    id: "vc_07",
    dimensionKey: "influencia_trabalho",
    text: "Tem um elevado grau de influência no seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // POSSIBILIDADES DE DESENVOLVIMENTO (2 itens)
  {
    id: "vc_08",
    dimensionKey: "possibilidades_desenvolvimento",
    text: "O seu trabalho exige que tenha iniciativa?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_09",
    dimensionKey: "possibilidades_desenvolvimento",
    text: "O seu trabalho permite-lhe aprender coisas novas?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // PREVISIBILIDADE (2 itens)
  {
    id: "vc_10",
    dimensionKey: "previsibilidade",
    text: "No seu local de trabalho, é informado com antecedência sobre decisões importantes, mudanças ou planos para o futuro?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_11",
    dimensionKey: "previsibilidade",
    text: "Recebe toda a informação de que necessita para fazer bem o seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // TRANSPARÊNCIA DO PAPEL (1 item)
  {
    id: "vc_12",
    dimensionKey: "transparencia_papel",
    text: "Sabe exactamente quais as suas responsabilidades?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // RECOMPENSAS (2 itens)
  {
    id: "vc_13",
    dimensionKey: "recompensas",
    text: "O seu trabalho é reconhecido e apreciado pela gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_14",
    dimensionKey: "recompensas",
    text: "É tratado de forma justa no seu local de trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // APOIO SOCIAL DE SUPERIORES (1 item)
  {
    id: "vc_15",
    dimensionKey: "apoio_social_superiores",
    text: "Com que frequência tem ajuda e apoio do seu superior imediato?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // COMUNIDADE SOCIAL (1 item)
  {
    id: "vc_16",
    dimensionKey: "comunidade_social",
    text: "Existe um bom ambiente de trabalho entre si e os seus colegas?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // QUALIDADE DA LIDERANÇA (1 item — "Em relação à sua chefia...")
  {
    id: "vc_17",
    dimensionKey: "qualidade_lideranca",
    text: "Oferece aos indivíduos e ao grupo boas oportunidades de desenvolvimento?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_18",
    dimensionKey: "qualidade_lideranca",
    text: "É bom no planeamento do trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // CONFIANÇA VERTICAL (2 itens)
  {
    id: "vc_19",
    dimensionKey: "confianca_vertical",
    text: "A gerência confia nos seus funcionários para fazerem o seu trabalho bem?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_20",
    dimensionKey: "confianca_vertical",
    text: "Confia na informação que lhe é transmitida pela gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // JUSTIÇA E RESPEITO (2 itens)
  {
    id: "vc_21",
    dimensionKey: "justica_respeito",
    text: "Os conflitos são resolvidos de uma forma justa?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_22",
    dimensionKey: "justica_respeito",
    text: "O trabalho é igualmente distribuído pelos funcionários?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // AUTO-EFICÁCIA (1 item)
  {
    id: "vc_23",
    dimensionKey: "auto_eficacia",
    text: "Sou sempre capaz de resolver problemas, se tentar o suficiente.",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // --- Escala de intensidade ---
  // SIGNIFICADO DO TRABALHO (2 itens)
  {
    id: "vc_24",
    dimensionKey: "significado_trabalho",
    text: "O seu trabalho tem algum significado para si?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vc_25",
    dimensionKey: "significado_trabalho",
    text: "Sente que o seu trabalho é importante?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // COMPROMISSO (1 item)
  {
    id: "vc_26",
    dimensionKey: "compromisso_local",
    text: "Sente que os problemas do seu local de trabalho são seus também?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // SATISFAÇÃO (1 item)
  {
    id: "vc_27",
    dimensionKey: "satisfacao_trabalho",
    text: "Quão satisfeito está com o seu trabalho de uma forma global?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // INSEGURANÇA LABORAL (1 item)
  {
    id: "vc_28",
    dimensionKey: "inseguranca_laboral",
    text: "Sente-se preocupado em ficar desempregado?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // SAÚDE GERAL (1 item — escala própria)
  {
    id: "vc_29",
    dimensionKey: "saude_geral",
    text: "Em geral, sente que a sua saúde é:",
    scaleId: "copsoq_saude_geral",
    reverseScored: false,
  },
  // CONFLITO TRABALHO-FAMÍLIA (2 itens)
  {
    id: "vc_30",
    dimensionKey: "conflito_trabalho_familia",
    text: "Sente que o seu trabalho lhe exige muita energia que acaba por afectar a sua vida privada negativamente?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vc_31",
    dimensionKey: "conflito_trabalho_familia",
    text: "Sente que o seu trabalho lhe exige muito tempo que acaba por afectar a sua vida privada negativamente?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // --- "Com que frequência durante as últimas 4 semanas sentiu…" ---
  // PROBLEMAS EM DORMIR (1 item)
  {
    id: "vc_32",
    dimensionKey: "problemas_dormir",
    text: "Acordou várias vezes durante a noite e depois não conseguia adormecer novamente?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // BURNOUT (2 itens)
  {
    id: "vc_33",
    dimensionKey: "burnout",
    text: "Fisicamente exausto?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_34",
    dimensionKey: "burnout",
    text: "Emocionalmente exausto?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // STRESS (2 itens)
  {
    id: "vc_35",
    dimensionKey: "stress",
    text: "Irritado?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_36",
    dimensionKey: "stress",
    text: "Ansioso?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // SINTOMAS DEPRESSIVOS (1 item)
  {
    id: "vc_37",
    dimensionKey: "sintomas_depressivos",
    text: "Triste?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // --- "Nos últimos 12 meses, no seu local de trabalho:" ---
  // COMPORTAMENTOS OFENSIVOS (4 itens)
  {
    id: "vc_38",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido alvo de insultos ou provocações verbais?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_39",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a assédio sexual indesejado?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_40",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a ameaças de violência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vc_41",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a violência física?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
];

export const COPSOQ2_CURTO_PT: InstrumentManifest = {
  id: "copsoq2_curto_pt",
  code: "copsoq2_curto_pt_v1",
  name: "COPSOQ II — Versão Curta Portuguesa",
  description:
    "Versão curta do Copenhagen Psychosocial Questionnaire II, adaptação portuguesa " +
    "(Silva, C. et al., 2011, Universidade de Aveiro). 26 subescalas, 41 itens. " +
    "Indicado para autoavaliação ou locais com menos de 30 trabalhadores.",
  version: "1.0.0",
  status: "in_review",
  license: {
    name: "COPSOQ II — Versão Portuguesa (licença NÃO VERIFICADA — pendente recibo jurídico)",
    holder:
      "NRCWE / Universidade de Aveiro (uso reivindicado por Instituto Felicidade Para Todos, ainda sem recibo)",
    source:
      "COPSOQ-Manual Portugal 2013 — Carlos Fernandes da Silva, Universidade de Aveiro. " +
      "Versão original: Kristensen, T. et al., 2000. PTDC/SAU-ESA/66163/2006.",
    url: "https://www.copsoq-network.org/",
    adaptationNotes:
      "Adaptação PT-BR a partir da versão portuguesa validada. " +
      "Escala normalizada 0-100 (original 1-5). Itens transcritos fielmente do manual oficial. " +
      "STATUS: licença unverified — falta documento de autorização formal do NRCWE ou da Universidade de Aveiro.",
  },
  scales: [SCALE_FREQ, SCALE_INTENS, SCALE_SAUDE],
  dimensions: DIMS.map(([key, label, polarity]) => ({
    key,
    label,
    help: "",
    polarity,
  })),
  items: ITEMS,
  scoring: {
    method: "mean_by_dimension",
    normalizedRange: [0, 100],
    missingData: { minItemsPerDimension: 1, policy: "exclude" },
  },
  approvals: [],
  changelog: [
    "1.0.0 — itens reais da versão curta portuguesa transcritos do manual oficial (COPSOQ-Manual Portugal 2013).",
  ],
};
