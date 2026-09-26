import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// COPSOQ II — Versão Média Portuguesa (76 itens, 29 subescalas)
// ─────────────────────────────────────────────────────────────────────────────
// Fonte: COPSOQ-Manual Portugal 2013 (Silva, C. et al.)
// Versão recomendada para uso em saúde ocupacional (avaliação de riscos,
// planificação e inspeção). Validada com N=4162 trabalhadores portugueses.
// Itens invertidos: 42 e 45 (confiança horizontal/vertical).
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

const DIMS: [string, string, "positive" | "negative"][] = [
  ["exigencias_quantitativas", "Exigências quantitativas", "negative"],
  ["ritmo_trabalho", "Ritmo de trabalho", "negative"],
  ["exigencias_cognitivas", "Exigências cognitivas", "negative"],
  ["exigencias_emocionais", "Exigências emocionais", "negative"],
  ["influencia_trabalho", "Influência no trabalho", "positive"],
  ["possibilidades_desenvolvimento", "Possibilidades de desenvolvimento", "positive"],
  ["previsibilidade", "Previsibilidade", "positive"],
  ["transparencia_papel", "Transparência do papel laboral desempenhado", "positive"],
  ["recompensas", "Recompensas", "positive"],
  ["conflitos_laborais", "Conflitos de papéis laborais", "negative"],
  ["apoio_social_colegas", "Apoio social de colegas", "positive"],
  ["apoio_social_superiores", "Apoio social de superiores", "positive"],
  ["comunidade_social", "Comunidade social no trabalho", "positive"],
  ["qualidade_lideranca", "Qualidade da liderança", "positive"],
  ["confianca_horizontal", "Confiança horizontal", "positive"],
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

const ITEMS: InstrumentManifest["items"] = [
  // ── EXIGÊNCIAS QUANTITATIVAS (3 itens) ──
  {
    id: "vm_01",
    dimensionKey: "exigencias_quantitativas",
    text: "A sua carga de trabalho acumula-se por ser mal distribuída?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_02",
    dimensionKey: "exigencias_quantitativas",
    text: "Com que frequência não tem tempo para completar todas as tarefas do seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_03",
    dimensionKey: "exigencias_quantitativas",
    text: "Precisa fazer horas-extra?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── RITMO DE TRABALHO (1 item) ──
  {
    id: "vm_04",
    dimensionKey: "ritmo_trabalho",
    text: "Precisa trabalhar muito rapidamente?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── EXIGÊNCIAS COGNITIVAS (3 itens) ──
  {
    id: "vm_05",
    dimensionKey: "exigencias_cognitivas",
    text: "O seu trabalho exige a sua atenção constante?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_06",
    dimensionKey: "exigencias_cognitivas",
    text: "O seu trabalho requer que seja bom a propor novas ideias?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_07",
    dimensionKey: "exigencias_cognitivas",
    text: "O seu trabalho exige que tome decisões difíceis?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── EXIGÊNCIAS EMOCIONAIS (1 item) ──
  {
    id: "vm_08",
    dimensionKey: "exigencias_emocionais",
    text: "O seu trabalho exige emocionalmente de si?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── INFLUÊNCIA NO TRABALHO (4 itens) ──
  {
    id: "vm_09",
    dimensionKey: "influencia_trabalho",
    text: "Tem um elevado grau de influência no seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_10",
    dimensionKey: "influencia_trabalho",
    text: "Participa na escolha das pessoas com quem trabalha?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_11",
    dimensionKey: "influencia_trabalho",
    text: "Pode influenciar a quantidade de trabalho que lhe compete a si?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_12",
    dimensionKey: "influencia_trabalho",
    text: "Tem alguma influência sobre o tipo de tarefas que faz?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── POSSIBILIDADES DE DESENVOLVIMENTO (3 itens) ──
  {
    id: "vm_13",
    dimensionKey: "possibilidades_desenvolvimento",
    text: "O seu trabalho exige que tenha iniciativa?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_14",
    dimensionKey: "possibilidades_desenvolvimento",
    text: "O seu trabalho permite-lhe aprender coisas novas?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_15",
    dimensionKey: "possibilidades_desenvolvimento",
    text: "O seu trabalho permite-lhe usar as suas habilidades ou perícias?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── PREVISIBILIDADE (2 itens) ──
  {
    id: "vm_16",
    dimensionKey: "previsibilidade",
    text: "No seu local de trabalho, é informado com antecedência sobre decisões importantes, mudanças ou planos para o futuro?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_17",
    dimensionKey: "previsibilidade",
    text: "Recebe toda a informação de que necessita para fazer bem o seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── TRANSPARÊNCIA DO PAPEL (3 itens) ──
  {
    id: "vm_18",
    dimensionKey: "transparencia_papel",
    text: "O seu trabalho apresenta objectivos claros?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_19",
    dimensionKey: "transparencia_papel",
    text: "Sabe exactamente quais as suas responsabilidades?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_20",
    dimensionKey: "transparencia_papel",
    text: "Sabe exactamente o que é esperado de si?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── RECOMPENSAS (3 itens) ──
  {
    id: "vm_21",
    dimensionKey: "recompensas",
    text: "O seu trabalho é reconhecido e apreciado pela gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_22",
    dimensionKey: "recompensas",
    text: "A gerência do seu local de trabalho respeita-o?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_23",
    dimensionKey: "recompensas",
    text: "É tratado de forma justa no seu local de trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── CONFLITOS LABORAIS (3 itens) ──
  {
    id: "vm_24",
    dimensionKey: "conflitos_laborais",
    text: "Faz coisas no seu trabalho que uns concordam mas outros não?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_25",
    dimensionKey: "conflitos_laborais",
    text: "Por vezes tem que fazer coisas que deveriam ser feitas de outra maneira?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_26",
    dimensionKey: "conflitos_laborais",
    text: "Por vezes tem que fazer coisas que considera desnecessárias?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── APOIO SOCIAL DE COLEGAS (3 itens) ──
  {
    id: "vm_27",
    dimensionKey: "apoio_social_colegas",
    text: "Com que frequência tem ajuda e apoio dos seus colegas de trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_28",
    dimensionKey: "apoio_social_colegas",
    text: "Com que frequência os seus colegas estão dispostos a ouvi-lo(a) sobre os seus problemas de trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_29",
    dimensionKey: "apoio_social_colegas",
    text: "Com que frequência os seus colegas falam consigo acerca do seu desempenho laboral?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── APOIO SOCIAL DE SUPERIORES (3 itens) ──
  {
    id: "vm_30",
    dimensionKey: "apoio_social_superiores",
    text: "Com que frequência o seu superior imediato fala consigo sobre como está a decorrer o seu trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_31",
    dimensionKey: "apoio_social_superiores",
    text: "Com que frequência tem ajuda e apoio do seu superior imediato?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_32",
    dimensionKey: "apoio_social_superiores",
    text: "Com que frequência é que o seu superior imediato fala consigo em relação ao seu desempenho laboral?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── COMUNIDADE SOCIAL (3 itens) ──
  {
    id: "vm_33",
    dimensionKey: "comunidade_social",
    text: "Existe um bom ambiente de trabalho entre si e os seus colegas?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_34",
    dimensionKey: "comunidade_social",
    text: "Existe uma boa cooperação entre os colegas de trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_35",
    dimensionKey: "comunidade_social",
    text: "No seu local de trabalho sente-se parte de uma comunidade?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── QUALIDADE DA LIDERANÇA (4 itens) ──
  {
    id: "vm_36",
    dimensionKey: "qualidade_lideranca",
    text: "Oferece aos indivíduos e ao grupo boas oportunidades de desenvolvimento?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_37",
    dimensionKey: "qualidade_lideranca",
    text: "Dá prioridade à satisfação no trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_38",
    dimensionKey: "qualidade_lideranca",
    text: "É bom no planeamento do trabalho?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_39",
    dimensionKey: "qualidade_lideranca",
    text: "É bom a resolver conflitos?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── CONFIANÇA HORIZONTAL (3 itens) ──
  {
    id: "vm_40",
    dimensionKey: "confianca_horizontal",
    text: "Os funcionários ocultam informações uns dos outros?",
    scaleId: "copsoq_freq5",
    reverseScored: true,
  },
  {
    id: "vm_41",
    dimensionKey: "confianca_horizontal",
    text: "Os funcionários ocultam informação à gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: true,
  },
  {
    id: "vm_42",
    dimensionKey: "confianca_horizontal",
    text: "Os funcionários confiam uns nos outros de um modo geral?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── CONFIANÇA VERTICAL (3 itens) ──
  {
    id: "vm_43",
    dimensionKey: "confianca_vertical",
    text: "A gerência confia nos seus funcionários para fazerem o seu trabalho bem?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_44",
    dimensionKey: "confianca_vertical",
    text: "Confia na informação que lhe é transmitida pela gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_45",
    dimensionKey: "confianca_vertical",
    text: "A gerência oculta informação aos seus funcionários?",
    scaleId: "copsoq_freq5",
    reverseScored: true,
  },
  // ── JUSTIÇA E RESPEITO (3 itens) ──
  {
    id: "vm_46",
    dimensionKey: "justica_respeito",
    text: "Os conflitos são resolvidos de uma forma justa?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_47",
    dimensionKey: "justica_respeito",
    text: "As sugestões dos funcionários são tratadas de forma séria pela gerência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_48",
    dimensionKey: "justica_respeito",
    text: "O trabalho é igualmente distribuído pelos funcionários?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── AUTO-EFICÁCIA (2 itens) ──
  {
    id: "vm_49",
    dimensionKey: "auto_eficacia",
    text: "Sou sempre capaz de resolver problemas, se tentar o suficiente.",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_50",
    dimensionKey: "auto_eficacia",
    text: "É-me fácil seguir os meus planos e atingir os meus objectivos.",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── SIGNIFICADO DO TRABALHO (3 itens — escala intensidade) ──
  {
    id: "vm_51",
    dimensionKey: "significado_trabalho",
    text: "O seu trabalho tem algum significado para si?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_52",
    dimensionKey: "significado_trabalho",
    text: "Sente que o seu trabalho é importante?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_53",
    dimensionKey: "significado_trabalho",
    text: "Sente-se motivado e envolvido com o seu trabalho?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // ── COMPROMISSO (2 itens) ──
  {
    id: "vm_54",
    dimensionKey: "compromisso_local",
    text: "Gosta de falar com os outros sobre o seu local de trabalho?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_55",
    dimensionKey: "compromisso_local",
    text: "Sente que os problemas do seu local de trabalho são seus também?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // ── SATISFAÇÃO NO TRABALHO (4 itens) ──
  {
    id: "vm_56",
    dimensionKey: "satisfacao_trabalho",
    text: "As suas perspectivas de trabalho?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_57",
    dimensionKey: "satisfacao_trabalho",
    text: "As condições físicas do seu local de trabalho?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_58",
    dimensionKey: "satisfacao_trabalho",
    text: "A forma como as suas capacidades são utilizadas?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_59",
    dimensionKey: "satisfacao_trabalho",
    text: "O seu trabalho de uma forma global?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // ── INSEGURANÇA LABORAL (1 item) ──
  {
    id: "vm_60",
    dimensionKey: "inseguranca_laboral",
    text: "Sente-se preocupado em ficar desempregado?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // ── SAÚDE GERAL (1 item) ──
  {
    id: "vm_61",
    dimensionKey: "saude_geral",
    text: "Em geral, sente que a sua saúde é:",
    scaleId: "copsoq_saude_geral",
    reverseScored: false,
  },
  // ── CONFLITO TRABALHO-FAMÍLIA (3 itens) ──
  {
    id: "vm_62",
    dimensionKey: "conflito_trabalho_familia",
    text: "Sente que o seu trabalho lhe exige muita energia que acaba por afectar a sua vida privada negativamente?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_63",
    dimensionKey: "conflito_trabalho_familia",
    text: "Sente que o seu trabalho lhe exige muito tempo que acaba por afectar a sua vida privada negativamente?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  {
    id: "vm_64",
    dimensionKey: "conflito_trabalho_familia",
    text: "A sua família e os seus amigos dizem-lhe que trabalha demais?",
    scaleId: "copsoq_intens5",
    reverseScored: false,
  },
  // ── PROBLEMAS EM DORMIR (2 itens) ──
  {
    id: "vm_65",
    dimensionKey: "problemas_dormir",
    text: "Dificuldade a adormecer?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_66",
    dimensionKey: "problemas_dormir",
    text: "Acordou várias vezes durante a noite e depois não conseguia adormecer novamente?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── BURNOUT (2 itens) ──
  {
    id: "vm_67",
    dimensionKey: "burnout",
    text: "Fisicamente exausto?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_68",
    dimensionKey: "burnout",
    text: "Emocionalmente exausto?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── STRESS (2 itens) ──
  {
    id: "vm_69",
    dimensionKey: "stress",
    text: "Irritado?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_70",
    dimensionKey: "stress",
    text: "Ansioso?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── SINTOMAS DEPRESSIVOS (2 itens) ──
  {
    id: "vm_71",
    dimensionKey: "sintomas_depressivos",
    text: "Triste?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_72",
    dimensionKey: "sintomas_depressivos",
    text: "Falta de interesse por coisas quotidianas?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  // ── COMPORTAMENTOS OFENSIVOS (4 itens) ──
  {
    id: "vm_73",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido alvo de insultos ou provocações verbais?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_74",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a assédio sexual indesejado?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_75",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a ameaças de violência?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
  {
    id: "vm_76",
    dimensionKey: "comportamentos_ofensivos",
    text: "Tem sido exposto a violência física?",
    scaleId: "copsoq_freq5",
    reverseScored: false,
  },
];

export const COPSOQ2_MEDIO_PT: InstrumentManifest = {
  id: "copsoq2_medio_pt",
  code: "copsoq2_medio_pt_v1",
  name: "COPSOQ II — Versão Média Portuguesa",
  description:
    "Versão média do Copenhagen Psychosocial Questionnaire II, adaptação portuguesa " +
    "(Silva, C. et al., 2011). 29 subescalas, 76 itens. Versão recomendada para " +
    "uso em saúde ocupacional: avaliação de riscos, planificação e inspeção. " +
    "Validada com N=4162 trabalhadores portugueses.",
  version: "1.0.0",
  status: "in_review",
  variant: "medium",
  locale: "pt-PT",
  lifecycle: {
    state: "PARKED_SCIENTIFIC_RECONCILIATION",
    futureGate: "B-XL.2-MEDIUM-CANONICALIZATION",
    notes: "Não canônico e não elegível para produção até reconciliação científica explícita.",
  },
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
      "Escala normalizada 0-100 (original 1-5). " +
      "Itens invertidos: vm_40, vm_41, vm_45 (confiança horizontal/vertical). " +
      "Itens transcritos fielmente do manual oficial. " +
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
    "1.0.0 — itens reais da versão média portuguesa transcritos do manual oficial " +
      "(COPSOQ-Manual Portugal 2013). 76 itens, 29 subescalas. " +
      "Itens invertidos: vm_40, vm_41, vm_45.",
  ],
};
