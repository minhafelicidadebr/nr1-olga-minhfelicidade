export const REVIEW_STATUS = [
  "draft",
  "context_required",
  "technical_review",
  "approved",
  "superseded",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUS)[number];

export const ACTION_STATUS = [
  "planned",
  "in_progress",
  "implemented",
  "effectiveness_reviewed",
  "closed",
  "blocked",
] as const;
export type ActionStatus = (typeof ACTION_STATUS)[number];

export const CONTROL_HIERARCHY = [
  "elimination",
  "substitution",
  "engineering_organizational",
  "administrative",
  "ppe",
  "support",
] as const;
export type ControlHierarchy = (typeof CONTROL_HIERARCHY)[number];

const REVIEW_TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  draft: ["context_required"],
  context_required: ["technical_review"],
  technical_review: ["approved"],
  approved: ["superseded"],
  superseded: [],
};

export function canTransitionReview(from: ReviewStatus, to: ReviewStatus): boolean {
  return REVIEW_TRANSITIONS[from].includes(to);
}

export type PsychosocialSignal = {
  id: string;
  cycle_id: string;
  dimension_position: number;
  dimension_key: string;
  dimension_label: string;
  signal_kind: "dimension_sum_mean" | "offensive_occurrence";
  mean_score: number | null;
  occurrence_present: boolean | null;
  n_responses: number;
  source_lock: string;
  aggregate_hash: string;
};

export function signalDecisionBoundary(signal: PsychosocialSignal) {
  return {
    probability: null,
    severity: null,
    riskClassification: null,
    requiresContext: true as const,
    rationale:
      "O sinal COPSOQ organiza evidência, mas não determina probabilidade, severidade ou risco GRO.",
  };
}
