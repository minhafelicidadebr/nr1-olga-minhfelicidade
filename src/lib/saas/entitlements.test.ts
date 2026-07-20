import { describe, it, expect } from "vitest";
import { resolveEntitlements, hasFeature, withinLimit } from "./entitlements";
import { PLANS, getPlan } from "./plans";

describe("resolveEntitlements — fail-closed", () => {
  it("trial e active autorizam recursos do plano", () => {
    expect(resolveEntitlements("essencial", "trial").active).toBe(true);
    expect(resolveEntitlements("essencial", "active").active).toBe(true);
  });

  it("past_due / paused / canceled travam recursos", () => {
    for (const s of ["past_due", "paused", "canceled"]) {
      const e = resolveEntitlements("profissional", s);
      expect(e.active).toBe(false);
      expect(e.limits.maxActiveCycles).toBe(0);
      expect(e.features.documents).toBe(false);
    }
  });

  it("status desconhecido é tratado como travado", () => {
    expect(resolveEntitlements("essencial", "banana").active).toBe(false);
  });

  it("plano desconhecido cai para trial", () => {
    expect(resolveEntitlements("inexistente", "trial").planCode).toBe("trial");
  });
});

describe("hasFeature / withinLimit", () => {
  it("hasFeature respeita ativo + flag do plano", () => {
    const active = resolveEntitlements("profissional", "active");
    expect(hasFeature(active, "executiveDashboard")).toBe(true);
    const locked = resolveEntitlements("profissional", "canceled");
    expect(hasFeature(locked, "executiveDashboard")).toBe(false);
  });

  it("trial não tem benchmark nem dashboard executivo", () => {
    const t = resolveEntitlements("trial", "trial");
    expect(hasFeature(t, "benchmark")).toBe(false);
    expect(hasFeature(t, "executiveDashboard")).toBe(false);
  });

  it("withinLimit bloqueia ao atingir o teto e quando inativo", () => {
    const ent = resolveEntitlements("essencial", "active"); // maxActiveCycles = 3
    expect(withinLimit(ent, "maxActiveCycles", 2)).toBe(true);
    expect(withinLimit(ent, "maxActiveCycles", 3)).toBe(false);
    const locked = resolveEntitlements("essencial", "canceled");
    expect(withinLimit(locked, "maxActiveCycles", 0)).toBe(false);
  });
});

describe("catálogo de planos", () => {
  it("trial é gratuito e restrito", () => {
    expect(PLANS.trial.monthlyPriceCents).toBe(0);
    expect(getPlan("trial").limits.maxActiveCycles).toBe(1);
  });
});
