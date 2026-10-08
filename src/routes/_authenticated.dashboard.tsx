import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo } from "react";
import {
  Activity,
  CalendarClock,
  ShieldCheck,
  Users,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  FileSignature,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  ArrowUpRight,
  Target,
} from "lucide-react";
import { DashboardHelp, DashboardLearningPath, type GuideTopic } from "@/components/dashboard/DashboardGuide";
import { Button } from "@/components/ui/button";
import { DashboardQuickBar } from "@/components/DashboardQuickBar";
import { supabase } from "@/integrations/supabase/client";
import { SectionHeader, KpiCard, EmptyState, LoadingShimmer } from "@/components/ui/state";
import { computeMaturity, radarPath, type MaturityAxis } from "@/lib/maturity";
import { parseErgoLabel, scoreErgonomics } from "@/lib/ergonomics";
import { instrumentShortLabel } from "@/lib/instruments/display";
import { getBenchmark, listAuditEvents, verifyAuditChain } from "@/lib/audit.functions";
import {
  ACTION_DEADLINE_LABEL,
  actionDeadline,
  fetchGroActions,
  formatIsoDate,
  groActionQueryKeys,
  operationalToday,
  summarizeGroActions,
} from "@/lib/gro/actions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [
    { title: "Painel de gestão NR-1 · Instituto Felicidade Para Todos" },
    { name: "description", content: "Prioridades, maturidade operacional e evidências com orientação contextual para a gestão de riscos psicossociais." },
    { property: "og:title", content: "Painel de gestão NR-1 · Instituto Felicidade Para Todos" },
    { property: "og:description", content: "Entenda os sinais, escolha prioridades e acompanhe ações e evidências." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DashboardPage,
});

type Cycle = {
  id: string;
  name: string;
  instrument: string;
  status: string;
  opens_at: string | null;
  closes_at: string | null;
};

