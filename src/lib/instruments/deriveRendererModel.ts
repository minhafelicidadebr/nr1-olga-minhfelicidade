import type { InstrumentManifest } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// deriveRendererModel — derivação pura do modelo de dados para o
// Respondent_Renderer (Onda de fechamento do bloqueador P0 "Instrumento
// canônico governado"). Ref.: Requirements 4.3, 5.3; design.md Property 8.
// ─────────────────────────────────────────────────────────────────────────────
// Extrai a lógica hoje inline em `src/routes/respond.$token.tsx`
// (DIMENSIONS/INVERTED_KEYS/SCALE, hoje calculadas direto de DEMO_INSTRUMENT
// no escopo do módulo) para uma função pura reutilizável, que qualquer
// InstrumentManifest possa alimentar — não apenas o manifesto de demo.
//
// Função pura: mesma entrada produz sempre a mesma saída, sem efeitos
// colaterais. Isso é o que garante a paridade UI ↔ manifesto exigida pelo
// ADR-0001: o renderer nunca lista dimensões/escalas hardcoded, apenas as
// que vierem do manifesto resolvido para o ciclo.
// ─────────────────────────────────────────────────────────────────────────────

export type RendererDimension = { key: string; label: string; help: string };
export type RendererScalePoint = { v: number; l: string };

export type RendererModel = {
    dimensions: RendererDimension[];
    invertedKeys: Set<string>;
    scale: RendererScalePoint[];
};

/**
 * Deriva o modelo de dados usado pelo Respondent_Renderer diretamente de um
 * InstrumentManifest — dimensões, chaves invertidas (polaridade negativa) e
 * pontos de escala. Função pura: mesma saída para o mesmo manifesto,
 * nenhum efeito colateral. Ref.: Requirements 4.3, 5.3, Property 8.
 *
 * ATENÇÃO: assume que o manifesto usa uma única escala compartilhada por
 * todas as dimensões (`manifest.scales[0]`), consistente com o
 * DEMO_INSTRUMENT atual e com o formato de escala hoje suportado pelo
 * renderer visual (grade de botões 1:1 com os pontos de UMA escala). Se um
 * manifesto real vier a usar múltiplas escalas por dimensão, esta função
 * precisará ser revisada.
 */
export function deriveRendererModel(manifest: InstrumentManifest): RendererModel {
    const dimensions = manifest.dimensions.map((d) => ({ key: d.key, label: d.label, help: d.help }));
    const invertedKeys = new Set(
        manifest.dimensions.filter((d) => d.polarity === "negative").map((d) => d.key),
    );
    const scale = (manifest.scales[0]?.points ?? []).map((p) => ({ v: p.value, l: p.label }));
    return { dimensions, invertedKeys, scale };
}
