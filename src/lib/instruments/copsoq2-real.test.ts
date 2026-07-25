import { describe, expect, it } from "vitest";
import { COPSOQ2_REAL } from "./copsoq2-real";
import { validateManifest } from "./registry";
import { InstrumentManifestSchema } from "./types";

describe("COPSOQ2_REAL (esqueleto)", () => {
  it("valida contra o schema do manifesto", () => {
    expect(() => validateManifest(COPSOQ2_REAL)).not.toThrow();
  });

  it("está em status draft (nunca demo nem production_approved)", () => {
    expect(COPSOQ2_REAL.status).toBe("draft");
  });

  it("não tem aprovações ainda (revisão científica pendente)", () => {
    expect(COPSOQ2_REAL.approvals).toHaveLength(0);
  });

  it("cobre a taxonomia esperada do COPSOQ II (>= 25 dimensões)", () => {
    expect(COPSOQ2_REAL.dimensions.length).toBeGreaterThanOrEqual(25);
  });

  it("tem exatamente 1 item por dimensão (esqueleto)", () => {
    const dimKeys = new Set(COPSOQ2_REAL.dimensions.map((d) => d.key));
    expect(COPSOQ2_REAL.items).toHaveLength(dimKeys.size);
    for (const dk of dimKeys) {
      expect(COPSOQ2_REAL.items.filter((i) => i.dimensionKey === dk)).toHaveLength(1);
    }
  });

  it("TODOS os itens são placeholders (nenhum conteúdo científico inventado)", () => {
    for (const item of COPSOQ2_REAL.items) {
      expect(item.text).toContain("[ITEM LICENCIADO");
    }
  });

  it("a licença está pendente de preenchimento (não afirma posse indevida)", () => {
    expect(COPSOQ2_REAL.license.holder).toContain("[PREENCHER");
    expect(COPSOQ2_REAL.license.adaptationNotes).toContain("PENDENTE");
  });

  it("dimensões negativas incluem os comportamentos ofensivos", () => {
    const negatives = COPSOQ2_REAL.dimensions
      .filter((d) => d.polarity === "negative")
      .map((d) => d.key);
    expect(negatives).toContain("assedio_sexual");
    expect(negatives).toContain("bullying");
    expect(negatives).toContain("burnout");
  });

  it("é rejeitado pelo schema se o status for adulterado para valor inválido", () => {
    const tampered = { ...COPSOQ2_REAL, status: "approved_by_myself" };
    expect(() => InstrumentManifestSchema.parse(tampered)).toThrow();
  });
});
