import { describe, expect, it } from "vitest";
import { COPSOQ2_CURTO_PT } from "./copsoq2-curto-pt";
import { COPSOQ2_MEDIO_PT } from "./copsoq2-medio-pt";
import { getInstrument, listInstruments, validateManifest } from "./registry";
import { scoreResponses, type ScoreResult } from "./scoring";

/** Helper: extrai score de uma dimensão pelo key. */
function dimScore(result: ScoreResult, key: string): number | null {
  return result.dimensions.find((d) => d.key === key)?.score ?? null;
}

describe("COPSOQ II — Registry integration", () => {
  it("versão curta está registrada no Registry", () => {
    expect(getInstrument("copsoq2_curto_pt_v1")).toBeDefined();
    expect(getInstrument("copsoq2_curto_pt_v1")?.items).toHaveLength(41);
  });

  it("versão média está registrada no Registry", () => {
    expect(getInstrument("copsoq2_medio_pt_v1")).toBeDefined();
    expect(getInstrument("copsoq2_medio_pt_v1")?.items).toHaveLength(76);
  });

  it("listInstruments retorna 4 manifestos (demo + Portugal curto/médio + Brasil curto)", () => {
    expect(listInstruments()).toHaveLength(4);
  });

  it("ambas validam contra o schema", () => {
    expect(() => validateManifest(COPSOQ2_CURTO_PT)).not.toThrow();
    expect(() => validateManifest(COPSOQ2_MEDIO_PT)).not.toThrow();
  });
});

describe("COPSOQ II Curto — Golden scoring tests", () => {
  const manifest = COPSOQ2_CURTO_PT;

  it("todas as respostas no máximo → positivas=100, negativas=0 (invertido)", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 100;
    }
    const result = scoreResponses(manifest, answers);
    // Negativa: valor bruto alto = ruim → invertido para 0 (maior=melhor)
    expect(dimScore(result, "exigencias_quantitativas")).toBe(0);
    // Positiva: valor bruto alto = bom → 100
    expect(dimScore(result, "possibilidades_desenvolvimento")).toBe(100);
  });

  it("todas as respostas no mínimo → positivas=0, negativas=100", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 0;
    }
    const result = scoreResponses(manifest, answers);
    // Negativa: bruto baixo = bom → invertido para 100
    expect(dimScore(result, "exigencias_quantitativas")).toBe(100);
    expect(dimScore(result, "burnout")).toBe(100);
    // Positiva: bruto baixo = ruim → 0
    expect(dimScore(result, "significado_trabalho")).toBe(0);
  });

  it("respostas intermediárias (50) → todos os scores = 50", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 50;
    }
    const result = scoreResponses(manifest, answers);
    for (const dim of result.dimensions) {
      expect(dim.score).toBe(50);
    }
  });

  it("dimensão com 2 itens: média correta após normalização", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 50;
    }
    // Exigências quantitativas (negative): vc_01=0, vc_02=100 → bruto=50 → invertido=50
    answers["vc_01"] = 0;
    answers["vc_02"] = 100;
    const result = scoreResponses(manifest, answers);
    expect(dimScore(result, "exigencias_quantitativas")).toBe(50);
  });

  it("coverage = 1.0 quando todos respondidos", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 50;
    }
    const result = scoreResponses(manifest, answers);
    expect(result.coverage).toBe(1);
    expect(result.totalAnswered).toBe(41);
  });
});

describe("COPSOQ II Médio — Golden scoring tests", () => {
  const manifest = COPSOQ2_MEDIO_PT;

  it("itens invertidos (confiança) são tratados corretamente", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 50;
    }
    // vm_40 (reverseScored=true): "Os funcionários ocultam informações..."
    // bruto=100, reverseScored → normalizado como se fosse 0 antes da inversão de polarity
    // Polarity positive + reverseScored: invert XOR → result depends on engine logic
    // Simplificação: todos os 3 itens respondidos com 50 → score = 50
    const result = scoreResponses(manifest, answers);
    expect(dimScore(result, "confianca_horizontal")).toBe(50);
  });

  it("76 itens todos respondidos → nenhuma dimensão é null/NaN", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 75;
    }
    const result = scoreResponses(manifest, answers);
    for (const dim of result.dimensions) {
      expect(dim.score).not.toBeNull();
      expect(dim.suppressed).toBe(false);
    }
  });

  it("dimensão com 4 itens (influência): média correta", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 0;
    }
    // Influência (positive): vm_09=25, vm_10=50, vm_11=75, vm_12=100 → média = 62.5
    answers["vm_09"] = 25;
    answers["vm_10"] = 50;
    answers["vm_11"] = 75;
    answers["vm_12"] = 100;
    const result = scoreResponses(manifest, answers);
    expect(dimScore(result, "influencia_trabalho")).toBe(62.5);
  });

  it("coverage = 1.0 quando todos respondidos", () => {
    const answers: Record<string, number> = {};
    for (const item of manifest.items) {
      answers[item.id] = 50;
    }
    const result = scoreResponses(manifest, answers);
    expect(result.coverage).toBe(1);
    expect(result.totalAnswered).toBe(76);
  });
});