function DashboardPage() {
  const { data: cycles, isLoading: loadingCycles } = useQuery({
    queryKey: ["cycles", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, name, instrument, status, opens_at, closes_at")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []) as Cycle[];
    },
  });

  const { data: units } = useQuery({
    queryKey: ["units", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase.from("units").select("id, name, headcount");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Governed GRO actions of the caller's org (RLS-scoped), all cycles.
  const { data: actions, error: actionsError } = useQuery({
    queryKey: groActionQueryKeys.dashboard(),
    queryFn: () => fetchGroActions(supabase),
  });

  const { data: invitations } = useQuery({
    queryKey: ["invitations", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase.from("invitations").select("id, max_uses, uses");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Aggregate RPC — `responses` nega SELECT direto por RLS (anti-correlação).
  const { data: responsesCount } = useQuery({
    queryKey: ["responses", "count", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_response_count");
      if (error) throw error;
      return (typeof data === "number" ? data : Number(data ?? 0)) as number;
    },
  });

  // Linhas de org_controls para (a) contagem real de controles adotados e
  // (b) score do eixo Ergonomia via checklist NR-17 (Onda 15). Os itens do
  // checklist compartilham a tabela com prefixo reservado e por isso são
  // excluídos da contagem de controles do catálogo.
  const { data: orgControlRows } = useQuery({
    queryKey: ["org_controls", "rows", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("org_controls")
        .select("id, control_key, custom_label");
      if (error) throw error;
      return (data ?? []) as {
        id: string;
        control_key: string | null;
        custom_label: string | null;
      }[];
    },
  });

  const ergonomics = useMemo(() => {
    if (!orgControlRows) return null;
    const keys = orgControlRows
      .map((r) => parseErgoLabel(r.custom_label))
      .filter((k): k is string => k !== null);
    return keys.length > 0 ? scoreErgonomics(keys) : null;
  }, [orgControlRows]);

  const orgControlsCount = useMemo(
    () =>
      orgControlRows
        ? orgControlRows.filter((r) => parseErgoLabel(r.custom_label) === null).length
        : undefined,
    [orgControlRows],
  );

  const { data: catalogCount } = useQuery({
    queryKey: ["control_catalog", "count", "dashboard"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("control_catalog")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const { data: docsCount } = useQuery({
    queryKey: ["documents", "count", "dashboard"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("documents")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const totalHeadcount = units?.reduce((s, u) => s + (u.headcount ?? 0), 0) ?? 0;
  const activeCycles = cycles?.filter((c) => c.status === "open").length ?? 0;

  const now = Date.now();
  const today = operationalToday();
  const actionSummary = useMemo(
    () => (actions ? summarizeGroActions(actions, today) : null),
    [actions, today],
  );
  const overdueCount = actionSummary?.overdue ?? 0;
  // Next pending dated commitment (implementation or effectiveness review).
  const nextAction = actionSummary?.next
    ? {
        title: actionSummary.next.action.title,
        due_date: actionSummary.next.deadline.date,
        kind: actionSummary.next.deadline.kind,
      }
    : null;

  // 90-day timeline events: cycle opens/closes + pending action deadlines
  const timelineEvents = useMemo(() => {
    const end = now + 90 * 24 * 3600 * 1000;
    const evs: {
      date: number;
      label: string;
      kind: "open" | "close" | "action";
      tone: string;
      /** Date-only events carry their own calendar day count and label. */
      days?: number;
      dateLabel?: string;
      kindLabel?: string;
    }[] = [];
    (cycles ?? []).forEach((c) => {
      if (c.opens_at) {
        const d = new Date(c.opens_at).getTime();
        if (d >= now && d <= end)
          evs.push({ date: d, label: `Abre: ${c.name}`, kind: "open", tone: "var(--brand-teal)" });
      }
      if (c.closes_at) {
        const d = new Date(c.closes_at).getTime();
        if (d >= now && d <= end)
          evs.push({ date: d, label: `Fecha: ${c.name}`, kind: "close", tone: "var(--primary)" });
      }
    });
    (actions ?? []).forEach((a) => {
      const deadline = actionDeadline(a, today);
      if (!deadline || deadline.overdue || deadline.daysLeft > 90) return;
      evs.push({
        // Sort key only: noon UTC of the deadline day.
        date: Date.parse(`${deadline.date}T12:00:00Z`),
        label: a.title,
        kind: "action",
        tone: "var(--brand-sun)",
        days: deadline.daysLeft,
        dateLabel: formatIsoDate(deadline.date, "short"),
        kindLabel: ACTION_DEADLINE_LABEL[deadline.kind],
      });
    });
    return evs.sort((x, y) => x.date - y.date).slice(0, 12);
  }, [cycles, actions, now, today]);

  const closedCycles = cycles?.filter((c) => c.status === "closed").length ?? 0;
  const invitationsTotal = invitations?.length ?? 0;
  const invitationsUses = invitations?.reduce((s, i) => s + (i.uses ?? 0), 0) ?? 0;
  // "Done" for maturity = PDCA concluded (closed), not merely implemented.
  const actionsDone = actionSummary?.closed ?? 0;
  const actionsWithOwner = (actions ?? []).filter((a) => a.owner_name.trim()).length;

  const maturity = useMemo(
    () =>
      computeMaturity({
        cyclesTotal: cycles?.length ?? 0,
        cyclesOpen: activeCycles,
        cyclesClosed: closedCycles,
        responsesTotal: responsesCount ?? 0,
        invitationsTotal,
        invitationsUses,
        actionsTotal: actions?.length ?? 0,
        actionsDone,
        actionsWithOwner,
        controlsAdopted: orgControlsCount ?? 0,
        controlsCatalog: catalogCount ?? 0,
        docsGenerated: docsCount ?? 0,
        ergonomicsScore: ergonomics?.score ?? null,
      }),
    [
      cycles,
      activeCycles,
      closedCycles,
      responsesCount,
      invitationsTotal,
      invitationsUses,
      actions,
      actionsDone,
      actionsWithOwner,
      orgControlsCount,
      catalogCount,
      docsCount,
      ergonomics,
    ],
  );

  return (
    <div className="dashboard-workspace mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">

      <header className="dashboard-masthead -mx-4 flex flex-col gap-5 bg-ink px-4 py-7 text-ink-foreground sm:-mx-8 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
              Governança psicossocial · NR-1
            </p>
            <span className="border-l border-ink-border pl-2 text-[10px] font-semibold text-ink-muted">
              Visão operacional
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink-foreground sm:text-4xl">
            Cuidar. Decidir. Acompanhar.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-ink-muted">
            Pessoas no centro. Prioridades claras. Evidências para aprender e avançar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-left lg:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              Hoje
            </p>
            <p className="text-xs font-medium text-ink-foreground">
              {new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}
            </p>
          </div>
          <Button asChild className="h-11 bg-gold text-gold-foreground hover:bg-gold/90"><Link to="/cycles">Gerenciar ciclos<ArrowRight /></Link></Button>
        </div>
      </header>

      <DashboardLearningPath />
      <div className="mt-6"><DashboardQuickBar /></div>

      <section
        className="mt-6 grid overflow-hidden border-y border-border bg-surface-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
        aria-label="Prioridade e acessos rápidos"
      >
        <div className="relative overflow-hidden border-b border-border p-5 sm:p-6 lg:border-b-0 lg:border-r">
          <div className="absolute inset-y-0 left-0 w-1 bg-gradient-primary" aria-hidden />
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            Prioridade do dia
          </p>
          <div className="mt-3 flex items-start gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${actionsError || overdueCount > 0 ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}
            >
              {actionsError || overdueCount > 0 ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                {actionsError
                  ? "Plano de ação indisponível"
                  : overdueCount > 0
                    ? `${overdueCount} ${overdueCount === 1 ? "ação exige" : "ações exigem"} atenção`
                    : nextAction
                      ? "Operação no prazo"
                      : "Defina o próximo compromisso"}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground" role="status">
                {actionsError
                  ? "Não foi possível consultar as ações governadas. Os prazos não foram verificados."
                  : overdueCount > 0
                    ? "Revise responsáveis, prazos e evidências para retomar o acompanhamento."
                    : nextAction
                      ? `Próximo compromisso: ${truncate(nextAction.title, 56)} (${ACTION_DEADLINE_LABEL[nextAction.kind].toLowerCase()}), em ${formatIsoDate(nextAction.due_date, "short")}.`
                      : "Inicie um ciclo COPSOQ ou registre o próximo compromisso operacional."}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              to={actionsError || overdueCount > 0 || nextAction ? "/actions" : "/cycles"}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 focus-ring"
            >
              {actionsError
                ? "Abrir plano de ação"
                : overdueCount > 0 || nextAction
                  ? "Resolver agora"
                  : "Iniciar próximo passo"}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            {nextAction && !actionsError && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarClock className="h-3.5 w-3.5" />
                Prazo {formatIsoDate(nextAction.due_date, "short")}
              </span>
            )}
          </div>
        </div>

        <nav className="grid grid-cols-3" aria-label="Acessos rápidos">
          {[
            { to: "/company", label: "Empresa", hint: "Estrutura", icon: Building2 },
            { to: "/controls", label: "Controles", hint: "NR-1", icon: ClipboardCheck },
            { to: "/documents", label: "Documentos", hint: "Evidências", icon: FileText },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex min-w-0 flex-col justify-center border-r border-border px-3 py-5 text-center transition last:border-r-0 hover:bg-surface-1 focus-ring sm:px-5"
            >
              <item.icon
                className="mx-auto h-5 w-5 text-primary transition group-hover:-translate-y-0.5"
                aria-hidden
              />
              <span className="mt-2 truncate text-sm font-semibold text-foreground">
                {item.label}
              </span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">{item.hint}</span>
            </Link>
          ))}
        </nav>
      </section>

      {/* KPI row — contexto, leitura visual e acesso direto */}
      <section
        className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Indicadores-chave"
      >
        <ExecutiveMetricCard
          topic="maturity"
          label="Maturidade NR-1"
          value={`${maturity.score}%`}
          hint={`Nível ${maturity.level} · ${maturity.levelLabel}`}
          icon={ShieldCheck}
          progress={maturity.score}
          to="/readiness"
        />
        <ExecutiveMetricCard
          topic="cycles"
          label="Ciclos ativos"
          value={activeCycles}
          hint={`${cycles?.length ?? 0} ciclos no histórico`}
          icon={Activity}
          progress={
            (cycles?.length ?? 0) > 0 ? Math.round((activeCycles / (cycles?.length ?? 1)) * 100) : 0
          }
          to="/cycles"
        />
        <ExecutiveMetricCard
          topic="people"
          label="Trabalhadores elegíveis"
          value={totalHeadcount.toLocaleString("pt-BR")}
          hint={`${units?.length ?? 0} unidades cadastradas`}
          icon={Users}
          to="/company"
        />
        <ExecutiveMetricCard
          topic="actions"
          label="Ações atrasadas"
          value={actionsError ? "—" : overdueCount}
          hint={
            actionsError
              ? "falha ao consultar ações"
              : !actionSummary
                ? "carregando…"
                : actionSummary.total === 0
                  ? "nenhuma ação governada"
                  : overdueCount === 0
                    ? "tudo no prazo"
                    : `${actionSummary.overdueImplementation} implementação · ${actionSummary.overdueEffectivenessReview} eficácia`
          }
          icon={actionsError || overdueCount > 0 ? AlertTriangle : CheckCircle2}
          progress={
            actionSummary?.total
              ? Math.round(((actionSummary.total - overdueCount) / actionSummary.total) * 100)
              : actionsError
                ? 0
                : 100
          }
          critical={!!actionsError || overdueCount > 0}
          to="/actions"
        />
      </section>

      {/* Radar de Maturidade — Guia MTE 2026, 6 eixos */}
      <section className="mt-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Entender · leitura dos eixos</p><DashboardHelp topic="maturity" /></div>
        <MaturityRadarCard maturity={maturity} nextAction={nextAction} />
      </section>

      {/* Sprint 4 — Benchmark setorial + Trilha de auditoria */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Acompanhar · contexto e rastreabilidade</p><DashboardHelp topic="evidence" /></div>
      <section className="mt-3 grid gap-6 lg:grid-cols-2">
        <BenchmarkCard axes={maturity.axes} />
        <AuditTrailCard />
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Timeline 90d */}
        <Card title="Próximos 90 dias" subtitle="Aberturas, fechamentos e ações com prazo">
          {loadingCycles ? (
            <LoadingShimmer rows={4} />
          ) : timelineEvents.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nada agendado nos próximos 90 dias"
              body="Quando você abrir um ciclo ou criar ações com prazo, elas aparecem aqui."
              cta={{ to: "/cycles", label: "Abrir ciclo" }}
            />
          ) : (
            <ol className="relative space-y-3 border-l-2 border-border pl-5">
              {timelineEvents.map((e, i) => {
                const days = e.days ?? Math.max(0, Math.round((e.date - now) / (24 * 3600 * 1000)));
                return (
                  <li
                    key={i}
                    className="relative animate-fade-in"
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <span
                      className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-background"
                      style={{ background: e.tone }}
                      aria-hidden
                    />
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-1 px-3 py-2 transition hover:bg-surface-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{e.label}</p>
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                          {e.kind === "open"
                            ? "Abertura"
                            : e.kind === "close"
                              ? "Fechamento"
                              : (e.kindLabel ?? "Ação")}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold text-foreground">
                          {e.dateLabel ?? formatShortDate(new Date(e.date).toISOString())}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {days === 0 ? "hoje" : `em ${days}d`}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        {/* Pendências do gestor */}
        <Card title="Seu roteiro de implantação" subtitle="Registros presentes não comprovam eficácia ou conformidade">
          {(() => {
            const steps = [
              (units?.length ?? 0) > 0,
              (cycles?.length ?? 0) > 0,
              activeCycles > 0,
              (actions?.length ?? 0) > 0,
              (docsCount ?? 0) > 0,
              (orgControlsCount ?? 0) > 0,
              closedCycles > 0,
            ];
            const done = steps.filter(Boolean).length;
            const pct = Math.round((done / steps.length) * 100);
            return (
              <div className="mb-4 rounded-xl bg-surface-1 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    {done}/{steps.length} completas
                  </span>
                  <span
                    className={`font-display font-bold ${pct >= 80 ? "text-success" : pct >= 50 ? "text-primary" : "text-warning"}`}
                  >
                    {pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full transition-all ${pct >= 80 ? "bg-success" : pct >= 50 ? "bg-primary" : "bg-warning"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}
          <ol className="space-y-3">
            <PendingItem
              n={1}
              done={(units?.length ?? 0) > 0}
              title="Cadastrar unidades"
              desc="Defina recortes com headcount."
              to="/company"
            />
            <PendingItem
              n={2}
              done={(cycles?.length ?? 0) > 0}
              title="Abrir ciclo COPSOQ II"
              desc="Confira instrumento e aprovações."
              to="/cycles"
            />
            <PendingItem
              n={3}
              done={activeCycles > 0}
              title="Distribuir convites"
              desc="Comunique finalidade e privacidade."
              to="/cycles"
            />
            <PendingItem
              n={4}
              done={(actions?.length ?? 0) > 0}
              title="Cadastrar plano de ação"
              desc="Mapear controles por dimensão."
              to="/actions"
            />
            <PendingItem
              n={5}
              done={(docsCount ?? 0) > 0}
              title="Preparar documentos para revisão"
              desc="DRPS, PGR-NR1 e plano."
              to="/documents"
            />
            <PendingItem
              n={6}
              done={(orgControlsCount ?? 0) > 0}
              title="Registrar controles implantados"
              desc="ISO 45003 — hierarquia de controle."
              to="/controls"
            />
            <PendingItem
              n={7}
              done={closedCycles > 0}
              title="Fechar ciclo e ver Cockpit"
              desc="Painel de risco consolidado."
              to="/cockpit"
            />
          </ol>
        </Card>
      </section>

      <section className="mt-6">
        <Card title="Últimos ciclos" subtitle="Diagnóstico COPSOQ II">
          {loadingCycles ? (
            <LoadingShimmer rows={3} />
          ) : !cycles || cycles.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="Nenhum ciclo ainda"
              body="Crie o primeiro ciclo de avaliação COPSOQ para começar o diagnóstico NR-1."
              cta={{ to: "/cycles", label: "Criar ciclo" }}
            />
          ) : (
            <ul className="divide-y divide-border">
              {cycles.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {instrumentShortLabel(c.instrument)} ·{" "}
                      {c.opens_at
                        ? new Date(c.opens_at).toLocaleDateString("pt-BR")
                        : "data a definir"}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft transition hover:shadow-elegant">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </header>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ExecutiveMetricCard({
  topic,
  label,
  value,
  hint,
  icon: Icon,
  progress,
  critical = false,
  to,
}: {
  topic: GuideTopic;
  label: string;
  value: string | number;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  progress?: number;
  critical?: boolean;
  to: string;
}) {
  const safeProgress = progress === undefined ? undefined : Math.min(100, Math.max(0, progress));
  return (
    <article className="group relative min-w-0 rounded-lg border border-border bg-card p-5 shadow-soft transition-shadow hover:shadow-elegant">
      <Link to={to} className="block focus-ring">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            {label}
          </p>
          <p
            className={`mt-2 font-display text-3xl font-semibold ${critical ? "text-destructive" : "text-foreground"}`}
          >
            {value}
          </p>
        </div>
        <span
          className={`grid h-10 w-10 place-items-center rounded-xl ${critical ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="truncate text-[11px] text-muted-foreground">{hint}</p>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
      </div>
      {safeProgress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div
            className={`h-full rounded-full transition-all ${critical ? "bg-destructive" : "bg-primary"}`}
            style={{ width: `${safeProgress}%` }}
          />
        </div>
      )}
      </Link>
      <div className="mt-4 border-t border-border pt-2"><DashboardHelp topic={topic} /></div>
    </article>
  );
}

function PendingItem({
  n,
  done,
  title,
  desc,
  to,
}: {
  n: number;
  done: boolean;
  title: string;
  desc: string;
  to: string;
}) {
  return (
    <li>
      <Link
        to={to}
        className="group flex items-start gap-3 rounded-xl p-2 transition hover:bg-surface-1 focus-ring"
      >
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-sm font-semibold transition ${
            done
              ? "bg-success/15 text-success"
              : "bg-primary/10 text-primary group-hover:bg-primary/20"
          }`}
          aria-hidden
        >
          {done ? <CheckCircle2 className="h-4 w-4" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-medium ${done ? "text-muted-foreground line-through" : "text-foreground"}`}
          >
            {title}
          </p>
          <p className="text-xs text-muted-foreground">{desc}</p>
        </div>
        <ArrowRight
          className="mt-1 h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
          aria-hidden
        />
      </Link>
    </li>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    draft: { label: "Rascunho", cls: "bg-secondary text-secondary-foreground" },
    open: { label: "Aberto", cls: "bg-success/15 text-success" },
    closed: { label: "Fechado", cls: "bg-primary/15 text-primary" },
    archived: { label: "Arquivado", cls: "bg-muted text-muted-foreground" },
  };
  const s = map[status] ?? map.draft;
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>
      {s.label}
    </span>
  );
}

// `labelInstrument` local foi removido: rotulava `srq20` e `copsoq_iii_brasil`
// como "COPSOQ II médio". A fonte única agora é `instrumentShortLabel`.

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function truncate(s: string, n: number) {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

/* -------------------------------------------------------------------------- */
/*  MaturityRadarCard — radar 6 eixos NR-1 (Guia MTE 2026)                   */
/* -------------------------------------------------------------------------- */
function MaturityRadarCard({
  maturity,
  nextAction,
}: {
  maturity: {
    score: number;
    level: number;
    levelLabel: string;
    axes: MaturityAxis[];
  };
  nextAction?: { title: string; due_date: string } | null;
}) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const path = radarPath(maturity.axes, size);
  const weakestAxis = [...maturity.axes].sort((a, b) => a.score - b.score)[0];

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft transition hover:shadow-elegant">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Índice de Maturidade NR-1
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold text-foreground">
            Nível {maturity.level} · {maturity.levelLabel}
          </h2>
          <p className="text-xs text-muted-foreground">
            Referência: Guia Oficial MTE 2026 — 6 eixos ponderados sobre dados vivos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {weakestAxis && (
            <span className="inline-flex items-center gap-2 rounded-full border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-foreground">
              <Target className="h-3.5 w-3.5 text-warning" />
              Foco: {weakestAxis.label} · {weakestAxis.score}%
            </span>
          )}
          {nextAction && (
            <Link
              to="/actions"
              className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1"
            >
              <CalendarClock className="h-3.5 w-3.5 text-primary" aria-hidden />
              Próxima ação: {formatIsoDate(nextAction.due_date, "short")} ·{" "}
              {truncate(nextAction.title, 28)}
            </Link>
          )}
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[auto_1fr] lg:items-center">
        <div className="mx-auto shrink-0">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={`Radar de maturidade ${maturity.score}%`}
          >
            {/* Grid rings */}
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <polygon
                key={f}
                points={maturity.axes
                  .map((_, i) => {
                    const angle = (Math.PI * 2 * i) / maturity.axes.length - Math.PI / 2;
                    return `${cx + Math.cos(angle) * r * f},${cy + Math.sin(angle) * r * f}`;
                  })
                  .join(" ")}
                fill="none"
                stroke="var(--border)"
                strokeWidth={0.75}
                opacity={f === 1 ? 0.9 : 0.35}
              />
            ))}
            {/* Axes */}
            {maturity.axes.map((_, i) => {
              const angle = (Math.PI * 2 * i) / maturity.axes.length - Math.PI / 2;
              return (
                <line
                  key={i}
                  x1={cx}
                  y1={cy}
                  x2={cx + Math.cos(angle) * r}
                  y2={cy + Math.sin(angle) * r}
                  stroke="var(--border)"
                  strokeWidth={0.75}
                  opacity={0.5}
                />
              );
            })}
            {/* Data polygon */}
            <path
              d={path}
              fill="color-mix(in oklab, var(--primary) 18%, transparent)"
              stroke="var(--primary)"
              strokeWidth={2}
            />
            {maturity.axes.map((a, i) => {
              const angle = (Math.PI * 2 * i) / maturity.axes.length - Math.PI / 2;
              const rr = (a.score / 100) * r;
              return (
                <circle
                  key={a.key}
                  cx={cx + Math.cos(angle) * rr}
                  cy={cy + Math.sin(angle) * rr}
                  r={3}
                  fill="var(--primary)"
                />
              );
            })}
            {/* Center score */}
            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              className="fill-foreground font-display"
              fontSize="28"
              fontWeight={700}
            >
              {maturity.score}
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize="10"
            >
              /100
            </text>
          </svg>
        </div>

        <ul className="space-y-2">
          {maturity.axes.map((a) => {
            const tone =
              a.score >= 68
                ? "bg-success"
                : a.score >= 50
                  ? "bg-primary"
                  : a.score >= 30
                    ? "bg-warning"
                    : "bg-destructive";
            return (
              <li key={a.key} className="rounded-xl bg-surface-1 p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-foreground">{a.label}</p>
                  <span className="font-display text-sm font-semibold text-foreground">
                    {a.score}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full ${tone} transition-all`}
                    style={{ width: `${a.score}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {a.hint} · peso {Math.round(a.weight * 100)}%
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */
/*  Sprint 4 — Benchmark setorial (comparativo maturidade vs. setor)         */
/* ------------------------------------------------------------------------- */

const AXIS_LABELS: Record<string, string> = {
  gro: "GRO",
  participacao: "Participação",
  ergonomia: "Ergonomia",
  plano_acao: "Plano de ação",
  monitoramento: "Monitoramento",
  evidencia: "Evidência",
};

function BenchmarkCard({ axes }: { axes: MaturityAxis[] }) {
  const fetchBenchmark = useServerFn(getBenchmark);
  const { data, isLoading } = useQuery({
    queryKey: ["benchmark"],
    queryFn: () => fetchBenchmark({ data: {} as never }),
    staleTime: 5 * 60 * 1000,
  });

  const rows = data?.rows ?? [];
  const sector = data?.sector ?? "geral";

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-elegant">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">
            Benchmark setorial
          </p>
          <h3 className="text-lg font-semibold text-foreground">
            Você vs. setor <span className="text-primary">{sector}</span>
          </h3>
        </div>
        <BarChart3 className="h-6 w-6 text-primary" aria-hidden />
      </div>
      {isLoading ? (
        <LoadingShimmer rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Sem benchmark"
          body="Cadastre o setor da organização para comparar."
        />
      ) : (
        <ul className="space-y-3">
          {axes.map((a) => {
            const b = rows.find((r) => r.axis_key === a.key);
            if (!b) return null;
            const mean = Number(b.mean_score);
            const p25 = Number(b.p25);
            const p75 = Number(b.p75);
            const diff = a.score - mean;
            const tone =
              diff >= 5
                ? "text-emerald-600"
                : diff <= -5
                  ? "text-rose-600"
                  : "text-muted-foreground";
            return (
              <li key={a.key} className="animate-fade-in">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{AXIS_LABELS[a.key]}</span>
                  <span className={tone}>
                    {a.score}%{" "}
                    <span className="text-muted-foreground">vs. setor {Math.round(mean)}%</span>
                    <span className="ml-2 font-semibold">
                      {diff >= 0 ? "+" : ""}
                      {diff}
                    </span>
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-surface-2">
                  {/* p25-p75 band */}
                  <div
                    className="absolute top-0 h-full rounded-full bg-primary/20"
                    style={{ left: `${p25}%`, width: `${Math.max(2, p75 - p25)}%` }}
                    aria-hidden
                  />
                  {/* mean marker */}
                  <div
                    className="absolute top-[-2px] h-3 w-0.5 bg-muted-foreground"
                    style={{ left: `${mean}%` }}
                    aria-hidden
                  />
                  {/* your score */}
                  <div
                    className="absolute top-[-3px] h-4 w-1 rounded-sm bg-primary shadow"
                    style={{ left: `${a.score}%` }}
                    aria-hidden
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">
        Faixa clara = 25%-75% do setor · barra fina = média · marcador cheio = você. Fonte: ISO
        45003 + Guia MTE 2026.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/*  Sprint 4 — Trilha de auditoria (hash-chained, verificável)               */
/* ------------------------------------------------------------------------- */

function AuditTrailCard() {
  const fetchAudit = useServerFn(listAuditEvents);
  const verifyChain = useServerFn(verifyAuditChain);

  const { data: events, isLoading } = useQuery({
    queryKey: ["audit-events"],
    queryFn: () => fetchAudit({ data: { limit: 8 } }),
    staleTime: 60 * 1000,
  });
  const {
    data: integrity,
    refetch: recheck,
    isFetching,
  } = useQuery({
    queryKey: ["audit-verify"],
    queryFn: () => verifyChain({ data: {} as never }),
    staleTime: 5 * 60 * 1000,
  });

  const total = integrity?.total ?? 0;
  const broken = integrity?.broken ?? 0;
  const ok = total > 0 && broken === 0;

  return (
    <div className="rounded-3xl border border-border bg-card p-6 shadow-elegant">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Trilha forense</p>
          <h3 className="text-lg font-semibold text-foreground">Auditoria imutável</h3>
        </div>
        <FileSignature className="h-6 w-6 text-primary" aria-hidden />
      </div>

      <div
        className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm ${
          total === 0
            ? "border-border bg-surface-1 text-muted-foreground"
            : ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700"
        }`}
      >
        <div className="flex items-center gap-2">
          {ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          <span className="font-medium">
            {total === 0
              ? "Sem eventos registrados"
              : ok
                ? `Cadeia íntegra · ${total} eventos`
                : `${broken} elos quebrados de ${total}`}
          </span>
        </div>
        <button
          onClick={() => recheck()}
          disabled={isFetching}
          className="rounded-full border border-current px-3 py-1 text-xs font-semibold transition hover:opacity-80 disabled:opacity-50"
        >
          {isFetching ? "Verificando..." : "Reverificar"}
        </button>
      </div>

      {isLoading ? (
        <LoadingShimmer rows={4} />
      ) : (events?.length ?? 0) === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Nenhum evento auditado ainda"
          body="Ações críticas (fechar ciclo, publicar documento, alterar controles) serão registradas com hash encadeado."
        />
      ) : (
        <ol className="space-y-2">
          {(events ?? []).map((e) => (
            <li
              key={e.id}
              className="flex items-start justify-between gap-3 rounded-xl bg-surface-1 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {e.event_type} <span className="text-muted-foreground">· {e.entity}</span>
                </p>
                <p className="truncate font-mono text-[10px] text-muted-foreground" title={e.hash}>
                  #{e.hash.slice(0, 12)}
                </p>
              </div>
              <time className="whitespace-nowrap text-muted-foreground">
                {new Date(e.created_at).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">
        SHA-256 encadeado (prev_hash → hash) — evidência de não-adulteração compatível com auditoria
        MTE / Auditor Fiscal do Trabalho.
      </p>
    </div>
  );
}
