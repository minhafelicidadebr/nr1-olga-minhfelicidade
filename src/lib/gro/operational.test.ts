import { describe, expect, it } from "vitest";
import {
  canTransitionReview,
  signalDecisionBoundary,
  type PsychosocialSignal,
} from "./operational";

const signal: PsychosocialSignal = {
  id: "signal",
  cycle_id: "cycle",
  dimension_position: 1,
  dimension_key: "demandas_quantitativas",
  dimension_label: "Demandas quantitativas",
  signal_kind: "dimension_sum_mean",
  mean_score: 6,
  occurrence_present: null,
  n_responses: 5,
  source_lock: "6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97",
  aggregate_hash: "synthetic",
};

describe("operational GRO boundary", () => {
  it("never maps a COPSOQ signal into final risk fields", () => {
    expect(signalDecisionBoundary(signal)).toMatchObject({
      probability: null,
      severity: null,
      riskClassification: null,
      requiresContext: true,
    });
  });

  it("enforces the explicit human-review sequence", () => {
    expect(canTransitionReview("draft", "context_required")).toBe(true);
    expect(canTransitionReview("context_required", "technical_review")).toBe(true);
    expect(canTransitionReview("technical_review", "approved")).toBe(true);
    expect(canTransitionReview("draft", "approved")).toBe(false);
    expect(canTransitionReview("approved", "draft")).toBe(false);
  });
});
