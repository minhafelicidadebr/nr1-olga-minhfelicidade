import { productStage, isSyntheticDemo } from "@/lib/flags";

// ─────────────────────────────────────────────────────────────────────────────
// StageBanner — Banner global de verdade (Onda 0)
// ─────────────────────────────────────────────────────────────────────────────
// Exibe, de forma persistente e não dispensável, o estágio real do produto.
// Enquanto os bloqueadores P0 não forem fechados, a plataforma roda em
// DEMO SINTÉTICA e não deve ser usada com dados reais de trabalhadores.
// Ref.: PLANO §4.1 item 11 (banner global de estágio).
// ─────────────────────────────────────────────────────────────────────────────

export function StageBanner() {
  const stage = productStage();
  if (stage === "producao") return null;

  const demo = isSyntheticDemo();
  const label = demo ? "DEMO SINTÉTICA" : stage === "piloto" ? "PILOTO CONTROLADO" : "PRÉ-PRODUÇÃO";
  const message = demo
    ? "Ambiente de demonstração com dados sintéticos. Não colete nem insira dados reais de trabalhadores. Métricas, riscos e documentos são ilustrativos e não constituem avaliação NR-1."
    : "Ambiente restrito. Operação sujeita a revisão humana e limites explícitos. Não substitui PGR nem laudo consolidado.";

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900"
    >
      <span className="mr-2 inline-flex items-center rounded-full bg-amber-200 px-2 py-0.5 font-semibold uppercase tracking-wide">
        {label}
      </span>
      {message}
    </div>
  );
}
