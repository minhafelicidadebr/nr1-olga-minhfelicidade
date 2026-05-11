import { createFileRoute } from "@tanstack/react-router";

const docs = [
  "DRPS — Diagnóstico de Riscos Psicossociais",
  "PGR-NR1 (texto inserível)",
  "RA-NR1 — Relatório de Análise",
  "Plano de Ação NR-1",
  "Inventário de Riscos Psicossociais",
  "Carta de Comunicação aos Trabalhadores",
  "Política de Saúde Mental",
  "Mapa de Calor por Unidade",
  "Relatório de Reavaliação",
  "Certificado de Conformidade",
];

export const Route = createFileRoute("/_authenticated/documents")({
  component: DocsPage,
});

function DocsPage() {
  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Fábrica de PDFs</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Documentos auditáveis
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          10 artefatos versionados com hash SHA-256 — prontos para auditor, sindicato e MTE.
        </p>
      </header>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {docs.map((d, i) => (
          <li
            key={d}
            className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-soft transition hover:border-primary/40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground font-display font-semibold">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">{d}</p>
              <p className="text-[11px] text-muted-foreground">Disponível após fechamento do ciclo.</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
