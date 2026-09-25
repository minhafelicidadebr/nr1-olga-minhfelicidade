import { describe, expect, it } from "vitest";
import {
  PILOT_RUNTIME_STATES,
  BLOCKING_REASON_CODES,
  RUNTIME_STATE_BANNER,
  RUNTIME_STATE_LABEL,
  BLOCKING_REASON_LABEL,
  INSTRUMENT_BLOCKER_CODES,
  INSTRUMENT_BLOCKER_LABEL,
  deriveReadinessChecklist,
  nextBestAction,
  type PilotRuntimeState,
} from "./pilot-runtime-state";

function makeState(overrides: Partial<PilotRuntimeState> = {}): PilotRuntimeState {
  return {
    organization_id: "org-1",
    cycle_id: "cycle-1",
    cycle_status: "open",
    data_classification: "synthetic",
    instrument_version_id: null,
    instrument_status: null,
    usage_scope: null,
    activation_status: null,
    retention_policy_present: false,
    response_count: 0,
    k_threshold_reached: false,
    risk_engine: false,
    runtime_state: "DEMO_SYNTHETIC",
    blocking_reasons: [],
    ...overrides,
  };
}

describe("instrument promotion eligibility — mapping completeness", () => {
  it("has a reason and a resolver for every documented blocker code", () => {
    for (const code of INSTRUMENT_BLOCKER_CODES) {
      expect(INSTRUMENT_BLOCKER_LABEL[code]).toBeDefined();
      expect(INSTRUMENT_BLOCKER_LABEL[code].reason.length).toBeGreaterThan(0);
      expect(INSTRUMENT_BLOCKER_LABEL[code].resolver.length).toBeGreaterThan(0);
    }
  });

  it("never claims engineering is the resolver for scientific/license blockers", () => {
    const scientificOrLicenseCodes = [
      "INSUFFICIENT_SCIENTIFIC_APPROVALS",
      "STALE_SCIENTIFIC_APPROVALS",
      "METHODOLOGICAL_RATIONALE_REQUIRED",
      "LICENSE_DECISION_REQUIRED",
      "LICENSE_NOT_PERMITTED",
    ] as const;
    for (const code of scientificOrLicenseCodes) {
      expect(INSTRUMENT_BLOCKER_LABEL[code].resolver.toLowerCase()).not.toContain("engenharia");
    }
  });
});

describe("pilot-runtime-state — mapping completeness", () => {
  it("has a banner entry for every runtime state", () => {
    for (const state of PILOT_RUNTIME_STATES) {
      expect(RUNTIME_STATE_BANNER[state]).toBeDefined();
      expect(RUNTIME_STATE_BANNER[state].label.length).toBeGreaterThan(0);
      expect(RUNTIME_STATE_BANNER[state].message.length).toBeGreaterThan(0);
    }
  });

  it("has a short label for every runtime state", () => {
    for (const state of PILOT_RUNTIME_STATES) {
      expect(RUNTIME_STATE_LABEL[state]).toBeDefined();
      expect(RUNTIME_STATE_LABEL[state].length).toBeGreaterThan(0);
    }
  });

  it("has an actionable explanation for every blocking reason code", () => {
    for (const code of BLOCKING_REASON_CODES) {
      expect(BLOCKING_REASON_LABEL[code]).toBeDefined();
      expect(BLOCKING_REASON_LABEL[code].length).toBeGreaterThan(0);
    }
  });

  it("never removes the synthetic safety message for DEMO_SYNTHETIC", () => {
    expect(RUNTIME_STATE_BANNER.DEMO_SYNTHETIC.message).toMatch(/dados reais/i);
  });

  it("PILOT_ACTIVE banner communicates real-worker collection is enabled under governance", () => {
    expect(RUNTIME_STATE_BANNER.PILOT_ACTIVE.message).toMatch(/consentimento/i);
    expect(RUNTIME_STATE_BANNER.PILOT_ACTIVE.tone).toBe("active");
  });

  it("PILOT_REVOKED and PILOT_CLOSED both communicate collection is unavailable", () => {
    expect(RUNTIME_STATE_BANNER.PILOT_REVOKED.tone).toBe("closed");
    expect(RUNTIME_STATE_BANNER.PILOT_CLOSED.tone).toBe("closed");
  });

  it("preparation-family states all keep collection reported as blocked", () => {
    for (const state of [
      "PILOT_PREPARATION",
      "PILOT_REQUESTED",
      "PILOT_APPROVED",
      "PILOT_READY",
    ] as const) {
      expect(RUNTIME_STATE_BANNER[state].tone).toBe("preparing");
      expect(RUNTIME_STATE_BANNER[state].message).toMatch(/bloqueada/i);
    }
  });
});

