import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// COPSOQ II — ESQUELETO (status "draft") — Fase 1 do desbloqueio do piloto
// ─────────────────────────────────────────────────────────────────────────────
// ATENÇÃO / REGRA INEGOCIÁVEL:
//   * Este arquivo contém APENAS a ESTRUTURA (taxonomia de dimensões, escalas,
//     scoring) — que é conhecimento público/factual do modelo COPSOQ.
//   * Os TEXTOS DOS ITENS são PLACEHOLDERS. NÃO invente perguntas. Cada item
//     deve ser preenchido a partir do questionário COPSOQ II OFICIAL LICENCIADO.
//   * A licença abaixo está com campos a preencher — obtenha via COPSOQ
//     International Network / NRCWE (copsoq@nfa.dk) antes de qualquer uso real.
//   * Status = "draft". NUNCA será usável em campanha real até:
//       1) itens reais preenchidos (assertNotDemoContent),
//       2) licença válida (assertLicenseEvidence),
//       3) 2 revisores científicos distintos aprovarem (assertApprovalsSufficient),
//       4) transição para "production_approved".
//   Ver: docs/COPSOQ_ONBOARDING.md, docs/PILOTO_DESBLOQUEIO.md, ADR-0001.
// ─────────────────────────────────────────────────────────────────────────────

const PLACEHOLDER = "[ITEM LICENCIADO — preencher a partir do questionário COPSOQ II oficial]";

