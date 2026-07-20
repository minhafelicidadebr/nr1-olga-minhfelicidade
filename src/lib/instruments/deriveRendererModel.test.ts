import { describe, it, expect } from "vitest";
import { deriveRendererModel } from "./deriveRendererModel";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import type { InstrumentManifest } from "./types";

/**
 * Manifesto sintético mínimo, variando número de dimensões/pontos de escala,
 * usado apenas para exercitar a paridade estrutural de `deriveRendererModel`
 * (Property 8). Nenhum conteúdo científico real do COPSOQ II é usado.
 */
function buildSyntheticManifest(overrides: Partial<InstrumentManifest> = {}): InstrumentManifest {
    return {
        id: "test_derive_id",
        code: "test_derive_code",
        name: "Manifesto sintético de teste",
        description: "",
        version: "1.0.0",
        status: "draft",
        license: {
            name: "Licença sintética",
            holder: "Detentor sintético",
            source: "Fonte sintética",
            adaptationNotes: "",
        },
        scales: [
            {
                id: "test_derive_scale",
                name: "Escala sintética",
                type: "ordinal",
                points: [
                    { value: 0, label: "Nunca" },
                    { value: 100, label: "Sempre" },
                ],
            },
        ],
        dimensions: [
            { key: "dim_a", label: "Dimensão A", help: "ajuda a", polarity: "positive" },
            { key: "dim_b", label: "Dimensão B", help: "ajuda b", polarity: "negative" },
        ],
        items: [
            { id: "item_a1", dimensionKey: "dim_a", text: "Item A1", scaleId: "test_derive_scale", reverseScored: false },
            { id: "item_b1", dimensionKey: "dim_b", text: "Item B1", scaleId: "test_derive_scale", reverseScored: false },
        ],
        scoring: {
            method: "mean_by_dimension",
            normalizedRange: [0, 100],
            missingData: { minItemsPerDimension: 1, policy: "exclude" },
        },
        approvals: [],
        changelog: [],
        ...overrides,
    };
}

describe("deriveRendererModel — paridade estrutural (Property 8)", () => {
    it("com DEMO_INSTRUMENT: número de dimensões produzido é igual a manifest.dimensions.length", () => {
        const model = deriveRendererModel(DEMO_INSTRUMENT);
        expect(model.dimensions).toHaveLength(DEMO_INSTRUMENT.dimensions.length);
        expect(model.dimensions.length).toBe(16);
    });

    it("com DEMO_INSTRUMENT: invertedKeys contém exatamente as chaves de polaridade negativa", () => {
        const model = deriveRendererModel(DEMO_INSTRUMENT);
        const expectedInverted = new Set(
            DEMO_INSTRUMENT.dimensions.filter((d) => d.polarity === "negative").map((d) => d.key),
        );
        expect(model.invertedKeys).toEqual(expectedInverted);
        expect(Array.from(model.invertedKeys).sort()).toEqual(
            [
                "demandas_quantitativas",
                "demandas_emocionais",
                "ritmo_de_trabalho",
                "conflito_trabalho_familia",
                "assedio_e_violencia",
            ].sort(),
        );
    });

    it("com DEMO_INSTRUMENT: número de pontos de escala é igual a manifest.scales[0].points.length", () => {
        const model = deriveRendererModel(DEMO_INSTRUMENT);
        expect(model.scale).toHaveLength(DEMO_INSTRUMENT.scales[0].points.length);
        expect(model.scale.length).toBe(5);
    });

    it("com manifesto sintético de 2 dimensões: paridade de contagem de dimensões e invertedKeys", () => {
        const manifest = buildSyntheticManifest();
        const model = deriveRendererModel(manifest);
        expect(model.dimensions).toHaveLength(2);
        expect(model.invertedKeys).toEqual(new Set(["dim_b"]));
        expect(model.scale).toHaveLength(2);
    });

    it("com manifesto sintético variando número de dimensões e pontos de escala", () => {
        const manifest = buildSyntheticManifest({
            dimensions: [
                { key: "d1", label: "D1", help: "", polarity: "positive" },
                { key: "d2", label: "D2", help: "", polarity: "positive" },
                { key: "d3", label: "D3", help: "", polarity: "negative" },
            ],
            items: [
                { id: "i1", dimensionKey: "d1", text: "Item 1", scaleId: "test_derive_scale", reverseScored: false },
                { id: "i2", dimensionKey: "d2", text: "Item 2", scaleId: "test_derive_scale", reverseScored: false },
                { id: "i3", dimensionKey: "d3", text: "Item 3", scaleId: "test_derive_scale", reverseScored: false },
            ],
            scales: [
                {
                    id: "test_derive_scale",
                    name: "Escala sintética 5 pontos",
                    type: "ordinal",
                    points: [
                        { value: 0, label: "a" },
                        { value: 25, label: "b" },
                        { value: 50, label: "c" },
                        { value: 75, label: "d" },
                        { value: 100, label: "e" },
                    ],
                },
            ],
        });
        const model = deriveRendererModel(manifest);
        expect(model.dimensions).toHaveLength(3);
        expect(model.invertedKeys).toEqual(new Set(["d3"]));
        expect(model.scale).toHaveLength(5);
    });

    it("é pura: chamadas repetidas com o mesmo manifesto produzem resultados equivalentes (sem efeitos colaterais)", () => {
        const manifest = buildSyntheticManifest();
        const first = deriveRendererModel(manifest);
        const second = deriveRendererModel(manifest);
        expect(first.dimensions).toEqual(second.dimensions);
        expect(first.scale).toEqual(second.scale);
        expect(Array.from(first.invertedKeys)).toEqual(Array.from(second.invertedKeys));
    });

    it("dimensions preserva key/label/help exatamente como no manifesto", () => {
        const manifest = buildSyntheticManifest();
        const model = deriveRendererModel(manifest);
        expect(model.dimensions).toEqual([
            { key: "dim_a", label: "Dimensão A", help: "ajuda a" },
            { key: "dim_b", label: "Dimensão B", help: "ajuda b" },
        ]);
    });

    it("scale preserva value/label do manifesto no formato { v, l }", () => {
        const manifest = buildSyntheticManifest();
        const model = deriveRendererModel(manifest);
        expect(model.scale).toEqual([
            { v: 0, l: "Nunca" },
            { v: 100, l: "Sempre" },
        ]);
    });
});
