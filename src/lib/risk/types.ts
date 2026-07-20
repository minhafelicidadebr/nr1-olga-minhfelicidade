// ─────────────────────────────────────────────────────────────────────────────
// Risk Governance — modelo de domínio (Onda 3)
// ─────────────────────────────────────────────────────────────────────────────
// Separa explicitamente:
//   (1) SINAL do instrumento (score psicométrico, produzido em src/lib/instruments)
//   (2) CLASSIFICAÇÃO de risco (decisão humana contextual, revisada e versionada).
//
// A probabilidade e a severidade finais NÃO são derivadas automaticamente da média
// das respostas. Elas são decididas por um responsável, com base no contexto
// (atividade, fonte, exposição, agravos, controles, eficácia). Ref.: ADR-0003,
// PLANO §7.2.
// ─────────────────────────────────────────────────────────────────────────────

export const RISK_REVIEW_STATUS = ["draft", "in_review", "approved", "rejected"] as const;
export type RiskReviewStatus = (typeof RISK_REVIEW_STATUS)[number];

/** Eficácia de controles existentes. */
export const CONTROL_EFFECTIVENESS = ["none", "low", "medium", "high"] as const;
export type ControlEffectiveness = (typeof CONTROL_EFFECTIVENESS)[number];

/** Escalas 1–5 (AIHA-like), definidas pelo humano — nunca inferidas do score. */
export type Band = 1 | 2 | 3 | 4 | 5;

/**
 * Revisão contextual de risco — o workflow humano de 12 passos (PLANO §7.2).
 * Os campos "proposed_*" e "residual_*" são preenchidos por pessoas.
 */
export type ContextualRiskReview = {
  id?: string;
  organizationId: string;
  cycleId: string;
  unitId: string | null;
  dimension: string;

  // (1) sinal psicométrico — apenas referência, não determina o risco.
  signalScore: number | null;

  // (2..8) contexto qualitativo definido por humanos.
  qualitative: string; // dado qualitativo / escuta
  activity: string; // atividade de trabalho
  hazardSource: string; // fonte / circunstância
  exposedGroup: string; // grupo exposto
  potentialHarm: string; // possíveis agravos
  existingControls: string; // controles existentes
  controlEffectiveness: ControlEffectiveness;

  // (9) proposta de Probabilidade × Severidade (decisão humana).
  proposedProbability: Band;
  proposedSeverity: Band;

  // risco residual após controles propostos (decisão humana).
  residualProbability: Band;
  residualSeverity: Band;

  // (10..12) revisão, aprovação e versão.
  criteriaVersion: string;
  status: RiskReviewStatus;
  reviewerName: string | null;
  decisionNotes: string;
  version: number;
};

/** Critérios versionados de classificação (matriz e faixas). */
export type RiskCriteria = {
  version: string;
  description: string;
  /** Rótulos por faixa de nível (P×S, 1–25). */
  bands: { max: number; label: string }[];
};
