import { describe, it, expect } from "vitest";
import {
  ERGO_ITEMS,
  ERGO_MAX_WEIGHT,
  NR17_PREFIX,
  ergoLevelLabel,
  parseErgoLabel,
  scoreErgonomics,
  toErgoLabel,
} from "./ergonomics";
import { computeMaturity, type MaturityInput } from "./maturity";

describe("ERGO_ITEMS — integridade do catálogo", () => {
  it("não tem chaves duplicadas", () => {
    const keys = ERGO_ITEMS.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("todos os pesos são 1, 2 ou 3", () => {
    for (const i of ERGO_ITEMS) {
      expect([1, 2, 3]).toContain(i.weight);
    }
  });

  it("ERGO_MAX_WEIGHT é a soma dos pesos", () => {
    const sum = ERGO_ITEMS.reduce((s, i) => s + i.weight, 0);
    expect(ERGO_MAX_WEIGHT).toBe(sum);
    expect(ERGO_MAX_WEIGHT).toBeGreaterThan(0);
  });

  it("todo item tem label e help não vazios", () => {
    for (const i of ERGO_ITEMS) {
      expect(i.label.trim().length).toBeGreaterThan(0);
      expect(i.help.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("scoreErgonomics", () => {
  it("nenhum item marcado => score 0", () => {
    const r = scoreErgonomics([]);
    expect(r.score).toBe(0);
    expect(r.checkedCount).toBe(0);
    expect(r.checkedWeight).toBe(0);
  });

  it("todos os itens marcados => score 100", () => {
    const r = scoreErgonomics(ERGO_ITEMS.map((i) => i.key));
    expect(r.score).toBe(100);
    expect(r.checkedCount).toBe(ERGO_ITEMS.length);
    expect(r.checkedWeight).toBe(ERGO_MAX_WEIGHT);
    expect(r.criticalGaps).toHaveLength(0);
  });

  it("ponderação por peso: item peso 3 vale mais que peso 1", () => {
    const heavy = ERGO_ITEMS.find((i) => i.weight === 3)!;
    const light = ERGO_ITEMS.find((i) => i.weight === 1)!;
    const rHeavy = scoreErgonomics([heavy.key]);
    const rLight = scoreErgonomics([light.key]);
    expect(rHeavy.score).toBeGreaterThan(rLight.score);
  });

  it("ignora chaves desconhecidas", () => {
    const r = scoreErgonomics(["chave_inexistente", "outra_invalida"]);
    expect(r.score).toBe(0);
    expect(r.checkedCount).toBe(0);
  });

  it("criticalGaps lista apenas itens de peso 3 não marcados", () => {
    const structural = ERGO_ITEMS.filter((i) => i.weight === 3);
    const r = scoreErgonomics([structural[0].key]);
    expect(r.criticalGaps).toHaveLength(structural.length - 1);
    expect(r.criticalGaps.every((g) => g.weight === 3)).toBe(true);
    expect(r.criticalGaps.map((g) => g.key)).not.toContain(structural[0].key);
  });

  it("byBlock cobre todos os blocos e soma os totais", () => {
    const r = scoreErgonomics([]);
    const totalFromBlocks = r.byBlock.reduce((s, b) => s + b.total, 0);
    expect(totalFromBlocks).toBe(ERGO_ITEMS.length);
    expect(r.byBlock.every((b) => b.score === 0)).toBe(true);
  });

  it("score fica entre 0 e 100 em qualquer combinação parcial", () => {
    for (let n = 0; n <= ERGO_ITEMS.length; n++) {
      const r = scoreErgonomics(ERGO_ITEMS.slice(0, n).map((i) => i.key));
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(100);
    }
  });
});

describe("parseErgoLabel / toErgoLabel", () => {
  it("round-trip preserva a chave", () => {
    for (const i of ERGO_ITEMS) {
      expect(parseErgoLabel(toErgoLabel(i.key))).toBe(i.key);
    }
  });

  it("toErgoLabel usa o prefixo reservado", () => {
    expect(toErgoLabel("aep_realizada")).toBe(`${NR17_PREFIX}aep_realizada`);
  });

  it("retorna null para labels sem prefixo", () => {
    expect(parseErgoLabel("Programa Cuidar")).toBeNull();
    expect(parseErgoLabel(null)).toBeNull();
    expect(parseErgoLabel(undefined)).toBeNull();
    expect(parseErgoLabel("")).toBeNull();
  });

  it("retorna null para chave desconhecida mesmo com prefixo", () => {
    expect(parseErgoLabel(`${NR17_PREFIX}nao_existe`)).toBeNull();
  });
});

describe("ergoLevelLabel", () => {
  it("mapeia faixas corretamente", () => {
    expect(ergoLevelLabel(0)).toBe("Inicial");
    expect(ergoLevelLabel(29)).toBe("Inicial");
    expect(ergoLevelLabel(30)).toBe("Emergente");
    expect(ergoLevelLabel(50)).toBe("Estruturada");
    expect(ergoLevelLabel(68)).toBe("Gerenciada");
    expect(ergoLevelLabel(85)).toBe("Consolidada");
    expect(ergoLevelLabel(100)).toBe("Consolidada");
  });
});

describe("computeMaturity — eixo ergonomia data-driven (Onda 15)", () => {
  const base: MaturityInput = {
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

  function ergoAxis(input: MaturityInput) {
    return computeMaturity(input).axes.find((a) => a.key === "ergonomia")!;
  }

  it("sem ergonomicsScore o eixo vale 0 e sinaliza não avaliado", () => {
    const axis = ergoAxis(base);
    expect(axis.score).toBe(0);
    expect(axis.hint).toMatch(/não avaliado/i);
  });

  it("não usa mais o placeholder fixo de 20", () => {
    expect(ergoAxis(base).score).not.toBe(20);
  });

  it("reflete o score informado", () => {
    expect(ergoAxis({ ...base, ergonomicsScore: 73 }).score).toBe(73);
    expect(ergoAxis({ ...base, ergonomicsScore: 73 }).hint).toMatch(/autoavaliação/i);
  });

  it("clampa valores fora de 0-100", () => {
    expect(ergoAxis({ ...base, ergonomicsScore: 150 }).score).toBe(100);
    expect(ergoAxis({ ...base, ergonomicsScore: -20 }).score).toBe(0);
  });

  it("null é tratado como não avaliado", () => {
    const axis = ergoAxis({ ...base, ergonomicsScore: null });
    expect(axis.score).toBe(0);
    expect(axis.hint).toMatch(/não avaliado/i);
  });

  it("ergonomia influencia o score global conforme o peso 0.13", () => {
    const semErgo = computeMaturity(base).score;
    const comErgo = computeMaturity({ ...base, ergonomicsScore: 100 }).score;
    expect(comErgo - semErgo).toBe(13);
  });

  it("integra com scoreErgonomics de ponta a ponta", () => {
    const ergo = scoreErgonomics(ERGO_ITEMS.map((i) => i.key));
    const axis = ergoAxis({ ...base, ergonomicsScore: ergo.score });
    expect(axis.score).toBe(100);
  });
});
