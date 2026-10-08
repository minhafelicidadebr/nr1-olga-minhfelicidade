import { describe, expect, it } from "vitest";
import { simulatePlanPrice } from "./services-pricing";

describe("services proposal simulation", () => {
  it("keeps canonical monthly prices", () => {
    expect(simulatePlanPrice("essencial", "monthly").monthlyEquivalentCents).toBe(49900);
    expect(simulatePlanPrice("profissional", "monthly").monthlyEquivalentCents).toBe(129900);
  });
  it("calculates proposed annual totals and savings in cents", () => {
    expect(simulatePlanPrice("essencial", "annual")).toEqual({ monthlyEquivalentCents: 42415, annualTotalCents: 508980, annualSavingsCents: 89820 });
    expect(simulatePlanPrice("profissional", "annual")).toEqual({ monthlyEquivalentCents: 110415, annualTotalCents: 1324980, annualSavingsCents: 233820 });
  });
  it("never invents an enterprise quote", () => {
    expect(simulatePlanPrice("enterprise", "annual").annualTotalCents).toBe(0);
  });
});