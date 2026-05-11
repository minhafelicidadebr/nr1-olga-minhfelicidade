import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/risk")({
  component: RiskPage,
});

const dimensions = [
  "Demandas quantitativas",
  "Ritmo de trabalho",
  "Demandas emocionais",
  "Influência no trabalho",
  "Possibilidade de desenvolvimento",
  "Significado do trabalho",
  "Reconhecimento",
  "Apoio social de colegas",
  "Apoio social de superiores",
  "Justiça e respeito",
  "Confiança vertical",
  "Conflito trabalho-família",
];

function RiskPage() {
  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Engine NR-1</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Matriz AIHA 5×5
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Probabilidade × severidade por dimensão psicossocial. Os scores aparecem aqui após o
          fechamento do ciclo (mín. 5 respondentes por recorte).
        </p>
      </header>

      <section className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {dimensions.map((d, i) => (
          <article key={d} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
              Dimensão {String(i + 1).padStart(2, "0")}
            </p>
            <h3 className="mt-1 font-display text-base font-semibold text-foreground">{d}</h3>
            <div className="mt-4 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-2 rounded-full"
                  style={{
                    background:
                      n === 1
                        ? "var(--color-chart-1)"
                        : n === 2
                          ? "var(--color-chart-2)"
                          : n === 3
                            ? "var(--color-chart-3)"
                            : n === 4
                              ? "var(--color-chart-4)"
                              : "var(--color-chart-5)",
                    opacity: 0.3,
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Aguardando ciclo COPSOQ encerrado.</p>
          </article>
        ))}
      </section>
    </div>
  );
}
