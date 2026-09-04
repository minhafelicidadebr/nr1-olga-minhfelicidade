import type { InstrumentManifest } from "./types";

export type RendererDimension = { key: string; label: string; help: string };
export type RendererScalePoint = { v: number; l: string };
export type RendererItem = {
  id: string;
  position: number;
  text: string;
  dimensionKey: string;
  dimensionLabel: string;
  help: string;
  sectionKey: string;
  required: boolean;
  occurrenceOnly: boolean;
  scale: RendererScalePoint[];
};
export type RendererSection = {
  key: string;
  title: string;
  description: string;
  position: number;
  items: RendererItem[];
};

export type RendererModel = {
  sections: RendererSection[];
  items: RendererItem[];
  /** Legacy compatibility for existing tests/callers. */
  dimensions: RendererDimension[];
  invertedKeys: Set<string>;
  scale: RendererScalePoint[];
};

/** Pure manifest-to-renderer derivation; no question, scale, or order is hardcoded in the UI. */
export function deriveRendererModel(manifest: InstrumentManifest): RendererModel {
  const dimensions = manifest.dimensions.map(({ key, label, help }) => ({ key, label, help }));
  const dimensionByKey = new Map(
    manifest.dimensions.map((dimension) => [dimension.key, dimension]),
  );
  const scaleById = new Map(manifest.scales.map((scale) => [scale.id, scale]));
  const declaredSections = manifest.sections?.length
    ? [...manifest.sections].sort((a, b) => a.position - b.position)
    : [{ key: "instrument", title: manifest.name, description: manifest.description, position: 1 }];
  const defaultSectionKey = declaredSections[0].key;

  const items: RendererItem[] = manifest.items
    .map((item, index) => {
      const dimension = dimensionByKey.get(item.dimensionKey)!;
      return {
        id: item.id,
        position: item.position ?? index + 1,
        text: item.text,
        dimensionKey: item.dimensionKey,
        dimensionLabel: dimension.label,
        help: dimension.help,
        sectionKey: item.sectionKey ?? defaultSectionKey,
        required: item.required ?? false,
        occurrenceOnly: item.scoreRole === "occurrence_only",
        scale: (scaleById.get(item.scaleId)?.points ?? []).map((point) => ({
          v: point.value,
          l: point.label,
        })),
      };
    })
    .sort((a, b) => a.position - b.position);

  const sections = declaredSections.map((section) => ({
    ...section,
    items: items.filter((item) => item.sectionKey === section.key),
  }));
  const invertedKeys = new Set(
    manifest.dimensions.filter((dimension) => dimension.polarity === "negative").map((d) => d.key),
  );
  const scale = (manifest.scales[0]?.points ?? []).map((point) => ({
    v: point.value,
    l: point.label,
  }));

  return { sections, items, dimensions, invertedKeys, scale };
}
