import { useState } from "react";
import { enabledRealOperationFlags, productStage } from "@/lib/flags";
import { stageBannerContent, type StageBannerContent } from "@/lib/stage-banner";

// ─────────────────────────────────────────────────────────────────────────────
// StageBanner — Banner global de verdade (Onda 0)
// ─────────────────────────────────────────────────────────────────────────────
// Exibe, de forma persistente e não dispensável, o estágio real do produto.
// Em telas pequenas o texto é resumido (com expansão sob demanda) para não
// dominar a primeira dobra; em telas médias/grandes o aviso completo aparece.
// O rótulo e a mensagem de estágio vêm SOMENTE do estágio declarado; o estado
// das flags de operação real é uma nota separada (ver src/lib/stage-banner.ts).
// Ref.: PLANO §4.1 item 11 (banner global de estágio).
// ─────────────────────────────────────────────────────────────────────────────

export function StageBannerView({ content }: { content: StageBannerContent }) {
  const [expanded, setExpanded] = useState(false);
  const { label, short, message, controlsNote } = content;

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
        <span className="hidden text-center md:inline">
          {message}
          {controlsNote ? (
            <span data-testid="stage-banner-controls" className="block font-normal">
              {controlsNote}
            </span>
          ) : null}
        </span>
        {/* Mobile: resumo + expandir */}
        <span className="md:hidden">
          {expanded ? (controlsNote ? `${message} ${controlsNote}` : message) : short}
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

export function StageBanner() {
  const content = stageBannerContent(productStage(), enabledRealOperationFlags());
  return content ? <StageBannerView content={content} /> : null;
}
