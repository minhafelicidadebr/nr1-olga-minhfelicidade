import { describe, it, expect } from "vitest";
import {
  suggestProbabilityFromSignal,
  riskLevel,
  riskLabel,
  canTransition,
  canApprove,
  DEFAULT_CRITERIA,
} from "./governance";
import type { ContextualRiskReview } from "./types";

describe("suggestProbabilityFromSignal — apoio à decisão (nunca final)", () => {
  it("sempre exige revisão humana", () => {
    expect(suggestProbabilityFromSignal(90).requiresHumanReview).toBe(true);
    expect(suggestProbabilityFromSignal(null).requiresHumanReview).toBe(true);
  });

  it("score alto (bom) sugere probabilidade baixa; score baixo sugere alta", () => {
    expect(suggestProbabilityFromSignal(85).suggested).toBe(1);
    expect(suggestProbabilityFromSignal(70).suggested).toBe(2);
    expect(suggestProbabilityFromSignal(55).suggested).toBe(3);
    expect(suggestProbabilityFromSignal(40).suggested).toBe(4);
    expect(suggestProbabilityFromSignal(10).suggested).toBe(5);
  });

  it("sinal ausente não sugere nada", () => {
    expect(suggestProbabilityFromSignal(null).suggested).toBeNull();
  });
});

describe("riskLevel / riskLabel", () => {
  it("nível é P×S", () => {
    expect(riskLevel(4, 4)).toBe(16);
    expect(riskLevel(1, 1)).toBe(1);
  });

  it("rótulos seguem as faixas dos critérios", () => {
    expect(riskLabel(3)).toBe("Trivial");
    expect(riskLabel(8)).toBe("Tolerável");
    expect(riskLabel(12)).toBe("Moderado");
    expect(riskLabel(16)).toBe("Substancial");
    expect(riskLabel(25)).toBe("Intolerável");
    expect(DEFAULT_CRITERIA.version).toBe("1.0.0");
  });
});

describe("canTransition — workflow", () => {
  it("permite draft→in_review→approved", () => {
    expect(canTransition("draft", "in_review")).toBe(true);
    expect(canTransition("in_review", "approved")).toBe(true);
  });
  it("bloqueia pular etapas e alterar aprovado", () => {
    expect(canTransition("draft", "approved")).toBe(false);
    expect(canTransition("approved", "draft")).toBe(false);
  });
  it("permite reabrir rejeitado", () => {
    expect(canTransition("rejected", "draft")).toBe(true);
  });
});

const base: ContextualRiskReview = {
  organizationId: "o",
  cycleId: "c",
  unitId: null,
  dimension: "demandas_emocionais",
  signalScore: 30,
  qualitative: "",
  activity: "",
  hazardSource: "",
  exposedGroup: "",
  potentialHarm: "",
  existingControls: "",
  controlEffectiveness: "low",
  proposedProbability: 4,
  proposedSeverity: 4,
  residualProbability: 3,
  residualSeverity: 4,
  criteriaVersion: "1.0.0",
  status: "in_review",
  reviewerName: null,
  decisionNotes: "",
  version: 1,
};

describe("canApprove — impede laudo automático", () => {
  it("rejeita aprovação sem revisor e contexto", () => {
    const r = canApprove(base);
    expect(r.ok).toBe(false);
    expect(r.missing).toContain("reviewerName");
    expect(r.missing).toContain("activity");
  });

  it("aprova quando revisor e contexto mínimo estão presentes", () => {
    const full: ContextualRiskReview = {
      ...base,
      reviewerName: "Dra. Fulana (SESMT)",
      activity: "Atendimento ao público",
      hazardSource: "Sobrecarga + metas",
      exposedGroup: "Equipe de call center",
      potentialHarm: "Esgotamento",
    };
    expect(canApprove(full).ok).toBe(true);
  });

  it("rejeita bandas fora de 1..5", () => {
    const bad = {
      ...base,
      reviewerName: "x",
      activity: "a",
      hazardSource: "h",
      exposedGroup: "g",
      potentialHarm: "p",
      proposedSeverity: 9 as never,
    };
    expect(canApprove(bad).missing).toContain("proposedSeverity");
  });
});