// Escala de resposta padrão do COPSOQ (5 pontos). A rotulagem exata e a
// normalização definitiva vêm com o manual licenciado — ajustar quando obtido.
const SCALE_FREQ_5 = {
  id: "copsoq_freq5_0_100",
  name: "Frequência (5 pontos, normalizado 0–100)",
  type: "ordinal" as const,
  points: [
    { value: 0, label: "Nunca/quase nunca" },
    { value: 25, label: "Raramente" },
    { value: 50, label: "Às vezes" },
    { value: 75, label: "Frequentemente" },
    { value: 100, label: "Sempre" },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Taxonomia de dimensões do COPSOQ II (estrutura factual pública).
// [key, label, help, polarity]
// polarity "negative" = valor maior é desfavorável (invertido no scoring).
// ─────────────────────────────────────────────────────────────────────────────
const DIMS: [string, string, string, "positive" | "negative"][] = [
  // Demandas no trabalho
  ["demandas_quantitativas", "Demandas quantitativas", "Volume e ritmo de trabalho.", "negative"],
  ["ritmo_trabalho", "Ritmo de trabalho", "Intensidade/velocidade exigida.", "negative"],
  ["demandas_cognitivas", "Demandas cognitivas", "Exigência cognitiva.", "negative"],
  ["demandas_emocionais", "Demandas emocionais", "Carga emocional do trabalho.", "negative"],
  // Organização do trabalho e conteúdo
  [
    "influencia_trabalho",
    "Influência no trabalho",
    "Autonomia sobre o próprio trabalho.",
    "positive",
  ],
  [
    "possibilidades_desenvolvimento",
    "Possibilidades de desenvolvimento",
    "Aprendizagem/crescimento.",
    "positive",
  ],
  ["significado_trabalho", "Significado do trabalho", "Sentido percebido do trabalho.", "positive"],
  [
    "compromisso_local",
    "Compromisso com o local de trabalho",
    "Vínculo com a organização.",
    "positive",
  ],
  // Relações interpessoais e liderança
  ["previsibilidade", "Previsibilidade", "Informação sobre mudanças.", "positive"],
  ["recompensas", "Recompensas / reconhecimento", "Valorização recebida.", "positive"],
  ["clareza_papel", "Clareza de papel", "Clareza sobre responsabilidades.", "positive"],
  ["conflitos_papel", "Conflitos de papel", "Exigências contraditórias.", "negative"],
  ["qualidade_lideranca", "Qualidade da liderança", "Competência da gestão.", "positive"],
  ["apoio_social_superiores", "Apoio social de superiores", "Suporte da liderança.", "positive"],
  ["apoio_social_colegas", "Apoio social de colegas", "Suporte da equipe.", "positive"],
  ["comunidade_social", "Comunidade social no trabalho", "Senso de coletivo.", "positive"],
  // Interface trabalho-indivíduo
  ["inseguranca_trabalho", "Insegurança no trabalho", "Medo de perder o emprego.", "negative"],
  ["satisfacao_trabalho", "Satisfação no trabalho", "Satisfação geral.", "positive"],
  [
    "conflito_trabalho_familia",
    "Conflito trabalho-família",
    "Interferência na vida pessoal.",
    "negative",
  ],
  // Valores no local de trabalho
  ["confianca_vertical", "Confiança vertical", "Confiança na gestão.", "positive"],
  ["confianca_horizontal", "Confiança horizontal", "Confiança entre colegas.", "positive"],
  ["justica_respeito", "Justiça e respeito", "Tratamento equitativo.", "positive"],
  // Saúde e bem-estar
  ["saude_geral", "Saúde geral autopercebida", "Autoavaliação de saúde.", "positive"],
  ["burnout", "Burnout", "Exaustão física/emocional.", "negative"],
  ["estresse", "Estresse", "Nível de estresse percebido.", "negative"],
  ["problemas_sono", "Problemas de sono", "Dificuldades de sono.", "negative"],
  // Comportamentos ofensivos
  ["assedio_sexual", "Assédio sexual", "Exposição a assédio sexual.", "negative"],
  ["ameacas_violencia", "Ameaças de violência", "Exposição a ameaças.", "negative"],
  ["violencia_fisica", "Violência física", "Exposição a violência física.", "negative"],
  ["bullying", "Bullying / assédio moral", "Exposição a assédio moral.", "negative"],
];

export const COPSOQ2_REAL: InstrumentManifest = {
  id: "copsoq2_br",
  code: "copsoq2_br_v0",
  name: "COPSOQ II (esqueleto — não licenciado)",
  description:
    "ESQUELETO estrutural do COPSOQ II para preenchimento após licenciamento. " +
    "Itens são placeholders; não usar em coleta real até status production_approved.",
  version: "0.1.0-draft",
  status: "draft",
  license: {
    name: "COPSOQ II — [PREENCHER número/tipo de licença]",
    holder: "[PREENCHER titular da licença]",
    source: "COPSOQ International Network / NRCWE (Dinamarca) — copsoq@nfa.dk",
    url: "https://www.copsoq-network.org/",
    adaptationNotes:
      "PENDENTE: obter licença, preencher itens oficiais e validar adaptação PT-BR. " +
      "Estrutura de dimensões é taxonomia pública; textos de itens são propriedade licenciada.",
  },
  scales: [SCALE_FREQ_5],
  dimensions: DIMS.map(([key, label, help, polarity]) => ({ key, label, help, polarity })),
  // 1 item placeholder por dimensão (o schema exige >= 1 item/dimensão).
  // Ao licenciar, substituir por TODOS os itens reais de cada dimensão.
  items: DIMS.map(([key]) => ({
    id: `${key}__i1`,
    dimensionKey: key,
    text: PLACEHOLDER,
    scaleId: SCALE_FREQ_5.id,
    reverseScored: false,
  })),
  scoring: {
    method: "mean_by_dimension",
    normalizedRange: [0, 100],
    // COPSOQ II tipicamente exige metade+1 dos itens respondidos por dimensão;
    // ajustar minItemsPerDimension quando os itens reais forem inseridos.
    missingData: { minItemsPerDimension: 1, policy: "exclude" },
  },
  approvals: [],
  changelog: [
    "0.1.0-draft — esqueleto estrutural (taxonomia de dimensões COPSOQ II). " +
      "Itens são placeholders; licença e revisão científica pendentes.",
  ],
};
