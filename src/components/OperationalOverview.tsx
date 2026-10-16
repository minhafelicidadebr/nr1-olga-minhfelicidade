import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { COPSOQ2_BR_SHORT_VERSION_ID } from "@/lib/instruments/copsoq2-br-short";
import { PilotStateBanner } from "@/components/PilotStateBanner";
import { verifyAuditChain } from "@/lib/audit.functions";
import { useServerFn } from "@tanstack/react-start";
import {
  usePilotRuntimeState,
  RUNTIME_STATE_LABEL,
  BLOCKING_REASON_LABEL,
  deriveReadinessChecklist,
  nextBestAction,
} from "@/lib/pilot-runtime-state";
import {
  DUE_SOON_DAYS,
  type AsyncStatus,
  actionStatusDisplay,
  daysUntilDate,
  evidenceAwaitingState,
  fetchActionIdsWithEvidence,
  fetchActionWriteCapability,
  fetchGroActions,
  groActionQueryKeys,
  operationalToday,
  summarizeGroActions,
} from "@/lib/gro/actions";

/** Maps a React Query result to the shared AsyncStatus (success requires data). */
function queryStatus(q: { isError: boolean; isSuccess: boolean }): AsyncStatus {
  if (q.isError) return "error";
  if (q.isSuccess) return "success";
  return "loading";
}

type Props = { mode: "cockpit" | "executive" };
type Signal = {
  id: string;
  cycle_id: string;
  dimension_label: string;
  dimension_key: string;
  signal_kind: "dimension_sum_mean" | "offensive_occurrence";
  mean_score: number | null;
  occurrence_present: boolean | null;
  n_responses: number;
  aggregate_hash: string;
};
type Cycle = { id: string; name: string; status: string; instrument_version_id: string | null };
type Review = {
  id: string;
  signal_id: string;
  status: string;
  version: number;
  risk_classification: string | null;
};
type Activation = {
  id: string;
  cycle_id: string;
  status: string;
  consent_version: string;
  privacy_notice_version: string;
  retention_policy_id: string | null;
};
type AttentionItem = { label: string; to?: string };

const statusLabels: Record<string, string> = {
  draft: "Rascunho",
  context_required: "Contexto obrigatório",
  technical_review: "Revisão técnica",
  approved: "Aprovado por humano",
  superseded: "Substituído",
  // Action statuses use the shared GRO labels (src/lib/gro/actions.ts).
  requested: "Solicitado — aguardando aprovação DPO",
  activated: "Ativado — coleta habilitada",
  revoked: "Revogado",
};

