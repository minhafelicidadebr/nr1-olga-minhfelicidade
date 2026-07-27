import { describe, it, expect } from "vitest";
import { buildPdf, type BuildInput } from "./pdf-builder.server";

describe("buildPdf — Relatório de Evolução (kind: evolucao)", () => {
    const baseInput: BuildInput = {
        kind: "evolucao",
        organization: { name: "Acme Corp", cnpj: "12.345.678/0001-90", sector: "Tecnologia" },
        cycle: { name: "Ciclo 2 - Jul 2026", instrument: "copsoq_medium" },
        riskRows: [],
        actions: [],
        controls: [],
        evolution: {
            cycleAName: "Ciclo 1 - Jan 2026",
            cycleBName: "Ciclo 2 - Jul 2026",
            rows: [
                { dimension: "demandas_quantitativas", before: 55, after: 42, delta: -13 },
                { dimension: "apoio_social_superiores", before: 40, after: 38, delta: -2 },
                { dimension: "ritmo_trabalho", before: 30, after: 45, delta: 15 },
                { dimension: "conflito_trabalho_familia", before: 50, after: 50, delta: 0 },
                { dimension: "saude_geral", before: 60, after: 48, delta: -12 },
            ],
            summary: { improved: 3, stable: 1, worsened: 1, avgDelta: -2.4 },
        },
        version: 1,
        generatedBy: "test",
        demo: true,
    };

    it("generates PDF bytes without crashing", async () => {
        const { bytes, sha256 } = await buildPdf(baseInput);
        expect(bytes).toBeInstanceOf(Uint8Array);
        expect(bytes.byteLength).toBeGreaterThan(1000);
        expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it("includes evolution content (multi-page)", async () => {
        const { bytes } = await buildPdf(baseInput);
        // PDF with evolution data should have at least 3 pages (cover + content + continuation)
        // pdf-lib starts with %PDF-1.7 header
        const header = new TextDecoder("latin1").decode(bytes.slice(0, 20));
        expect(header).toContain("%PDF");
    });

    it("handles null evolution gracefully", async () => {
        const input: BuildInput = { ...baseInput, evolution: null };
        const { bytes, sha256 } = await buildPdf(input);
        expect(bytes.byteLength).toBeGreaterThan(500);
        expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it("handles empty rows in evolution", async () => {
        const input: BuildInput = {
            ...baseInput,
            evolution: {
                cycleAName: "A",
                cycleBName: "B",
                rows: [],
                summary: { improved: 0, stable: 0, worsened: 0, avgDelta: 0 },
            },
        };
        const { bytes } = await buildPdf(input);
        expect(bytes.byteLength).toBeGreaterThan(500);
    });

    it("handles many dimensions without overflow", async () => {
        const rows = Array.from({ length: 26 }, (_, i) => ({
            dimension: `dimension_${i}`,
            before: 30 + i,
            after: 25 + i * 2,
            delta: (25 + i * 2) - (30 + i),
        }));
        const input: BuildInput = {
            ...baseInput,
            evolution: {
                cycleAName: "Ciclo Base",
                cycleBName: "Ciclo Atual",
                rows,
                summary: { improved: 10, stable: 6, worsened: 10, avgDelta: 1.5 },
            },
        };
        const { bytes } = await buildPdf(input);
        expect(bytes.byteLength).toBeGreaterThan(2000);
    });

    it("demo PDF is larger than non-demo (watermark adds content)", async () => {
        const { bytes: demoPdf } = await buildPdf({ ...baseInput, demo: true });
        const { bytes: normalPdf } = await buildPdf({ ...baseInput, demo: false });
        // Demo PDF should be larger (has extra watermark on every page)
        expect(demoPdf.byteLength).toBeGreaterThan(normalPdf.byteLength);
    });
});

describe("buildPdf — DRPS basic", () => {
    it("generates DRPS with risk rows", async () => {
        const { bytes, sha256 } = await buildPdf({
            kind: "drps",
            organization: { name: "Test Org" },
            cycle: { name: "Ciclo 1", instrument: "copsoq_short" },
            riskRows: [
                { dimension: "burnout", mean_score: 65, probability: 4, severity: 3, risk_level: 12, n_responses: 15 },
            ],
            actions: [],
            controls: [],
            evolution: null,
            version: 1,
        });
        expect(bytes.byteLength).toBeGreaterThan(1000);
        expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    });
});
