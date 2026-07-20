// Primitivos visuais compartilhados — Sprint 1 do Design System NR-1.
// Substituem cópias espalhadas de Empty/Loading/Error/Kpi/SectionHeader
// em 6+ rotas. Sem dependências novas. Tokens semânticos puros.

import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RefreshCw, type LucideIcon } from "lucide-react";

/* -------------------------------------------------------------------------- */
/*  SectionHeader — cabeçalho consistente para qualquer seção/rota            */
/* -------------------------------------------------------------------------- */
export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end animate-fade-in">
      <div>
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground text-pretty">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*  KpiCard — card de KPI padronizado com faixa colorida superior             */
/* -------------------------------------------------------------------------- */
export type KpiTone = "primary" | "teal" | "gold" | "green" | "danger" | "info";

const toneVar: Record<KpiTone, string> = {
  primary: "var(--primary)",
  teal: "var(--brand-teal)",
  gold: "var(--brand-sun)",
  green: "var(--brand-green)",
  danger: "var(--destructive)",
  info: "var(--info)",
};

export function KpiCard({
  label,
  value,
  hint,
  tone = "primary",
  icon: Icon,
  trend,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: KpiTone;
  icon?: LucideIcon;
  trend?: { dir: "up" | "down" | "flat"; label: string };
}) {
  const trendColor =
    trend?.dir === "up"
      ? "text-success"
      : trend?.dir === "down"
        ? "text-destructive"
        : "text-muted-foreground";
  const trendArrow = trend?.dir === "up" ? "↑" : trend?.dir === "down" ? "↓" : "→";

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft transition hover:shadow-elegant hover-scale">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: toneVar[tone] }} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {label}
        </p>
        {Icon && (
          <span
            className="grid h-8 w-8 place-items-center rounded-lg"
            style={{
              backgroundColor: `color-mix(in oklab, ${toneVar[tone]} 12%, transparent)`,
              color: toneVar[tone],
            }}
            aria-hidden
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground">
        {value}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2">
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {trend && (
          <span className={`text-xs font-semibold ${trendColor}`}>
            {trendArrow} {trend.label}
          </span>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  EmptyState — estado vazio amigável                                        */
/* -------------------------------------------------------------------------- */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  body,
  cta,
}: {
  icon?: LucideIcon;
  title: string;
  body?: string;
  cta?: { to: string; label: string } | { onClick: () => void; label: string };
}) {
  const isLink = cta && "to" in cta;
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface-1 p-8 text-center animate-fade-in">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-4 font-display text-lg font-semibold text-foreground">{title}</p>
      {body && <p className="mt-1 text-sm text-muted-foreground text-pretty">{body}</p>}
      {cta &&
        (isLink ? (
          <Link
            to={(cta as { to: string }).to}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 focus-ring"
          >
            {cta.label} →
          </Link>
        ) : (
          <button
            onClick={(cta as { onClick: () => void }).onClick}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 focus-ring"
          >
            {cta.label} →
          </button>
        ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  LoadingShimmer — skeleton em linhas, consistente em toda a aplicação      */
/* -------------------------------------------------------------------------- */
export function LoadingShimmer({
  rows = 3,
  className = "",
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 w-full rounded-xl animate-shimmer"
          style={{ animationDelay: `${i * 80}ms` }}
        />
      ))}
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  ErrorPanel — erro com retry padronizado                                   */
/* -------------------------------------------------------------------------- */
export function ErrorPanel({
  title = "Algo deu errado",
  message,
  retry,
}: {
  title?: string;
  message?: string;
  retry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 animate-fade-in"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-destructive/15 text-destructive">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <p className="font-display text-sm font-semibold text-foreground">{title}</p>
          {message && <p className="mt-1 text-xs text-muted-foreground">{message}</p>}
          {retry && (
            <button
              onClick={retry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/10 focus-ring"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
