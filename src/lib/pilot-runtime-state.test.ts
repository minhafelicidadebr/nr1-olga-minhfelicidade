import { describe, expect, it } from "vitest";
import {
  PILOT_RUNTIME_STATES,
  BLOCKING_REASON_CODES,
  RUNTIME_STATE_BANNER,
  RUNTIME_STATE_LABEL,
  BLOCKING_REASON_LABEL,
} from "./pilot-runtime-state";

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
