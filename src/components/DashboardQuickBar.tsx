import { Link } from "@tanstack/react-router";
import { ClipboardList, FileText, ListChecks, Sparkles } from "lucide-react";

const ACTIONS = [
  { to: "/cycles", label: "Novo ciclo", icon: ClipboardList },
  { to: "/actions", label: "Plano de ação", icon: ListChecks },
  { to: "/documents", label: "Documentos", icon: FileText },
  { to: "/estrategia", label: "EstratégIA", icon: Sparkles },
] as const;

/** Atalhos sempre à mão: reduz cliques entre as decisões mais frequentes do dia. */
export function DashboardQuickBar() {
  return (
    <nav
      aria-label="Atalhos rápidos"
      className="sticky top-2 z-20 mb-6 flex gap-2 overflow-x-auto rounded-2xl border border-border/70 bg-card/85 p-2 shadow-soft backdrop-blur"
    >
      {ACTIONS.map((action) => (
        <Link
          key={action.to}
          to={action.to}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-ring"
          activeProps={{ className: "bg-secondary text-foreground" }}
        >
          <action.icon className="h-4 w-4 text-primary" />
          {action.label}
        </Link>
      ))}
    </nav>
  );
}
