import { describe, it, expect } from "vitest";
import {
    evaluateCollectionGate,
    COLLECTION_GATE_ITEMS,
    GATE_CATEGORIES,
    type GateItemStatus,
} from "./collection-gate";

describe("collection-gate", () => {
    it("tem exatamente 18 itens no checklist", () => {
        expect(COLLECTION_GATE_ITEMS).toHaveLength(18);
    });

    it("cada item tem id único", () => {
        const ids = COLLECTION_GATE_ITEMS.map((i) => i.id);
        expect(new Set(ids).size).toBe(18);
    });

    it("cada item tem categoria válida", () => {
        const validCategories = GATE_CATEGORIES.map((c) => c.key);
        for (const item of COLLECTION_GATE_ITEMS) {
            expect(validCategories).toContain(item.category);
        }
    });

    it("gate falha quando nenhum item está avaliado (fail-closed)", () => {
        const result = evaluateCollectionGate({});
        expect(result.passed).toBe(false);
        expect(result.notEvaluatedCount).toBe(18);
        expect(result.passCount).toBe(0);
    });

    it("gate falha quando 17 de 18 passam", () => {
        const evaluations: Record<string, { status: GateItemStatus }> = {};
        COLLECTION_GATE_ITEMS.forEach((item, i) => {
            evaluations[item.id] = { status: i < 17 ? "pass" : "fail" };
        });
        const result = evaluateCollectionGate(evaluations);
        expect(result.passed).toBe(false);
        expect(result.passCount).toBe(17);
        expect(result.failCount).toBe(1);
    });

    it("gate passa quando todos os 18 itens passam", () => {
        const evaluations: Record<string, { status: GateItemStatus; evidence?: string }> = {};
        COLLECTION_GATE_ITEMS.forEach((item) => {
            evaluations[item.id] = { status: "pass", evidence: "comprovado" };
        });
        const result = evaluateCollectionGate(evaluations);
        expect(result.passed).toBe(true);
        expect(result.passCount).toBe(18);
        expect(result.failCount).toBe(0);
        expect(result.notEvaluatedCount).toBe(0);
    });

    it("item não-avaliado conta como not_evaluated, não como pass", () => {
        const evaluations: Record<string, { status: GateItemStatus }> = {};
        COLLECTION_GATE_ITEMS.slice(0, 10).forEach((item) => {
            evaluations[item.id] = { status: "pass" };
        });
        const result = evaluateCollectionGate(evaluations);
        expect(result.passed).toBe(false);
        expect(result.notEvaluatedCount).toBe(8);
    });

    it("5 categorias cobrem todos os 18 itens", () => {
        const categoryCounts = GATE_CATEGORIES.map(
            (c) => COLLECTION_GATE_ITEMS.filter((i) => i.category === c.key).length,
        );
        expect(categoryCounts.reduce((a, b) => a + b, 0)).toBe(18);
        for (const count of categoryCounts) {
            expect(count).toBeGreaterThan(0);
        }
    });
});
