import { describe, expect, it } from "vitest";
import {
  CATALOG,
  SERVICE_CODES,
  formatReferenceInvestment,
  getConditionalServices,
  getDefinedLayerAServices,
  getJourneyInvestmentSummary,
  toGatedServiceView,
  type AvailableService,
} from "./services-catalog";

describe("services catalog", () => {
  it("keeps exactly the seven typed service codes", () => {
    expect(Object.keys(CATALOG)).toEqual([...SERVICE_CODES]);
    expect(getDefinedLayerAServices().map((service) => service.code)).toEqual(["A1", "A2", "A3"]);
    expect(getConditionalServices().map((service) => service.code)).toEqual([
      "B1",
      "B2",
      "B3",
      "B4",
    ]);
  });

  it("keeps the catalog reference investments and limits", () => {
    const available = getDefinedLayerAServices();
    expect(available.map((service) => service.referenceInvestmentCents)).toEqual([
      990000, 1990000, 790000,
    ]);
    expect(available.slice(0, 2).map((service) => service.maxCollaborators)).toEqual([200, 200]);
    expect(available[2].maxCollaborators).toBeUndefined();
    expect(formatReferenceInvestment(available[0])).toMatch(/R\$\s*9\.900/);
  });

  it("keeps A2 qualification and A3 diligence boundaries in the catalog", () => {
    expect(CATALOG.A2.prerequisites).toContain(
      "A1 concluído ou evidência equivalente validada em qualificação assistida",
    );
    expect(CATALOG.A3.description).toMatch(/procurement/i);
    expect(CATALOG.A3.description).toMatch(/jurídico/i);
    expect(CATALOG.A3.description).toMatch(/compliance/i);
  });

  it("derives the journey sums from the three reference values", () => {
    expect(getJourneyInvestmentSummary()).toEqual([
      expect.objectContaining({ label: "A1 + A2", totalCents: 2980000 }),
      expect.objectContaining({ label: "A1 + A2 + A3", totalCents: 3770000 }),
    ]);
  });

  it("does not expose a public price or duration for conditional services", () => {
    for (const service of getConditionalServices()) {
      const view = toGatedServiceView(service);
      expect(view).toMatchObject({
        code: service.code,
        commercialStatus: "gated_no_public_offer",
        dataBoundary:
          "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.",
      });
      expect(view).not.toHaveProperty("referenceInvestmentCents");
      expect(view).not.toHaveProperty("duration");
      expect(view).not.toHaveProperty("deliverables");
      expect(view.description).not.toMatch(/campanha real|scoring produtivo/i);
    }
  });

  it("keeps available service formatting type-safe", () => {
    const service: AvailableService = CATALOG.A1;
    expect(service.commercialNote).toBe("assisted_lead");
  });
});
