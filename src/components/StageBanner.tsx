import { useState } from "react";
import { productStage, isSyntheticDemo, type ProductStage } from "@/lib/flags";

// ─────────────────────────────────────────────────────────────────────────────
// StageBanner — Banner global de verdade (Onda 0)
// ─────────────────────────────────────────────────────────────────────────────
// Exibe, de forma persistente e não dispensável, o estágio real do produto.
// Em telas pequenas o texto é resumido (com expansão sob demanda) para não
// dominar a primeira dobra; em telas médias/grandes o aviso completo aparece.
// Ref.: PLANO §4.1 item 11 (banner global de estágio).
// ─────────────────────────────────────────────────────────────────────────────

/** Rótulo não promocional do estágio; estágio técnico não substitui gates. */
export function stageBannerLabel(stage: ProductStage, demo: boolean): string {
  if (demo) return "DEMO SINTÉTICA";
  return stage === "piloto" ? "PILOTO CONTROLADO" : "PRÉ-PRODUÇÃO";
}

export function StageBanner() {
  const stage = productStage();
  const [expanded, setExpanded] = useState(false);
  if (stage === "producao") return null;

  const demo = isSyntheticDemo();
  const label = stageBannerLabel(stage, demo);
  const short = demo ? "Dados sintéticos · não use dados reais" : "Ambiente restrito";
  const message = demo
    ? "Ambiente de demonstração com dados sintéticos. Não colete nem insira dados reais de trabalhadores. Métricas, riscos e documentos são ilustrativos e não constituem avaliação NR-1."
    : "Estágio piloto declarado; os gates de campanha, risco, documentos, licença e revisão permanecem fechados. Use somente dados sintéticos; o estágio não autoriza coleta real.";

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-amber-900"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-[11px] font-medium sm:text-xs">
        <span className="inline-flex shrink-0 items-center rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
          {label}
        </span>
        {/* Desktop: mensagem completa */}
        <span className="hidden text-center md:inline">{message}</span>
        {/* Mobile: resumo + expandir */}
        <span className="md:hidden">
          {expanded ? message : short}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="ml-1 shrink-0 underline underline-offset-2"
            aria-expanded={expanded}
          >
            {expanded ? "menos" : "saber mais"}
          </button>
        </span>
      </div>
    </div>
  );
}
