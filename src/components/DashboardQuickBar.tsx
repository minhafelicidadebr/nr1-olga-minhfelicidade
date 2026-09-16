import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ClipboardList, FileText, ListChecks, Sparkles } from "lucide-react";

const ACTIONS = [
  { to: "/cycles", label: "Novo ciclo", hint: "Iniciar diagnóstico", icon: ClipboardList },
  { to: "/actions", label: "Plano de ação", hint: "Tratar prioridades", icon: ListChecks },
  { to: "/documents", label: "Documentos", hint: "Gerar evidências", icon: FileText },
  { to: "/estrategia", label: "EstratégIA", hint: "Analisar cenário", icon: Sparkles },
] as const;

/** Atalhos sempre à mão: reduz cliques entre as decisões mais frequentes do dia. */
export function DashboardQuickBar() {
  return (
    <nav
      aria-label="Atalhos rápidos"
      className="sticky top-2 z-20 mb-7 grid grid-cols-2 gap-1 overflow-hidden rounded-2xl border border-border/70 bg-card/90 p-1.5 shadow-soft backdrop-blur md:grid-cols-4"
    >
      {ACTIONS.map((action) => (
        <Link
          key={action.to}
          to={action.to}
          className="group flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-ring"
          activeProps={{ className: "bg-secondary text-foreground" }}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
            <action.icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-xs font-semibold text-foreground">
              {action.label}
            </span>
            <span className="hidden truncate text-[10px] font-normal text-muted-foreground sm:block">
              {action.hint}
            </span>
          </span>
          <ArrowUpRight className="hidden h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:opacity-100 lg:block" />
        </Link>
      ))}
    </nav>
  );
}
