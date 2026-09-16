import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  COPSOQ2_BR_SHORT,
  COPSOQ2_BR_SHORT_WORDING_SERIALIZATION,
  COPSOQ2_BR_SHORT_WORDING_SHA256,
} from "./copsoq2-br-short";
import { deriveRendererModel } from "./deriveRendererModel";
import { validateManifest } from "./registry";
import { scoreResponses } from "./scoring";

const membership: Record<string, string[]> = {
  demandas_quantitativas: ["1A", "1B"],
  ritmo_de_trabalho: ["2A", "2B"],
  demandas_emocionais: ["3A", "3B"],
  influencia_no_trabalho: ["4A", "4B"],
  possibilidade_de_desenvolvimento: ["5A", "5B"],
  significado_do_trabalho: ["6A", "6B"],
  comprometimento_com_o_trabalho: ["7A", "7B"],
  previsibilidade: ["8A", "8B"],
  reconhecimento: ["9A", "9B"],
  clareza_do_papel: ["10A", "10B"],
  qualidade_da_lideranca: ["11A", "11B"],
  suporte_social: ["12A", "12B"],
  satisfacao_no_trabalho: ["13"],
  conflitos_trabalho_e_familia: ["14A", "14B"],
  confianca_na_gestao: ["15A", "15B"],
  justica: ["16A", "16B"],
  saude_geral: ["17"],
  sintomas_de_burnout: ["18A", "18B"],
  sintomas_de_estresse: ["19A", "19B"],
  atencao_sexual_indesejada: ["20"],
  ameacas_de_violencia: ["21"],
  violencia_fisica: ["22"],
  bullying: ["23"],
};

const expectedRanges: Record<string, [number, number] | null> = {
  demandas_quantitativas: [0, 8],
  ritmo_de_trabalho: [0, 8],
  demandas_emocionais: [0, 8],
  influencia_no_trabalho: [0, 8],
  possibilidade_de_desenvolvimento: [0, 8],
  significado_do_trabalho: [0, 8],
  comprometimento_com_o_trabalho: [0, 8],
  previsibilidade: [0, 8],
  reconhecimento: [0, 8],
  clareza_do_papel: [0, 8],
  qualidade_da_lideranca: [0, 8],
  suporte_social: [0, 8],
  satisfacao_no_trabalho: [0, 3],
  conflitos_trabalho_e_familia: [0, 6],
  confianca_na_gestao: [0, 8],
  justica: [0, 8],
  saude_geral: [0, 4],
  sintomas_de_burnout: [0, 8],
  sintomas_de_estresse: [0, 8],
  atencao_sexual_indesejada: null,
  ameacas_de_violencia: null,
  violencia_fisica: null,
  bullying: null,
};