describe("deriveReadinessChecklist — derived from persisted state only", () => {
  it("scenario A: synthetic demo cycle shows no accidental readiness beyond org/cycle", () => {
    const items = deriveReadinessChecklist(makeState());
    const byKey = Object.fromEntries(items.map((i) => [i.key, i.status]));
    expect(byKey.organization).toBe("READY");
    expect(byKey.cycle).toBe("READY");
    expect(byKey.instrument).toBe("NOT_CONFIGURED");
    expect(byKey.retention).toBe("NOT_CONFIGURED");
    expect(byKey.approval).toBe("NOT_CONFIGURED");
  });

  it("scenario B: missing retention policy is reported as NOT_CONFIGURED, not READY", () => {
    const items = deriveReadinessChecklist(
      makeState({ activation_status: "approved", retention_policy_present: false }),
    );
    expect(items.find((i) => i.key === "retention")?.status).toBe("NOT_CONFIGURED");
  });

  it("scenario C: instrument bound but not governed shows PENDING, not READY", () => {
    const items = deriveReadinessChecklist(
      makeState({
        instrument_version_id: "instr-1",
        instrument_status: "in_review",
        usage_scope: "synthetic_only",
      }),
    );
    expect(items.find((i) => i.key === "instrument")?.status).toBe("PENDING");
  });

  it("instrument fully governed shows READY", () => {
    const items = deriveReadinessChecklist(
      makeState({
        instrument_version_id: "instr-1",
        instrument_status: "production_approved",
        usage_scope: "real_worker_approved",
      }),
    );
    expect(items.find((i) => i.key === "instrument")?.status).toBe("READY");
  });

  it("scenario E: requested activation shows PENDING approval, not READY", () => {
    const items = deriveReadinessChecklist(makeState({ activation_status: "requested" }));
    expect(items.find((i) => i.key === "approval")?.status).toBe("PENDING");
  });

  it("scenario F: approved activation shows READY approval", () => {
    const items = deriveReadinessChecklist(makeState({ activation_status: "approved" }));
    expect(items.find((i) => i.key === "approval")?.status).toBe("READY");
  });
});

describe("nextBestAction — single contextual CTA, never competing options", () => {
  it("scenario A: synthetic demo has no real-pilot action to suggest", () => {
    expect(nextBestAction(makeState({ runtime_state: "DEMO_SYNTHETIC" }))).not.toMatch(/ativa/i);
  });

  it("scenario B: approved but missing retention names that specific gap", () => {
    const action = nextBestAction(
      makeState({ runtime_state: "PILOT_APPROVED", retention_policy_present: false }),
    );
    expect(action).toMatch(/retenção/i);
  });

  it("scenario C: approved with retention but instrument not production-approved names that gap", () => {
    const action = nextBestAction(
      makeState({
        runtime_state: "PILOT_APPROVED",
        retention_policy_present: true,
        instrument_status: "in_review",
      }),
    );
    expect(action).toMatch(/produção/i);
  });

  it("scenario G: PILOT_READY explicitly names activation as a pending human gate, not an automatic step", () => {
    const action = nextBestAction(makeState({ runtime_state: "PILOT_READY" }));
    expect(action).toMatch(/pronto para ativação/i);
    expect(action).toMatch(/autorização humana/i);
  });
});
