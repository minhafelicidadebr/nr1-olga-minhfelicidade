import type { Band, ContextualRiskReview, RiskCriteria } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Risk Governance — funções puras (Onda 3)
// ─────────────────────────────────────────────────────────────────────────────
// IMPORTANTE: nada aqui converte automaticamente um score em risco final.
// `suggestProbabilityFromSignal` produz apenas uma SUGESTÃO de apoio à decisão,
// que o responsável pode aceitar, ajustar ou rejeitar. O risco só existe quando
// uma ContextualRiskReview é aprovada por um humano. Ref.: ADR-0003.
// ─────────────────────────────────────────────────────────────────────────────

/** Critérios padrão (v1) — faixas de nível de risco (P×S de 1 a 25). */
export const DEFAULT_CRITERIA: RiskCriteria = {
  version: "1.0.0",
  description:
    "Faixas AIHA-like para orientar a decisão humana. Não substituem julgamento contextual.",
  bands: [
    { max: 4, label: "Trivial" },
    { max: 8, label: "Tolerável" },
    { max: 12, label: "Moderado" },
    { max: 16, label: "Substancial" },
    { max: 25, label: "Intolerável" },
  ],
};

/**
 * Sugestão de probabilidade a partir do sinal (score 0–100, maior = melhor).
 * É apenas apoio à decisão. Retorna também um aviso de que exige revisão humana.
 * Convenção: score baixo (situação pior) => maior probabilidade de exposição.
 */
export function suggestProbabilityFromSignal(score: number | null): {
  suggested: Band | null;
  rationale: string;
  requiresHumanReview: true;
} {
  if (score == null || Number.isNaN(score)) {
    return {
      suggested: null,
      rationale: "Sem sinal suficiente (dados agregados insuficientes).",
      requiresHumanReview: true,
    };
  }
  const s = Math.max(0, Math.min(100, score));
  let suggested: Band;
  if (s >= 80) suggested = 1;
  else if (s >= 67) suggested = 2;
  else if (s >= 50) suggested = 3;
  else if (s >= 34) suggested = 4;
  else suggested = 5;
  return {
    suggested,
    rationale:
      "Sugestão de apoio baseada apenas no score agregado do instrumento. " +
      "A probabilidade final deve considerar atividade, fonte, exposição e controles.",
    requiresHumanReview: true,
  };
}

/** Nível de risco = Probabilidade × Severidade (1–25), a partir de valores humanos. */
export function riskLevel(probability: Band, severity: Band): number {
  return probability * severity;
}

/** Rótulo de um nível conforme os critérios fornecidos. */
export function riskLabel(level: number, criteria: RiskCriteria = DEFAULT_CRITERIA): string {
  for (const b of criteria.bands) {
    if (level <= b.max) return b.label;
  }
  return criteria.bands[criteria.bands.length - 1]?.label ?? "—";
}

/**
 * Validação de transição de status do workflow de revisão.
 * draft → in_review → (approved | rejected). rejected → draft (reabrir).
 */
const ALLOWED: Record<string, string[]> = {
  draft: ["in_review"],
  in_review: ["approved", "rejected"],
  approved: [],
  rejected: ["draft"],
};
export function canTransition(from: string, to: string): boolean {
  return (ALLOWED[from] ?? []).includes(to);
}

/**
 * Uma revisão só pode ser aprovada se tiver revisor, contexto mínimo preenchido
 * e valores de P×S definidos. Impede "laudo automático".
 */
export function canApprove(r: ContextualRiskReview): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!r.reviewerName?.trim()) missing.push("reviewerName");
  if (!r.activity?.trim()) missing.push("activity");
  if (!r.hazardSource?.trim()) missing.push("hazardSource");
  if (!r.exposedGroup?.trim()) missing.push("exposedGroup");
  if (!r.potentialHarm?.trim()) missing.push("potentialHarm");
  if (!isBand(r.proposedProbability)) missing.push("proposedProbability");
  if (!isBand(r.proposedSeverity)) missing.push("proposedSeverity");
  if (!isBand(r.residualProbability)) missing.push("residualProbability");
  if (!isBand(r.residualSeverity)) missing.push("residualSeverity");
  return { ok: missing.length === 0, missing };
}

function isBand(n: unknown): n is Band {
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
}
