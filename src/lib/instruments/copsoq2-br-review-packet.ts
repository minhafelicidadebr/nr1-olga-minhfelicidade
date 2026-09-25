// SCIENTIFIC_REVIEW_LINKS (SRL-1) — deterministic review packet
// ============================================================================
// Everything below is derived from the existing canonical manifest
// (COPSOQ2_BR_SHORT) and the existing evidence dossier
// (docs/COPSOQ_II_BR_SHORT_EVIDENCE.md). Nothing here is generated at
// runtime, by an LLM, or invented: it is a structured, reviewer-facing
// reprojection of content that already exists and is source-locked
// elsewhere in the repository. If the underlying manifest changes, this
// module changes with it — it does not carry a second copy of the 40
// questions; it reads them from COPSOQ2_BR_SHORT.items.
// ============================================================================

import {
  COPSOQ2_BR_SHORT,
  COPSOQ2_BR_SHORT_VERSION_ID,
  COPSOQ2_BR_SHORT_WORDING_SHA256,
} from "./copsoq2-br-short";

export type ReviewPacketReference = {
  title: string;
  year: string;
  source: string;
  url: string;
};

export type ReviewPacketDimensionSummary = {
  position: number;
  key: string;
  label: string;
  polarity: "positive" | "negative";
  itemIds: string[];
  scoreRange?: [number, number];
  occurrenceOnly: boolean;
};

export type ReviewPacketItemSummary = {
  id: string;
  dimensionKey: string;
  dimensionLabel: string;
  text: string;
  reverseScored: boolean;
};

export type ReviewPacketSectionSummary = {
  key: string;
  title: string;
  description: string;
  position: number;
};

/**
 * Human-readable, shortened hash for display: first 8 + last 6 hex chars.
 * The full hash remains available (and copyable) behind "Ver hash completo".
 */
export function humanizeReleaseHash(hash: string): string {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}

