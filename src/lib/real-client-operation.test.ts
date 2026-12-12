import { describe, expect, it } from "vitest";
import { canActivateRealCycle, hasReviewEvidence } from "./real-client-operation";
import type { PilotRuntimeState } from "./pilot-runtime-state";

const ready: PilotRuntimeState = {
  organization_id: "org", cycle_id: "cycle", cycle_status: "open", data_classification: "synthetic",
  instrument_version_id: "instrument", instrument_status: "production_approved", usage_scope: "real_worker_approved",
  activation_status: "approved", retention_policy_present: true, response_count: 0, k_threshold_reached: false,
  risk_engine: false, runtime_state: "PILOT_READY", blocking_reasons: ["ACTIVATION_REQUIRED"],
};
describe("ativação real explícita", () => {
  it("permite iniciar apenas o ciclo pronto com confirmação", () => {
    expect(canActivateRealCycle(ready, true)).toBe(true);
    expect(canActivateRealCycle(ready, false)).toBe(false);
  });
  it("bloqueia ciclos sem estado verificado ou já ativos", () => {
    expect(canActivateRealCycle(undefined, true)).toBe(false);
    expect(canActivateRealCycle({ ...ready, runtime_state: "PILOT_ACTIVE" }, true)).toBe(false);
  });
  it("bloqueia coleta em ciclo não aberto", () => {
    for (const cycle_status of ["draft", "closed", "archived"]) expect(canActivateRealCycle({ ...ready, cycle_status }, true)).toBe(false);
  });
  it("preserva aprovação humana, retenção e governança do instrumento", () => {
    expect(canActivateRealCycle({ ...ready, activation_status: "requested" }, true)).toBe(false);
    expect(canActivateRealCycle({ ...ready, retention_policy_present: false }, true)).toBe(false);
    expect(canActivateRealCycle({ ...ready, instrument_status: "demo" }, true)).toBe(false);
    expect(canActivateRealCycle({ ...ready, usage_scope: "synthetic_only" }, true)).toBe(false);
  });
  it("não ignora outros bloqueios", () => {
    expect(canActivateRealCycle({ ...ready, blocking_reasons: ["DPO_APPROVAL_REQUIRED"] }, true)).toBe(false);
  });
  it("exige referência e confirmação para registrar revisão", () => {
    expect(hasReviewEvidence("parecer-001", true)).toBe(true);
    expect(hasReviewEvidence("  ", true)).toBe(false);
    expect(hasReviewEvidence("parecer-001", false)).toBe(false);
  });
});