export function OperationalOverview({ mode }: Props) {
  const cycles = useQuery({
    queryKey: ["operational-overview-cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name,status,instrument_version_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Cycle[];
    },
  });
  const signals = useQuery({
    queryKey: ["operational-overview-signals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("psychosocial_signals")
        .select("*")
        .order("created_at", { ascending: false })
        .order("dimension_position");
      if (error) throw error;
      // signal_kind is a CHECK-constrained text column; the generator types it as plain string.
      return (data ?? []) as Signal[];
    },
  });
  const reviews = useQuery({
    queryKey: ["operational-overview-reviews"],
    queryFn: async (): Promise<Review[]> => {
      const { data, error } = await supabase
        .from("gro_review_versions")
        .select("id,signal_id,status,version,risk_classification")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const actions = useQuery({
    queryKey: groActionQueryKeys.overview(),
    queryFn: () => fetchGroActions(supabase),
  });
  const health = useQuery({
    queryKey: ["operational-health"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("operational_health");
      if (error) throw error;
      // operational_health RETURNS json; the generator exposes it as untyped Json.
      return data as {
        status: string;
        risk_engine: boolean;
        real_worker_responses: number;
        canonical_source_lock: string;
      };
    },
  });
  // action_write capability (owner/admin/manager). Gates the evidence read so
  // viewers never issue a query whose RLS-filtered empty result would be
  // misread as "actions without evidence".
  const canWrite = useQuery({
    queryKey: groActionQueryKeys.actionWrite(),
    queryFn: () => fetchActionWriteCapability(supabase),
  });
  // Full, paginated set of action ids that have evidence (stable keyset read).
  // A partial/failed read never becomes a count — see evidenceAwaitingState.
  const evidence = useQuery({
    queryKey: groActionQueryKeys.overviewEvidence(),
    enabled: canWrite.data === true,
    queryFn: () => fetchActionIdsWithEvidence(supabase),
  });
  const activations = useQuery({
    queryKey: ["operational-overview-activations"],
    queryFn: async (): Promise<Activation[]> => {
      const { data, error } = await supabase
        .from("pilot_activations")
        .select("id,cycle_id,status,consent_version,privacy_notice_version,retention_policy_id");
      if (error) throw error;
      return data ?? [];
    },
  });
  const verifyChainFn = useServerFn(verifyAuditChain);
  const auditIntegrity = useQuery({
    queryKey: ["operational-overview-audit"],
    queryFn: () => verifyChainFn({ data: {} as never }),
    staleTime: 60_000,
  });

  const latestCycle = cycles.data?.[0];
  const cycleSignals = latestCycle
    ? (signals.data ?? []).filter((signal) => signal.cycle_id === latestCycle.id)
    : [];
  const approved = (reviews.data ?? []).filter((review) => review.status === "approved");
  const pendingReviews = (reviews.data ?? []).filter(
    (review) => review.status !== "approved" && review.status !== "superseded",
  );
  const today = operationalToday();
  const actionRows = actions.data ?? [];
  const actionSummary = summarizeGroActions(actionRows, today);
  // "Ações sem evidência" só é confiável com capacidade confirmada E leitura de
  // evidências concluída com sucesso. Regra compartilhada e testável:
  const evidenceMetric = evidenceAwaitingState({
    capability: { status: queryStatus(canWrite), canWrite: canWrite.data },
    actionsStatus: queryStatus(actions),
    actions: actionRows,
    // The evidence query is disabled for non-writers; its status is only
    // consulted after a writer is confirmed, so "idle while disabled" is fine.
    evidenceStatus: queryStatus(evidence),
    actionIdsWithEvidence: evidence.data,
  });
  // Periodic re-review requested by the LATEST effectiveness review of each action.
  const effectivenessDue = actionRows.filter(
    (a) => a.next_review_date && daysUntilDate(a.next_review_date, today) <= DUE_SOON_DAYS,
  );
  const actionMetric = (value: number) => (actions.error ? "—" : value);
  const latestActivation = latestCycle
    ? activations.data?.find((a) => a.cycle_id === latestCycle.id)
    : undefined;
  const auditOk =
    !!auditIntegrity.data && auditIntegrity.data.total > 0 && auditIntegrity.data.broken === 0;

  const attentionItems: AttentionItem[] = [];
  if (pendingReviews.length > 0) {
    attentionItems.push({
      label: `${pendingReviews.length} revisão(ões) profissional(is) pendente(s)`,
      to: "/risk-review",
    });
  }
  if (actions.error) {
    attentionItems.push({
      label: "Não foi possível consultar as ações governadas — indicadores de ação indisponíveis",
      to: "/actions",
    });
  }
  if (actionSummary.overdue > 0) {
    attentionItems.push({
      label: `${actionSummary.overdue} ação(ões) com prazo vencido (${actionSummary.overdueImplementation} de implementação, ${actionSummary.overdueEffectivenessReview} de revisão de eficácia)`,
      to: "/actions",
    });
  }
  // Alert only when the count is trustworthy (ready). Loading/restricted/error
  // never produce an "ação sem evidência" alert.
  if (evidenceMetric.kind === "ready" && evidenceMetric.count > 0) {
    attentionItems.push({
      label: `${evidenceMetric.count} ação(ões) em implementação sem evidência anexada`,
      to: "/actions",
    });
  }
  if (effectivenessDue.length > 0) {
    attentionItems.push({
      label: `${effectivenessDue.length} revisão(ões) de eficácia vencida(s) ou a vencer`,
      to: "/actions",
    });
  }
  if (latestCycle && !latestActivation) {
    attentionItems.push({
      label: "Nenhum contrato de ativação de piloto solicitado para o ciclo atual",
      to: "/pilot-activation",
    });
  }
  if (latestActivation && !latestActivation.retention_policy_id) {
    attentionItems.push({
      label: "Política de retenção ainda não anexada ao contrato de ativação",
      to: "/retention",
    });
  }
  if (auditIntegrity.data && auditIntegrity.data.broken > 0) {
    attentionItems.push({
      label: `${auditIntegrity.data.broken} elo(s) da cadeia de auditoria quebrado(s)`,
      to: "/audit",
    });
  }

  const title = mode === "executive" ? "Visão executiva operacional" : "Cockpit operacional NR-1";
  const subtitle =
    mode === "executive"
      ? "Sinais agregados, decisões humanas aprovadas e evidência de eficácia — sem score automático ou comparação entre coortes."
      : "Acompanhe a coorte congelada, a revisão profissional e o ciclo PDCA sem transformar o COPSOQ em risco automático.";

  return (
    <div className="px-6 py-10 sm:px-10">
      <PilotStateBanner cycleId={latestCycle?.id} />
      <header className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          GRO operacional · synthetic-only
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{subtitle}</p>
      </header>
      {attentionItems.length > 0 && (
        <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-800">
            Fila de atenção
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-amber-900">
            {attentionItems.map((item) =>
              item.to ? (
                <li key={item.label}>
                  <Link to={item.to} className="underline underline-offset-2 hover:opacity-80">
                    {item.label}
                  </Link>
                </li>
              ) : (
                <li key={item.label}>{item.label}</li>
              ),
            )}
          </ul>
        </section>
      )}
      <PilotReadinessCard cycleId={latestCycle?.id} />
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Sinais congelados"
          value={cycleSignals.length}
          hint="coorte fechada · k ≥ 5"
        />
        <Metric
          label="Revisões aprovadas"
          value={approved.length}
          hint="decisão humana registrada"
        />
        <Metric
          label="Ações abertas"
          value={actionMetric(actionSummary.open)}
          hint="evidência e eficácia governadas"
        />
        <Metric
          label="Risk engine"
          value={health.data?.risk_engine === false ? "OFF" : "—"}
          hint="fail-closed"
        />
      </section>
      {health.data && (
        <p className="mt-4 text-xs text-muted-foreground">
          Fonte canônica: {health.data.canonical_source_lock} · respostas real-worker:{" "}
          {health.data.real_worker_responses}
        </p>
      )}
      {latestCycle ? (
        <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Última coorte liberada
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold">{latestCycle.name}</h2>
              <p className="text-xs text-muted-foreground">
                {latestCycle.status} · sem unidade, setor ou filtro de diferenciação
              </p>
            </div>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {latestCycle.instrument_version_id === COPSOQ2_BR_SHORT_VERSION_ID
                ? "COPSOQ SHORT canônico"
                : "Instrumento não canônico"}
            </span>
          </div>
          {cycleSignals.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nenhum sinal congelado para a coorte mais recente.
            </p>
          ) : (
            <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {cycleSignals.map((signal) => (
                <SignalRow key={signal.id} signal={signal} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <p className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum ciclo disponível.
        </p>
      )}
      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display text-lg font-semibold">Governança</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <GovernanceStat
            label="Consentimento"
            value={latestActivation?.consent_version ?? "não solicitado"}
          />
          <GovernanceStat
            label="Aviso de privacidade"
            value={latestActivation?.privacy_notice_version ?? "não solicitado"}
          />
          <GovernanceStat
            label="Retenção"
            value={latestActivation?.retention_policy_id ? "anexada" : "pendente"}
          />
          <GovernanceStat
            label="Integridade da auditoria"
            value={
              auditIntegrity.isLoading
                ? "verificando…"
                : auditOk
                  ? `${auditIntegrity.data?.total ?? 0} eventos íntegros`
                  : auditIntegrity.data
                    ? `${auditIntegrity.data.broken} elo(s) quebrado(s)`
                    : "sem eventos"
            }
          />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Estado da ativação:{" "}
          {latestActivation
            ? (statusLabels[latestActivation.status] ?? latestActivation.status)
            : "nenhum contrato de ativação solicitado"}
        </p>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display text-lg font-semibold">Operação GRO</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Sinais disponíveis" value={cycleSignals.length} hint="coorte fechada" />
          <Metric
            label="Revisões pendentes"
            value={pendingReviews.length}
            hint="ainda sem aprovação humana"
          />
          <Metric label="Revisões aprovadas" value={approved.length} hint="decisão registrada" />
          <Metric
            label="Ações sem evidência"
            testId="metric-awaiting-evidence"
            stateAttr={evidenceMetric.kind}
            value={evidenceMetric.kind === "ready" ? evidenceMetric.count : "—"}
            hint={
              evidenceMetric.kind === "ready"
                ? "em implementação"
                : evidenceMetric.kind === "loading"
                  ? "verificando…"
                  : evidenceMetric.kind === "restricted"
                    ? "indisponível para este perfil"
                    : "falha ao consultar evidências"
            }
          />
          <Metric
            label="Prazos vencidos"
            value={actionMetric(actionSummary.overdue)}
            hint="implementação ou revisão de eficácia"
          />
          <Metric
            label="Em execução"
            value={actionMetric(actionSummary.execution)}
            hint={`planejadas, em implementação ou bloqueadas (${actionSummary.blocked} bloq.)`}
          />
          <Metric
            label="Aguardando eficácia"
            value={actionMetric(actionSummary.awaitingEffectiveness)}
            hint="implementadas, sem avaliação registrada"
          />
          <Metric
            label="Eficácia avaliada"
            value={actionMetric(actionSummary.effectivenessReviewed)}
            hint="aguardando encerramento ou correção"
          />
          <Metric
            label="Encerradas"
            value={actionMetric(actionSummary.closed)}
            hint="PDCA concluído com resultado eficaz"
          />
          <Metric
            label="Reavaliação periódica"
            value={actionMetric(effectivenessDue.length)}
            hint={`vencida ou nos próximos ${DUE_SOON_DAYS} dias`}
          />
        </div>
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <StatusPanel
          title="Revisões profissionais"
          empty="Nenhuma revisão iniciada."
          items={reviews.data ?? []}
          render={(review) => (
            <div
              key={review.id}
              className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0"
            >
              <span className="text-sm">
                {statusLabels[review.status] ?? review.status}
                <span className="ml-2 text-xs text-muted-foreground">v{review.version}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {review.risk_classification ?? "sem classificação"}
              </span>
            </div>
          )}
        />
        <StatusPanel
          title="Plano de ação e evidência"
          empty="Nenhuma ação criada a partir de uma aprovação humana."
          error={actions.error ? "Não foi possível carregar as ações governadas." : undefined}
          items={actionRows}
          render={(action) => (
            <div
              key={action.id}
              className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0"
            >
              <span className="min-w-0 truncate text-sm">
                {action.title}
                <span className="ml-2 text-xs text-muted-foreground">{action.dimension_label}</span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-primary">
                {actionStatusDisplay(action)}
              </span>
            </div>
          )}
        />
      </section>
      <nav className="mt-8 flex flex-wrap gap-2">
        <Link
          to="/risk"
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Sinais e congelamento
        </Link>
        <Link
          to="/risk-review"
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Revisão contextual
        </Link>
        <Link
          to="/actions"
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Ações e evidência
        </Link>
        <Link
          to="/pilot-activation"
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Preparação do piloto
        </Link>
        <Link
          to="/retention"
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Retenção
        </Link>
        <Link
          to="/audit"
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Auditoria
        </Link>
      </nav>
    </div>
  );
}

function GovernanceStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  testId,
  stateAttr,
}: {
  label: string;
  value: string | number;
  hint: string;
  testId?: string;
  stateAttr?: string;
}) {
  return (
    <div
      className="rounded-2xl border border-border bg-card p-5 shadow-soft"
      data-testid={testId}
      data-state={stateAttr}
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

/**
 * PILOTO READINESS — consome exclusivamente get_pilot_runtime_state.
 * Nunca exibe conteúdo de resposta individual; apenas status, contagens e
 * booleanos derivados. Reutiliza a mesma fonte de verdade que
 * /pilot-activation e /retention (src/lib/pilot-runtime-state.ts).
 */
function PilotReadinessCard({ cycleId }: { cycleId: string | undefined }) {
  const runtime = usePilotRuntimeState(cycleId);
  if (!cycleId) return null;
  if (runtime.isLoading) {
    return (
      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="h-24 animate-pulse rounded-xl bg-secondary/60" />
      </section>
    );
  }
  if (runtime.error || !runtime.data) {
    return (
      <section className="mt-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
        Não foi possível carregar a prontidão do piloto. Nenhum dado foi alterado.
      </section>
    );
  }
  const r = runtime.data;
  const checks = deriveReadinessChecklist(r);
  const readyCount = checks.filter((c) => c.status === "READY").length;
  const collecting = r.runtime_state === "PILOT_ACTIVE";

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Piloto
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold">
            {RUNTIME_STATE_LABEL[r.runtime_state]}
          </h2>
          <p className="text-xs text-muted-foreground">
            Readiness: {readyCount} / {checks.length}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            collecting ? "bg-emerald-100 text-emerald-800" : "bg-secondary text-muted-foreground"
          }`}
        >
          Coleta: {collecting ? "HABILITADA" : "BLOQUEADA"}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {checks.map((c) => (
          <span key={c.key} className="flex items-center gap-1.5 text-xs">
            <span className={c.status === "READY" ? "text-emerald-600" : "text-muted-foreground"}>
              {c.status === "READY" ? "✓" : c.status === "PENDING" ? "!" : "—"}
            </span>
            {c.label}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs">
        <span className="font-semibold text-foreground">Próxima ação: </span>
        <span className="text-muted-foreground">{nextBestAction(r)}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
        <span>Respostas: {r.response_count}</span>
        <span>k≥5: {r.k_threshold_reached ? "atingido" : "aguardando"}</span>
        <span>Risk engine: {r.risk_engine ? "ON" : "OFF"}</span>
        <span>Ciclo: {r.cycle_status}</span>
      </div>
      {r.blocking_reasons.length > 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-border p-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Pendências para habilitar a coleta
          </p>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {r.blocking_reasons.map((reason) => (
              <li key={reason}>• {BLOCKING_REASON_LABEL[reason]}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SignalRow({ signal }: { signal: Signal }) {
  const value =
    signal.signal_kind === "offensive_occurrence"
      ? signal.occurrence_present
        ? "Ocorrência sinalizada"
        : "Sem ocorrência sinalizada"
      : `${Number(signal.mean_score).toFixed(2)} · média da soma fonte`;
  return (
    <article className="rounded-xl border border-border bg-background p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold">{signal.dimension_label}</h3>
        <span className="text-[10px] text-muted-foreground">n={signal.n_responses}</span>
      </div>
      <p className="mt-3 text-sm text-primary">{value}</p>
      <p
        className="mt-2 truncate font-mono text-[9px] text-muted-foreground"
        title={signal.aggregate_hash}
      >
        evidência {signal.aggregate_hash}
      </p>
    </article>
  );
}

function StatusPanel<T>({
  title,
  empty,
  error,
  items,
  render,
}: {
  title: string;
  empty: string;
  /** When set, shown instead of the empty message (a failed read is not "no items"). */
  error?: string;
  items: T[];
  render: (item: T) => React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      ) : items.length ? (
        <div className="mt-3">{items.map(render)}</div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}
