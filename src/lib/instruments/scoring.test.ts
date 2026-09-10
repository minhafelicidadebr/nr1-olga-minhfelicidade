import { describe, it, expect } from "vitest";
import { scoreResponses, normalizeItemValue, type Answers } from "./scoring";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import type { InstrumentManifest, Scale } from "./types";

const SCALE: Scale = {
  id: "s5",
  name: "0-100 em 5 pontos",
  type: "ordinal",
  points: [
    { value: 0, label: "0" },
    { value: 25, label: "25" },
    { value: 50, label: "50" },
    { value: 75, label: "75" },
    { value: 100, label: "100" },
  ],
};

describe("normalizeItemValue — polaridade", () => {
  it("polaridade positive normaliza direto", () => {
    expect(normalizeItemValue(75, SCALE, "positive", false)).toBe(75);
    expect(normalizeItemValue(0, SCALE, "positive", false)).toBe(0);
  });

  it("polaridade negative inverte (maior bruto = pior => menor score)", () => {
    expect(normalizeItemValue(75, SCALE, "negative", false)).toBe(25);
    expect(normalizeItemValue(0, SCALE, "negative", false)).toBe(100);
  });

  it("reverseScored inverte independentemente da polaridade", () => {
    expect(normalizeItemValue(75, SCALE, "positive", true)).toBe(25);
    // negative + reverse => dupla inversão => direto
    expect(normalizeItemValue(75, SCALE, "negative", true)).toBe(75);
  });

  it("faz clamp de valores fora da escala", () => {
    expect(normalizeItemValue(999, SCALE, "positive", false)).toBe(100);
    expect(normalizeItemValue(-5, SCALE, "positive", false)).toBe(0);
  });
});

// Manifesto mínimo com 2 dimensões (1 positiva, 1 negativa) e 2 itens cada.
const M: InstrumentManifest = {
  id: "t",
  code: "t_v1",
  name: "teste",
  description: "",
  version: "1.0.0",
  status: "demo",
  license: { name: "x", holder: "y", source: "z", adaptationNotes: "" },
  scales: [SCALE],
  dimensions: [
    { key: "apoio", label: "Apoio", help: "", polarity: "positive" },
    { key: "demanda", label: "Demanda", help: "", polarity: "negative" },
  ],
  items: [
    { id: "apoio_1", dimensionKey: "apoio", text: "a1", scaleId: "s5", reverseScored: false },
    { id: "apoio_2", dimensionKey: "apoio", text: "a2", scaleId: "s5", reverseScored: false },
    { id: "demanda_1", dimensionKey: "demanda", text: "d1", scaleId: "s5", reverseScored: false },
    { id: "demanda_2", dimensionKey: "demanda", text: "d2", scaleId: "s5", reverseScored: false },
  ],
  scoring: {
    method: "mean_by_dimension",
    normalizedRange: [0, 100],
    missingData: { minItemsPerDimension: 1, policy: "exclude" },
  },
  approvals: [],
  changelog: [],
};

describe("scoreResponses — golden", () => {
  it("agrega média por dimensão com polaridade correta", () => {
    const answers: Answers = { apoio_1: 100, apoio_2: 50, demanda_1: 100, demanda_2: 0 };
    const r = scoreResponses(M, answers);
    const apoio = r.dimensions.find((d) => d.key === "apoio")!;
    const demanda = r.dimensions.find((d) => d.key === "demanda")!;
    expect(apoio.score).toBe(75); // (100+50)/2
    // demanda invertida: 100->0, 0->100 => média 50
    expect(demanda.score).toBe(50);
    expect(r.coverage).toBe(1);
  });

  it("suprime dimensão sem itens suficientes (minItems=1)", () => {
    const r = scoreResponses(M, { apoio_1: 100, apoio_2: 100 });
    const demanda = r.dimensions.find((d) => d.key === "demanda")!;
    expect(demanda.score).toBeNull();
    expect(demanda.suppressed).toBe(true);
    expect(demanda.missingRate).toBe(1);
  });

  it("marca incerteza alta quando faltam muitos itens", () => {
    const r = scoreResponses(M, { apoio_1: 100 }); // 1 de 2 respondidos
    const apoio = r.dimensions.find((d) => d.key === "apoio")!;
    expect(apoio.nAnswered).toBe(1);
    expect(apoio.uncertainty).toBe("high"); // missingRate 0.5
  });

  it("respeita minItemsPerDimension > 1", () => {
    const strict: InstrumentManifest = {
      ...M,
      scoring: {
        method: "mean_by_dimension",
        normalizedRange: [0, 100],
        missingData: { minItemsPerDimension: 2, policy: "exclude" },
      },
    };
    const r = scoreResponses(strict, { apoio_1: 100 });
    const apoio = r.dimensions.find((d) => d.key === "apoio")!;
    expect(apoio.suppressed).toBe(true);
    expect(apoio.score).toBeNull();
  });
});

describe("DEMO_INSTRUMENT — sanidade", () => {
  it("tem 16 dimensões e 16 itens (1 por dimensão)", () => {
    expect(DEMO_INSTRUMENT.dimensions).toHaveLength(16);
    expect(DEMO_INSTRUMENT.items).toHaveLength(16);
  });

  it("está marcado como demo (nunca production_approved)", () => {
    expect(DEMO_INSTRUMENT.status).toBe("demo");
  });

  it("pontua todas as 16 dimensões quando totalmente respondido", () => {
    const answers: Answers = {};
    for (const it of DEMO_INSTRUMENT.items) answers[it.id] = 50;
    const r = scoreResponses(DEMO_INSTRUMENT, answers);
    expect(r.dimensions.every((d) => d.score !== null)).toBe(true);
    expect(r.coverage).toBe(1);
  });
});
