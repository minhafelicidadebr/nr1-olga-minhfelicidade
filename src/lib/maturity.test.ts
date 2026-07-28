import { describe, it, expect } from "vitest";
import { computeMaturity, type MaturityInput } from "./maturity";

const EMPTY: MaturityInput = {
  cyclesTotal: 0,
  cyclesOpen: 0,
  cyclesClosed: 0,
  responsesTotal: 0,
  invitationsTotal: 0,
  invitationsUses: 0,
  actionsTotal: 0,
  actionsDone: 0,
  actionsWithOwner: 0,
  controlsAdopted: 0,
  controlsCatalog: 0,
  docsGenerated: 0,
};

describe("computeMaturity", () => {
  it("organização sem dados fica no nível 1 (Inicial)", () => {
    const r = computeMaturity(EMPTY);
    expect(r.level).toBe(1);
    expect(r.levelLabel).toBe("Inicial");
    expect(r.score).toBeGreaterThanOrEqual(0);
  });

  it("eixo de ergonomia é data-driven, sem placeholder fixo (Onda 15)", () => {
    // Antes o eixo era hardcoded em 20 (EVD-C-030 / Lente 13). Agora vem do
    // checklist NR-17: ausente => 0 com hint explícito de "não avaliado".
    const ergonomia = computeMaturity(EMPTY).axes.find((a) => a.key === "ergonomia");
    expect(ergonomia?.score).toBe(0);
    expect(ergonomia?.score).not.toBe(20);
    expect(ergonomia?.hint).toMatch(/não avaliado/i);
  });

  it("score permanece no intervalo 0-100", () => {
    const full: MaturityInput = {
      ...EMPTY,
      cyclesTotal: 5,
      cyclesOpen: 2,
      cyclesClosed: 3,
      responsesTotal: 200,
      invitationsTotal: 20,
      invitationsUses: 200,
      actionsTotal: 10,
      actionsDone: 10,
      actionsWithOwner: 10,
      controlsAdopted: 27,
      controlsCatalog: 27,
      docsGenerated: 5,
    };
    const r = computeMaturity(full);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.level).toBeGreaterThanOrEqual(1);
    expect(r.level).toBeLessThanOrEqual(5);
  });
});
