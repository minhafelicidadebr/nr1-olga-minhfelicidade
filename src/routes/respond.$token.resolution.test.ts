import { describe, it, expect } from "vitest";
import { deriveRendererModel } from "@/lib/instruments/deriveRendererModel";
import { DEMO_INSTRUMENT } from "@/lib/instruments/demo-instrument";
import { getInstrumentByVersionId } from "@/lib/instruments/registry";

// ─────────────────────────────────────────────────────────────────────────────
// Testes de não-regressão para a resolução de instrumento em
// `respond.$token.tsx` (Requirements 5.1, 5.2). Não testamos o componente
// React em si (fora do escopo de testes unitários deste projeto), mas
// fixamos o comportamento das funções puras que a página usa para decidir
// qual manifesto renderizar — a mesma lógica exercitada por `RespondPage`.
// ─────────────────────────────────────────────────────────────────────────────

describe("Resolução de instrumento do respondente — não-regressão (Requirement 5.1)", () => {
    it("sem binding (instrument_version_id null): usa DEMO_INSTRUMENT — produz exatamente as mesmas dimensões/escala de hoje", () => {
        // Mesma regra aplicada em RespondPage: instrument_version_id == null → DEMO_INSTRUMENT.
        const instrumentVersionId: string | null = null;
        const manifest = instrumentVersionId == null ? DEMO_INSTRUMENT : undefined;

        expect(manifest).toBe(DEMO_INSTRUMENT);
        const model = deriveRendererModel(manifest!);
        expect(model.dimensions).toHaveLength(16);
        expect(model.scale).toHaveLength(5);
        expect(model.invertedKeys.size).toBe(5);
    });
});

describe("Resolução de instrumento do respondente — binding quebrado (Requirement 5.2)", () => {
    it("com instrument_version_id presente mas não resolvido no Registry: getInstrumentByVersionId retorna undefined (erro duro esperado, sem fallback)", () => {
        const brokenVersionId = "versao_inexistente_nao_registrada";
        const resolved = getInstrumentByVersionId(brokenVersionId);

        // A mesma verificação que RespondPage faz para decidir renderizar a tela
        // de erro em vez de qualquer manifesto (incluindo DEMO_INSTRUMENT).
        expect(resolved).toBeUndefined();
        expect(resolved).not.toBe(DEMO_INSTRUMENT);
    });

    it("com instrument_version_id presente e resolvido: getInstrumentByVersionId retorna o manifesto correspondente, não DEMO_INSTRUMENT por fallback", () => {
        // DEMO_INSTRUMENT.id também está registrado no Registry — resolvendo
        // por ele confirma que a busca é por id explícito, não um fallback.
        const resolved = getInstrumentByVersionId(DEMO_INSTRUMENT.id);
        expect(resolved).toBe(DEMO_INSTRUMENT);
    });
});
