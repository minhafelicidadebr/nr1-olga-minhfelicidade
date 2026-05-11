import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/actions")({
  component: ActionsPage,
});

function ActionsPage() {
  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Plano de ação</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Hierarquia de controles
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Recomendações por dimensão alinhadas a NR-1, ISO 45003 e Guia MTE 2026 — com responsável,
          prazo e evidência.
        </p>
      </header>
      <div className="mt-8 rounded-2xl border border-dashed border-border bg-card/60 p-10 text-center">
        <p className="font-display text-lg font-semibold text-foreground">Nenhum plano gerado ainda</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Após o cálculo do risco, gere recomendações automatizadas por dimensão.
        </p>
      </div>
    </div>
  );
}
