import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/estrategia")({
  component: EstrategiaPage,
});

function EstrategiaPage() {
  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">RAG verificável</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Sra. EstratégIA
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Mentora digital NR-1. Toda resposta com direto + fundamento + limites + fontes.
        </p>
      </header>

      <section className="mt-8 rounded-3xl border border-border bg-gradient-to-br from-primary to-primary-glow p-2 shadow-elegant">
        <div className="rounded-[1.4rem] bg-card p-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
              SE
            </div>
            <div>
              <p className="font-display text-base font-semibold text-foreground">Sra. EstratégIA</p>
              <p className="text-xs text-muted-foreground">corpus: Guia MTE 2026 · ISO 45003 · COPSOQ-PT 2013</p>
            </div>
          </div>
          <div className="mt-6 rounded-xl border border-dashed border-border bg-background/60 p-6 text-center">
            <p className="font-display text-base font-semibold text-foreground">
              Chat disponível na Fase F5
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              A ingestão do corpus em pgvector e o pipeline RAG serão ativados nos JSONs 08 + 09.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
