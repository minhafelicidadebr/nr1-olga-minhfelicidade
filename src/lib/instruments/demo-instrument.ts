import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Instrumento de DEMONSTRAÇÃO (sintético) — status "demo".
// ─────────────────────────────────────────────────────────────────────────────
// ATENÇÃO: este NÃO é o COPSOQ nem qualquer instrumento validado. É um conjunto
// autoral de 16 dimensões-rótulo com 1 item genérico cada, criado apenas para
// demonstrar a UI e o motor de scoring com dados sintéticos. Não possui validação
// psicométrica e não pode ser usado para avaliação real (status != production_approved).
//
// O instrumento COPSOQ real será carregado por um manifesto separado, sob licença
// e revisão científica, quando disponível. Ref.: ADR-0001.
// ─────────────────────────────────────────────────────────────────────────────

const SCALE_5 = {
  id: "freq5_0_100",
  name: "Escala de percepção (5 pontos, 0–100)",
  type: "ordinal" as const,
  points: [
    { value: 0, label: "Nunca / muito ruim" },
    { value: 25, label: "Raramente" },
    { value: 50, label: "Às vezes" },
    { value: 75, label: "Frequentemente" },
    { value: 100, label: "Sempre / muito bom" },
  ],
};

// Dimensão: [key, label, help, polarity]
const DIMS: [string, string, string, "positive" | "negative"][] = [
  ["demandas_quantitativas", "Demandas quantitativas", "Volume e ritmo de trabalho.", "negative"],
  ["demandas_emocionais", "Demandas emocionais", "Carga emocional do trabalho.", "negative"],
  ["ritmo_de_trabalho", "Ritmo de trabalho", "Velocidade exigida.", "negative"],
  [
    "influencia_no_trabalho",
    "Influência no trabalho",
    "Autonomia sobre como/quando trabalhar.",
    "positive",
  ],
  [
    "possibilidade_de_desenvolvimento",
    "Possibilidade de desenvolvimento",
    "Aprendizagem e crescimento.",
    "positive",
  ],
  ["significado_do_trabalho", "Significado do trabalho", "Sentido percebido.", "positive"],
  ["previsibilidade", "Previsibilidade", "Informações sobre mudanças.", "positive"],
  ["reconhecimento", "Reconhecimento", "Valorização recebida.", "positive"],
  ["clareza_de_papel", "Clareza de papel", "Clareza sobre responsabilidades.", "positive"],
  ["apoio_social_colegas", "Apoio social de colegas", "Suporte da equipe.", "positive"],
  ["apoio_social_superiores", "Apoio social de superiores", "Suporte da liderança.", "positive"],
  ["qualidade_lideranca", "Qualidade da liderança", "Competência da gestão.", "positive"],
  ["justica_e_respeito", "Justiça e respeito", "Tratamento equitativo.", "positive"],
  ["confianca_vertical", "Confiança vertical", "Confiança na gestão.", "positive"],
  [
    "conflito_trabalho_familia",
    "Conflito trabalho-família",
    "Interferência na vida pessoal.",
    "negative",
  ],
  ["assedio_e_violencia", "Exposição a assédio/violência", "Frequência percebida.", "negative"],
];

export const DEMO_INSTRUMENT: InstrumentManifest = {
  id: "demo_percepcao",
  code: "demo_percepcao_v1",
  name: "Pesquisa de percepção (DEMO sintética)",
  description:
    "Instrumento sintético de demonstração. NÃO validado, NÃO é COPSOQ. Uso restrito a demos com dados fictícios.",
  version: "1.0.0",
  status: "demo",
  license: {
    name: "Autoral — demonstração",
    holder: "Instituto Felicidade Para Todos",
    source: "Conteúdo autoral criado para demonstração de UI/scoring.",
    adaptationNotes: "Não deriva de instrumento validado; sem equivalência psicométrica.",
  },
  scales: [SCALE_5],
  dimensions: DIMS.map(([key, label, help, polarity]) => ({ key, label, help, polarity })),
  items: DIMS.map(([key, label, help]) => ({
    id: `${key}__i1`,
    dimensionKey: key,
    text: `${label}: ${help}`,
    scaleId: SCALE_5.id,
    reverseScored: false,
  })),
  scoring: {
    method: "mean_by_dimension",
    normalizedRange: [0, 100],
    missingData: { minItemsPerDimension: 1, policy: "exclude" },
  },
  approvals: [],
  changelog: ["1.0.0 — versão inicial de demonstração (sintética, não validada)."],
};