function answersAt(value: "min" | "max") {
  return Object.fromEntries(
    COPSOQ2_BR_SHORT.items.map((item) => {
      const scale = COPSOQ2_BR_SHORT.scales.find((candidate) => candidate.id === item.scaleId)!;
      const values = scale.points.map((point) => point.value);
      return [item.id, value === "min" ? Math.min(...values) : Math.max(...values)];
    }),
  );
}
describe("COPSOQ II-Br SHORT source lock", () => {
  it("validates as synthetic-only canonical sum manifest", () => {
    expect(() => validateManifest(COPSOQ2_BR_SHORT)).not.toThrow();
    expect(COPSOQ2_BR_SHORT.status).toBe("in_review");
    expect(COPSOQ2_BR_SHORT.governance).toMatchObject({
      licenseStatus: "GOVERNANCE_PENDING",
      usageScope: "synthetic_only",
      automaticGroConversion: false,
    });
  });

  it("locks exactly 40 ordered items and 23 dimensions", () => {
    expect(COPSOQ2_BR_SHORT.items).toHaveLength(40);
    expect(COPSOQ2_BR_SHORT.dimensions).toHaveLength(23);
    expect(COPSOQ2_BR_SHORT.items.map((item) => item.position)).toEqual(
      Array.from({ length: 40 }, (_, index) => index + 1),
    );
  });

  it("locks the exact wording hash", () => {
    const recalculated = createHash("sha256")
      .update(COPSOQ2_BR_SHORT_WORDING_SERIALIZATION, "utf8")
      .digest("hex");
    expect(recalculated).toBe("6deb0b0a3a86366f475911e2371e1e55bc488cea66c433f1ae6e087be068ca97");
    expect(COPSOQ2_BR_SHORT_WORDING_SHA256).toBe(recalculated);
  });

  it("has only 1B marked as reverse-coded", () => {
    expect(
      COPSOQ2_BR_SHORT.items.filter((item) => item.reverseScored).map((item) => item.id),
    ).toEqual(["1B"]);
  });

  it("locks every dimension membership, source range, and interpretation policy", () => {
    for (const dimension of COPSOQ2_BR_SHORT.dimensions) {
      expect(
        COPSOQ2_BR_SHORT.items
          .filter((item) => item.dimensionKey === dimension.key)
          .map((item) => item.id),
      ).toEqual(membership[dimension.key]);
      expect(dimension.scoreRange ?? null).toEqual(expectedRanges[dimension.key]);
      if (dimension.specialHandling) {
        expect(dimension.interpretationBands).toBeUndefined();
        expect(dimension.specialHandling.kind).toBe("offensive_occurrence");
      } else {
        expect(dimension.interpretationBands?.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("requires every item and resolves every allowed value from its own scale", () => {
    for (const item of COPSOQ2_BR_SHORT.items) {
      expect(item.required).toBe(true);
      const scale = COPSOQ2_BR_SHORT.scales.find((candidate) => candidate.id === item.scaleId);
      expect(scale?.points.length).toBe(item.id === "13" || item.id.startsWith("14") ? 4 : 5);
      expect(new Set(scale?.points.map((point) => point.value)).size).toBe(scale?.points.length);
    }
    expect(
      COPSOQ2_BR_SHORT.scales.find((scale) => scale.id === "br_offensive_category")?.valueRole,
    ).toBe("category_identifier_only");
  });
});
describe("COPSOQ II-Br SHORT golden scoring", () => {
  it("uses published source-coded values without a second reversal of 1B", () => {
    const answers = answersAt("min");
    answers["1A"] = 4;
    answers["1B"] = 0;
    answers["2A"] = 3;
    answers["2B"] = 2;
    answers["13"] = 1;
    const result = scoreResponses(COPSOQ2_BR_SHORT, answers);
    expect(
      result.dimensions.find((dimension) => dimension.key === "demandas_quantitativas"),
    ).toMatchObject({
      rawScore: 4,
      sourceRange: [0, 8],
      interpretation: "atenção",
    });
    expect(
      result.dimensions.find((dimension) => dimension.key === "ritmo_de_trabalho"),
    ).toMatchObject({
      rawScore: 5,
      interpretation: "atenção",
    });
    expect(
      result.dimensions.find((dimension) => dimension.key === "satisfacao_no_trabalho"),
    ).toMatchObject({
      rawScore: 1,
      interpretation: "risco",
    });
    expect(result.finalGroRisk).toBe(false);
  });

  it("classifies source minima and excludes offensive categories from scoring", () => {
    const result = scoreResponses(COPSOQ2_BR_SHORT, answersAt("min"));
    expect(result.coverage).toBe(1);
    expect(result.totalAnswered).toBe(40);
    expect(
      result.dimensions.find((dimension) => dimension.key === "demandas_quantitativas")
        ?.interpretation,
    ).toBe("seguro");
    expect(
      result.dimensions.find((dimension) => dimension.key === "influencia_no_trabalho")
        ?.interpretation,
    ).toBe("risco");
    expect(result.dimensions.find((dimension) => dimension.key === "bullying")).toMatchObject({
      score: null,
      interpretation: null,
      occurrence: false,
    });
  });

  it("reports offensive occurrence as support guidance, never semaphore", () => {
    const result = scoreResponses(COPSOQ2_BR_SHORT, answersAt("max"));
    const offensive = result.dimensions.find((dimension) => dimension.key === "violencia_fisica");
    expect(offensive).toMatchObject({ score: null, interpretation: null, occurrence: true });
    expect(offensive?.guidance).toContain("canais seguros");
  });

  it("fails closed for missing, unknown, and out-of-scale answers", () => {
    const incomplete = answersAt("min");
    delete incomplete["23"];
    expect(() => scoreResponses(COPSOQ2_BR_SHORT, incomplete)).toThrow(/incomplete_answers/);
    expect(() => scoreResponses(COPSOQ2_BR_SHORT, { ...answersAt("min"), extra: 0 })).toThrow(
      /unknown items/,
    );
    expect(() => scoreResponses(COPSOQ2_BR_SHORT, { ...answersAt("min"), "13": 4 })).toThrow(
      /value for item 13/,
    );
  });
});

describe("COPSOQ II-Br SHORT renderer model", () => {
  const model = deriveRendererModel(COPSOQ2_BR_SHORT);

  it("renders seven ordered sections and forty ordered items", () => {
    expect(model.sections).toHaveLength(7);
    expect(model.items).toHaveLength(40);
    expect(model.sections.map((section) => section.position)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(model.items.map((item) => item.id)).toEqual(
      COPSOQ2_BR_SHORT.items.map((item) => item.id),
    );
  });

  it("resolves each item's own scale", () => {
    expect(model.items.find((item) => item.id === "1B")?.scale).toEqual([
      { v: 0, l: "Sempre" },
      { v: 1, l: "Frequentemente" },
      { v: 2, l: "Às vezes" },
      { v: 3, l: "Raramente" },
      { v: 4, l: "Nunca" },
    ]);
    expect(model.items.find((item) => item.id === "13")?.scale).toHaveLength(4);
    expect(model.items.find((item) => item.id === "20")?.occurrenceOnly).toBe(true);
  });
});
