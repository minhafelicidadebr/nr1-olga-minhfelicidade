import type { Dimension, InstrumentManifest, Item, Scale } from "./types";

export type Answers = Record<string, number | null | undefined>;
export type Interpretation = "seguro" | "atenção" | "risco";

export type DimensionScore = {
  key: string;
  label: string;
  /** Legacy: 0–100 favorável. Canonical sum: raw source sum. */
  score: number | null;
  rawScore?: number | null;
  sourceRange?: [number, number] | null;
  interpretation?: Interpretation | null;
  occurrence?: boolean;
  guidance?: string;
  nItems: number;
  nAnswered: number;
  missingRate: number;
  suppressed: boolean;
  uncertainty: "low" | "medium" | "high";
};

export type ScoreResult = {
  instrumentCode: string;
  instrumentVersion: string;
  scoringMethod: InstrumentManifest["scoring"]["method"];
  dimensions: DimensionScore[];
  coverage: number;
  totalItems: number;
  totalAnswered: number;
  finalGroRisk: false;
};

function scaleBounds(scale: Scale): { min: number; max: number } {
  const values = scale.points.map((point) => point.value);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Legacy normalization only. Canonical sum values are already source-coded. */
export function normalizeItemValue(
  raw: number,
  scale: Scale,
  polarity: "positive" | "negative",
  reverseScored: boolean,
): number {
  const { min, max } = scaleBounds(scale);
  if (max === min) return 0;
  const clamped = Math.max(min, Math.min(max, raw));
  let normalized = ((clamped - min) / (max - min)) * 100;
  if ((polarity === "negative") !== reverseScored) normalized = 100 - normalized;
  return normalized;
}
export function scoreResponses(manifest: InstrumentManifest, answers: Answers): ScoreResult {
  if (manifest.scoring.method === "sum_by_dimension") {
    return scoreCanonicalSums(manifest, answers);
  }
  return scoreLegacyMeans(manifest, answers);
}

function scoreLegacyMeans(manifest: InstrumentManifest, answers: Answers): ScoreResult {
  if (manifest.scoring.method !== "mean_by_dimension") throw new Error("invalid_scoring_dispatch");
  const scaleById = new Map(manifest.scales.map((scale) => [scale.id, scale]));
  const itemsByDimension = groupItems(manifest.items);
  const dimensions: DimensionScore[] = [];
  let totalItems = 0;
  let totalAnswered = 0;

  for (const dimension of manifest.dimensions) {
    const items = itemsByDimension.get(dimension.key) ?? [];
    const normalized: number[] = [];
    for (const item of items) {
      const raw = answers[item.id];
      if (raw == null || Number.isNaN(raw)) continue;
      normalized.push(
        normalizeItemValue(
          raw,
          scaleById.get(item.scaleId)!,
          dimension.polarity,
          item.reverseScored,
        ),
      );
    }
    const nItems = items.length;
    const nAnswered = normalized.length;
    const missingRate = nItems === 0 ? 1 : (nItems - nAnswered) / nItems;
    totalItems += nItems;
    totalAnswered += nAnswered;
    const suppressed = nAnswered < manifest.scoring.missingData.minItemsPerDimension;

    dimensions.push({
      key: dimension.key,
      label: dimension.label,
      score: suppressed ? null : round2(mean(normalized)),
      nItems,
      nAnswered,
      missingRate: round2(missingRate),
      suppressed,
      uncertainty: uncertaintyFor(missingRate),
    });
  }

  return resultEnvelope(manifest, dimensions, totalItems, totalAnswered);
}

function scoreCanonicalSums(manifest: InstrumentManifest, answers: Answers): ScoreResult {
  const itemIds = new Set(manifest.items.map((item) => item.id));
  const unknown = Object.keys(answers).filter((key) => !itemIds.has(key));
  if (unknown.length) throw new Error(`invalid_answers: unknown items: ${unknown.join(",")}`);

  const scaleById = new Map(manifest.scales.map((scale) => [scale.id, scale]));
  for (const item of manifest.items) {
    const raw = answers[item.id];
    if (item.required && (raw == null || Number.isNaN(raw))) {
      throw new Error(`incomplete_answers: required item ${item.id}`);
    }
    if (raw == null) continue;
    const allowed = scaleById.get(item.scaleId)?.points.some((point) => point.value === raw);
    if (!allowed) throw new Error(`invalid_answers: value for item ${item.id}`);
  }

  const itemsByDimension = groupItems(manifest.items);
  const dimensions = manifest.dimensions.map((dimension) =>
    scoreCanonicalDimension(dimension, itemsByDimension.get(dimension.key) ?? [], answers),
  );
  return resultEnvelope(manifest, dimensions, manifest.items.length, manifest.items.length);
}
function scoreCanonicalDimension(
  dimension: Dimension,
  items: Item[],
  answers: Answers,
): DimensionScore {
  const values = items.map((item) => answers[item.id] as number);
  if (dimension.specialHandling?.kind === "offensive_occurrence") {
    return {
      key: dimension.key,
      label: dimension.label,
      score: null,
      rawScore: null,
      sourceRange: null,
      interpretation: null,
      occurrence: values.some((value) => value !== dimension.specialHandling!.noOccurrenceValue),
      guidance: dimension.specialHandling.guidance,
      nItems: items.length,
      nAnswered: values.length,
      missingRate: 0,
      suppressed: false,
      uncertainty: "low",
    };
  }

  const rawScore = values.reduce((sum, value) => sum + value, 0);
  const interpretation = dimension.interpretationBands?.find(
    (band) => rawScore >= band.min && rawScore <= band.max,
  )?.classification;
  if (!dimension.scoreRange || !interpretation) {
    throw new Error(`invalid_manifest: canonical dimension ${dimension.key} lacks range/bands`);
  }
  return {
    key: dimension.key,
    label: dimension.label,
    score: rawScore,
    rawScore,
    sourceRange: dimension.scoreRange,
    interpretation,
    nItems: items.length,
    nAnswered: values.length,
    missingRate: 0,
    suppressed: false,
    uncertainty: "low",
  };
}

function resultEnvelope(
  manifest: InstrumentManifest,
  dimensions: DimensionScore[],
  totalItems: number,
  totalAnswered: number,
): ScoreResult {
  return {
    instrumentCode: manifest.code,
    instrumentVersion: manifest.version,
    scoringMethod: manifest.scoring.method,
    dimensions,
    coverage: totalItems === 0 ? 0 : round2(totalAnswered / totalItems),
    totalItems,
    totalAnswered,
    finalGroRisk: false,
  };
}

function groupItems(items: Item[]): Map<string, Item[]> {
  const grouped = new Map<string, Item[]>();
  for (const item of items)
    grouped.set(item.dimensionKey, [...(grouped.get(item.dimensionKey) ?? []), item]);
  return grouped;
}

function uncertaintyFor(missingRate: number): "low" | "medium" | "high" {
  if (missingRate <= 0.1) return "low";
  if (missingRate <= 0.34) return "medium";
  return "high";
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
