import type { InstrumentManifest, Item, Scale } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// Scoring engine (Onda 1) — determinístico, fator a fator.
// ─────────────────────────────────────────────────────────────────────────────
// Produz APENAS o "sinal do instrumento" (score psicométrico normalizado por
// dimensão), com metadados de incerteza e dados faltantes. NÃO produz
// classificação de risco — essa separação é deliberada (ADR-0003 / Onda 3).
//
// Convenção do resultado: maior score normalizado = situação MAIS FAVORÁVEL.
//   - polaridade "positive": normaliza direto.
//   - polaridade "negative": inverte (100 - x), pois valor bruto alto é ruim.
//   - reverseScored no item: inversão adicional independente da polaridade.
// ─────────────────────────────────────────────────────────────────────────────

export type Answers = Record<string, number | null | undefined>;

export type DimensionScore = {
  key: string;
  label: string;
  /** 0–100, orientado para "maior = melhor". null quando suprimido por dados faltantes. */
  score: number | null;
  nItems: number;
  nAnswered: number;
  missingRate: number; // 0–1
  suppressed: boolean;
  /** Confiança qualitativa do score baseada em cobertura de itens. */
  uncertainty: "low" | "medium" | "high";
};

export type ScoreResult = {
  instrumentCode: string;
  instrumentVersion: string;
  dimensions: DimensionScore[];
  /** Cobertura global de itens respondidos (0–1). */
  coverage: number;
  totalItems: number;
  totalAnswered: number;
};

function scaleBounds(scale: Scale): { min: number; max: number } {
  const values = scale.points.map((p) => p.value);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Normaliza um valor bruto para 0–100 aplicando polaridade e reverse do item. */
export function normalizeItemValue(
  raw: number,
  scale: Scale,
  polarity: "positive" | "negative",
  reverseScored: boolean,
): number {
  const { min, max } = scaleBounds(scale);
  if (max === min) return 0;
  const clamped = Math.max(min, Math.min(max, raw));
  let norm = ((clamped - min) / (max - min)) * 100;
  // Duas inversões possíveis; aplicá-las em sequência (XOR final).
  const invert = (polarity === "negative") !== reverseScored;
  if (invert) norm = 100 - norm;
  return norm;
}

function uncertaintyFor(missingRate: number): "low" | "medium" | "high" {
  if (missingRate <= 0.1) return "low";
  if (missingRate <= 0.34) return "medium";
  return "high";
}

/**
 * Calcula os scores por dimensão a partir de um manifesto e um conjunto de
 * respostas por item. Puro e determinístico.
 */
export function scoreResponses(manifest: InstrumentManifest, answers: Answers): ScoreResult {
  const scaleById = new Map(manifest.scales.map((s) => [s.id, s]));
  const itemsByDim = new Map<string, Item[]>();
  for (const it of manifest.items) {
    const list = itemsByDim.get(it.dimensionKey) ?? [];
    list.push(it);
    itemsByDim.set(it.dimensionKey, list);
  }

  const { minItemsPerDimension, policy } = manifest.scoring.missingData;
  const dimensions: DimensionScore[] = [];
  let totalItems = 0;
  let totalAnswered = 0;

  for (const dim of manifest.dimensions) {
    const items = itemsByDim.get(dim.key) ?? [];
    const normalized: number[] = [];
    for (const it of items) {
      const raw = answers[it.id];
      if (raw == null || Number.isNaN(raw)) continue;
      const scale = scaleById.get(it.scaleId)!;
      normalized.push(normalizeItemValue(raw, scale, dim.polarity, it.reverseScored));
    }
    const nItems = items.length;
    const nAnswered = normalized.length;
    const missingRate = nItems === 0 ? 1 : (nItems - nAnswered) / nItems;
    totalItems += nItems;
    totalAnswered += nAnswered;

    let score: number | null;
    let suppressed = false;
    if (nAnswered < minItemsPerDimension) {
      score = null;
      suppressed = true;
    } else if (policy === "impute_mean" && nAnswered < nItems) {
      // Imputa a média dos respondidos (equivalente à média dos presentes).
      score = round2(mean(normalized));
    } else {
      score = round2(mean(normalized));
    }

    dimensions.push({
      key: dim.key,
      label: dim.label,
      score,
      nItems,
      nAnswered,
      missingRate: round2(missingRate),
      suppressed,
      uncertainty: uncertaintyFor(missingRate),
    });
  }

  return {
    instrumentCode: manifest.code,
    instrumentVersion: manifest.version,
    dimensions,
    coverage: totalItems === 0 ? 0 : round2(totalAnswered / totalItems),
    totalItems,
    totalAnswered,
  };
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