export const COPSOQ2_BR_SHORT_REVIEW_PACKET = {
  instrumentVersionId: COPSOQ2_BR_SHORT_VERSION_ID,
  name: COPSOQ2_BR_SHORT.name,
  version: COPSOQ2_BR_SHORT.version,
  locale: COPSOQ2_BR_SHORT.locale ?? "pt-BR",
  questionCount: COPSOQ2_BR_SHORT.items.length,
  dimensionCount: COPSOQ2_BR_SHORT.dimensions.length,
  releaseHash: COPSOQ2_BR_SHORT_WORDING_SHA256,

  // ── Etapa 1 · Entenda ──────────────────────────────────────────────────
  rationale: {
    fundamentacao:
      "O COPSOQ II-Br versão curta é a operacionalização brasileira de um " +
      "instrumento psicossocial internacional, com validação nacional " +
      "publicada e wording travado por fonte (source-lock), não editável " +
      "pela plataforma.",
    estrutura4023:
      "40 questões organizadas em 23 dimensões operacionais, distribuídas " +
      "em 7 seções temáticas (demandas, organização e conteúdo do trabalho, " +
      "relações interpessoais e liderança, interface trabalho-indivíduo, " +
      "capital social, saúde e bem-estar, comportamentos ofensivos).",
    usoNaPlataforma:
      "Nesta wave, o uso é restrito a dados sintéticos. Trabalhadores reais " +
      "permanecem bloqueados até que a governança científica e de licença " +
      "seja concluída fora deste fluxo.",
    limitesDeInterpretacao:
      "As bandas operacionais são sinais do instrumento, não diagnóstico, " +
      "conclusão jurídica, atribuição causal ou classificação final de " +
      "risco. Este link de revisão não avalia o software como um todo — " +
      "apenas o objeto científico identificado abaixo, na versão e hash " +
      "exibidos.",
  },

  // References are reprojected verbatim from src/lib/instruments/copsoq2-br-short.ts
  // (sourceLock.references) — the same 3 canonical DOIs/URLs used everywhere else.
  references: [
    {
      title: "Validação brasileira do COPSOQ II (2021)",
      year: "2021",
      source: "DOI 10.11606/s1518-8787.2021055003123",
      url: "https://doi.org/10.11606/s1518-8787.2021055003123",
    },
    {
      title: "Tese de doutorado UFSCar — wording final travado por fonte",
      year: "2019",
      source: "Repositório UFSCar",
      url: "https://repositorio.ufscar.br/handle/ufscar/11763",
    },
    {
      title: "Operacionalização de 23 dimensões e 40 questões (2026)",
      year: "2026",
      source: "DOI 10.1590/2317-6369/30925pt2026v51e21",
      url: "https://doi.org/10.1590/2317-6369/30925pt2026v51e21",
    },
  ] satisfies ReviewPacketReference[],

  // ── Etapa 2 · Revise ────────────────────────────────────────────────────
  reviewChecklist: [
    {
      key: "structure_40_23",
      label: "A estrutura de 40 questões e 23 dimensões está fundamentada",
    },
    {
      key: "items_match_version",
      label: "Os itens correspondem à versão brasileira apresentada",
    },
    {
      key: "item_dimension_mapping",
      label: "O mapeamento item → dimensão é adequado",
    },
    {
      key: "scale_coding",
      label: "As escalas e a codificação são coerentes",
    },
    {
      key: "interpretation_limits",
      label: "Os limites de interpretação estão adequados",
    },
    {
      key: "no_automatic_gro_conversion",
      label: "A ausência de conversão automática para risco GRO final é adequada",
    },
  ] as const,

  reviewChecklistOptions: ["adequate", "needs_adjustment", "not_adequate"] as const,

  limitations: [
    "As bandas operacionais não constituem diagnóstico, conclusão jurídica, " +
      "atribuição causal ou classificação de severidade em matriz AIHA.",
    "Não há benchmark normativo nacional brasileiro reivindicado nesta versão.",
    "Um sinal do COPSOQ não é convertido automaticamente em risco final do GRO; " +
      "a revisão contextual humana permanece obrigatória.",
    "Dados incompletos permanecem incompletos — não há imputação ou resposta inferida.",
  ],
} as const;

/** 7 seções, na ordem canônica do manifesto. */
export function getReviewPacketSections(): ReviewPacketSectionSummary[] {
  return (COPSOQ2_BR_SHORT.sections ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((s) => ({ key: s.key, title: s.title, description: s.description, position: s.position }));
}

/** 23 dimensões, na ordem canônica do manifesto. */
export function getReviewPacketDimensions(): ReviewPacketDimensionSummary[] {
  return COPSOQ2_BR_SHORT.dimensions
    .slice()
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((d) => ({
      position: d.position ?? 0,
      key: d.key,
      label: d.label,
      polarity: d.polarity,
      itemIds: COPSOQ2_BR_SHORT.items.filter((i) => i.dimensionKey === d.key).map((i) => i.id),
      scoreRange: d.scoreRange,
      occurrenceOnly: d.specialHandling?.kind === "offensive_occurrence",
    }));
}

/** 40 questões, na ordem canônica do manifesto. */
export function getReviewPacketItems(): ReviewPacketItemSummary[] {
  const dimLabelByKey = new Map(COPSOQ2_BR_SHORT.dimensions.map((d) => [d.key, d.label]));
  return COPSOQ2_BR_SHORT.items
    .slice()
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((i) => ({
      id: i.id,
      dimensionKey: i.dimensionKey,
      dimensionLabel: dimLabelByKey.get(i.dimensionKey) ?? i.dimensionKey,
      text: i.text,
      reverseScored: i.reverseScored,
    }));
}

export type ReviewChecklistKey =
  (typeof COPSOQ2_BR_SHORT_REVIEW_PACKET.reviewChecklist)[number]["key"];
export type ReviewChecklistValue =
  (typeof COPSOQ2_BR_SHORT_REVIEW_PACKET.reviewChecklistOptions)[number];
