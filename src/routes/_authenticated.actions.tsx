import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CONTROL_HIERARCHY, type ActionStatus } from "@/lib/gro/operational";
import {
  ACTION_DEADLINE_LABEL,
  CONTROL_HIERARCHY_LABEL,
  EFFECTIVENESS_RESULTS,
  EFFECTIVENESS_RESULT_LABEL,
  actionDeadline,
  actionStatusDisplay,
  actionTransitionLabel,
  availableActionTransitions,
  createCapabilityState,
  fetchActionWriteCapability,
  fetchGroActions,
  formatIsoDate,
  groActionQueryKeys,
  invalidateGroActionQueries,
  operationalToday,
  summarizeGroActions,
  type CreateCapability,
  type EffectivenessResult,
  type GroActionRow,
} from "@/lib/gro/actions";
import { rpcArgsWithNulls } from "@/lib/supabase-rpc-args";

export const Route = createFileRoute("/_authenticated/actions")({ component: ActionsPage });

type ApprovedReviewOption = {
  id: string;
  cycle_id: string;
  risk_classification: string | null;
  dimension_label: string | null;
};

function ActionsPage() {
  const qc = useQueryClient();
  const refresh = () => invalidateGroActionQueries(qc);
  const [cycleFilter, setCycleFilter] = useState<string>("");
  const [form, setForm] = useState({
    review: "",
    title: "",
    description: "",
    hierarchy: "engineering_organizational",
    owner: "",
    due: "",
    resources: "",
    criterion: "",
    reviewDate: "",
  });

  const cycles = useQuery({
    queryKey: ["cycles", "actions-page"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const cycleName = useMemo(
    () => new Map((cycles.data ?? []).map((c) => [c.id, c.name])),
    [cycles.data],
  );

  // Head approved reviews only: an approved version that was later superseded
  // can no longer originate an action (create_gro_action rejects it).
  const reviews = useQuery({
    queryKey: groActionQueryKeys.approvedReviews(),
    queryFn: async (): Promise<ApprovedReviewOption[]> => {
      const { data, error } = await supabase
        .from("gro_review_versions")
        .select(
          "id,status,supersedes_id,cycle_id,risk_classification,psychosocial_signals(dimension_label)",
        )
        .in("status", ["approved", "superseded"]);
      if (error) throw error;
      const rows = data ?? [];
      const superseded = new Set(rows.map((r) => r.supersedes_id).filter(Boolean));
      return rows
        .filter((r) => r.status === "approved" && !superseded.has(r.id))
        .map((r) => ({
          id: r.id,
          cycle_id: r.cycle_id,
          risk_classification: r.risk_classification,
          dimension_label: r.psychosocial_signals?.dimension_label ?? null,
        }));
    },
  });

  const actions = useQuery({
    queryKey: [...groActionQueryKeys.list(), cycleFilter || "all"],
    queryFn: () => fetchGroActions(supabase, { cycleId: cycleFilter || null }),
  });
  // Role capability: decides whether evidence/effectiveness UI is shown at all.
  // Undefined while loading → treat as not-yet-known, never as "no evidence".
  const canWrite = useQuery({
    queryKey: groActionQueryKeys.actionWrite(),
    queryFn: () => fetchActionWriteCapability(supabase),
  });
  const today = operationalToday();
  const summary = useMemo(
    () => (actions.data ? summarizeGroActions(actions.data, today) : null),
    [actions.data, today],
  );

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("create_gro_action", {
        _approved_review_id: form.review,
        _title: form.title,
        _description: form.description,
        _control_hierarchy: form.hierarchy,
        _owner_name: form.owner,
        _due_date: form.due,
        _resources: form.resources,
        _effectiveness_criterion: form.criterion,
        _review_date: form.reviewDate,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const formComplete =
    !!form.review &&
    !!form.title.trim() &&
    !!form.owner.trim() &&
    !!form.due &&
    !!form.resources.trim() &&
    !!form.criterion.trim() &&
    !!form.reviewDate;

  // Creation requires action_write. "não verificada" (probe loading/error) is
  // kept distinct from a confirmed denial (viewer). Shared, testable rule.
  const createCapability = createCapabilityState({
    status: canWrite.isError ? "error" : canWrite.isSuccess ? "success" : "loading",
    canWrite: canWrite.data,
  });
  const canCreate = createCapability === "writer";

  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          PDCA · hierarquia de controles
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Plano de ação governado</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Somente riscos aprovados por revisão humana originam ações. Implementação exige evidência;
          encerramento exige eficácia verificada.
        </p>
      </header>
      <section
        className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft"
        data-testid="new-action-section"
        data-create-capability={createCapability}
      >
        <h2 className="font-display font-semibold">Nova ação</h2>
        {createCapability === "viewer" && (
          <p className="mt-3 text-sm text-muted-foreground" data-testid="create-readonly">
            Modo somente leitura: seu perfil não pode criar ou alterar ações governadas.
          </p>
        )}
        {createCapability === "loading" && (
          <p
            className="mt-3 text-sm text-muted-foreground"
            role="status"
            data-testid="create-unverified"
          >
            Verificando permissão… As ações de edição ficam indisponíveis até a confirmação.
          </p>
        )}
        {createCapability === "error" && (
          <p className="mt-3 text-sm text-destructive" role="alert" data-testid="create-unverified">
            Não foi possível verificar sua permissão. A criação fica indisponível até nova
            verificação — isto não é uma negativa de acesso.
          </p>
        )}
        {canCreate && reviews.error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Não foi possível carregar as revisões aprovadas: {(reviews.error as Error).message}
          </p>
        )}
        {canCreate && (
          <>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="text-xs">
                Risco aprovado
                <select
                  value={form.review}
                  onChange={(e) => setForm({ ...form, review: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="">Selecione</option>
                  {reviews.data?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.dimension_label ?? "Dimensão"} · {cycleName.get(r.cycle_id) ?? "ciclo"} ·{" "}
                      {r.risk_classification ?? "classificação humana"}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Título"
                value={form.title}
                set={(title) => setForm({ ...form, title })}
              />
              <Input
                label="Descrição"
                value={form.description}
                set={(description) => setForm({ ...form, description })}
              />
              <label className="text-xs">
                Hierarquia de controle
                <select
                  value={form.hierarchy}
                  onChange={(e) => setForm({ ...form, hierarchy: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  {CONTROL_HIERARCHY.map((h) => (
                    <option key={h} value={h}>
                      {CONTROL_HIERARCHY_LABEL[h]}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Responsável"
                value={form.owner}
                set={(owner) => setForm({ ...form, owner })}
              />
              <Input
                label="Prazo de implementação"
                type="date"
                value={form.due}
                set={(due) => setForm({ ...form, due })}
              />
              <Input
                label="Recursos"
                value={form.resources}
                set={(resources) => setForm({ ...form, resources })}
              />
              <Input
                label="Critério de eficácia"
                value={form.criterion}
                set={(criterion) => setForm({ ...form, criterion })}
              />
              <Input
                label="Data da revisão de eficácia"
                type="date"
                value={form.reviewDate}
                set={(reviewDate) => setForm({ ...form, reviewDate })}
              />
            </div>
            {create.error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {(create.error as Error).message}
              </p>
            )}
            <button
              onClick={() => create.mutate()}
              disabled={!canCreate || !formComplete || create.isPending}
              data-testid="create-action-submit"
              className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {create.isPending ? "Criando…" : "Criar ação planejada"}
            </button>
          </>
        )}
      </section>

      <section className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <label className="text-xs">
          Ciclo
          <select
            value={cycleFilter}
            onChange={(e) => setCycleFilter(e.target.value)}
            className="mt-1 block rounded-xl border border-border bg-background px-3 py-2"
          >
            <option value="">Todos os ciclos</option>
            {cycles.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {summary && (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {summary.total} ação(ões) · {summary.execution} em execução ·{" "}
            {summary.awaitingEffectiveness} aguardando eficácia · {summary.effectivenessReviewed}{" "}
            com eficácia avaliada · {summary.closed} encerrada(s) ·{" "}
            <span className={summary.overdue > 0 ? "font-semibold text-destructive" : ""}>
              {summary.overdue} com prazo vencido
            </span>
          </p>
        )}
      </section>

      {actions.isLoading ? (
        <p className="mt-6 text-sm text-muted-foreground">Carregando ações…</p>
      ) : actions.error ? (
        <p
          role="alert"
          className="mt-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
        >
          Não foi possível carregar as ações: {(actions.error as Error).message}
        </p>
      ) : actions.data && actions.data.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {cycleFilter
            ? "Nenhuma ação governada neste ciclo."
            : "Nenhuma ação governada ainda. Crie a primeira a partir de um risco aprovado."}
        </p>
      ) : (
        <section className="mt-6 grid gap-4 lg:grid-cols-2">
          {actions.data?.map((action) => (
            <ActionCard
              key={action.id}
              action={action}
              cycleName={cycleName.get(action.cycle_id)}
              today={today}
              capability={createCapability}
              refresh={refresh}
            />
          ))}
        </section>
      )}
    </div>
  );
}

function ActionCard({
  action,
  cycleName,
  today,
  capability,
  refresh,
}: {
  action: GroActionRow;
  cycleName: string | undefined;
  today: string;
  /** Confirmed capability state; only the writer state enables mutations. */
  capability: CreateCapability;
  refresh: () => Promise<void>;
}) {
  const canWrite = capability === "writer";
  const [evidenceForm, setEvidenceForm] = useState({
    artifactKind: "record",
    reference: "",
    description: "Evidência de implementação",
    hash: "",
  });
  const [effectivenessForm, setEffectivenessForm] = useState<{
    evidenceId: string;
    result: EffectivenessResult;
    criterion: string;
    nextReviewDate: string;
  }>({
    evidenceId: "",
    result: "effective",
    criterion: "",
    nextReviewDate: "",
  });
  // Evidence is only readable with action_write (RLS). Querying it as a viewer
  // returns an RLS-filtered empty list, which must NOT be shown as "no
  // evidence". So we only issue the query for writers; viewers see "—".
  const evidenceRows = useQuery({
    queryKey: groActionQueryKeys.evidence(action.id),
    enabled: canWrite,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gro_action_evidence")
        .select("id,artifact_kind,reference,description,content_hash,captured_at")
        .eq("action_id", action.id)
        .order("captured_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const transition = useMutation({
    mutationFn: async (to: ActionStatus) => {
      const { error } = await supabase.rpc("transition_gro_action", {
        _action_id: action.id,
        _expected_version: action.version,
        _to_status: to,
        _notes: "UI operational transition",
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const evidence = useMutation({
    mutationFn: async () => {
      if (!evidenceForm.reference.trim() || !evidenceForm.hash.trim()) {
        throw new Error("Referência e hash são obrigatórios.");
      }
      const { error } = await supabase.rpc("add_gro_action_evidence", {
        _action_id: action.id,
        _artifact_kind: evidenceForm.artifactKind,
        _reference: evidenceForm.reference.trim(),
        _description: evidenceForm.description.trim(),
        _content_hash: evidenceForm.hash.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setEvidenceForm((old) => ({ ...old, reference: "", hash: "" }));
      await refresh();
    },
  });
  const effectiveness = useMutation({
    mutationFn: async () => {
      if (!effectivenessForm.evidenceId || !effectivenessForm.criterion.trim()) {
        throw new Error("Selecione a evidência e informe o resultado observado.");
      }
      const { error } = await supabase.rpc(
        "review_gro_action_effectiveness",
        rpcArgsWithNulls("review_gro_action_effectiveness", ["_next_review_date"], {
          _action_id: action.id,
          _evidence_id: effectivenessForm.evidenceId,
          _result: effectivenessForm.result,
          _criterion_result: effectivenessForm.criterion.trim(),
          _reviewer_role: "sst",
          _next_review_date: effectivenessForm.nextReviewDate || null,
        }),
      );
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const transitions = availableActionTransitions(action);
  const deadline = actionDeadline(action, today);
  const error = transition.error ?? evidence.error ?? effectiveness.error;
  return (
    <article
      className="rounded-2xl border border-border bg-card p-5 shadow-soft"
      data-testid="action-card"
      data-action-status={action.status}
      data-action-title={action.title}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display font-semibold">{action.title}</h2>
          <p className="text-xs text-muted-foreground">
            {action.dimension_label} · {cycleName ?? "ciclo"} ·{" "}
            {CONTROL_HIERARCHY_LABEL[action.control_hierarchy]} · v{action.version}
          </p>
        </div>
        <span
          className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
          data-testid="action-status"
        >
          {actionStatusDisplay(action)}
        </span>
      </div>
      {deadline && (deadline.overdue || deadline.dueSoon) && (
        <p
          className={`mt-3 rounded-lg px-3 py-1.5 text-xs font-semibold ${deadline.overdue ? "bg-destructive/10 text-destructive" : "bg-amber-50 text-amber-800"}`}
        >
          {ACTION_DEADLINE_LABEL[deadline.kind]}{" "}
          {deadline.overdue
            ? `vencido há ${Math.abs(deadline.daysLeft)}d`
            : deadline.daysLeft === 0
              ? "vence hoje"
              : `vence em ${deadline.daysLeft}d`}
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Responsável</dt>
          <dd>{action.owner_name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Prazo de implementação</dt>
          <dd>{formatIsoDate(action.due_date)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Revisão de eficácia</dt>
          <dd>{formatIsoDate(action.review_date)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Último resultado de eficácia</dt>
          <dd>
            {action.latest_effectiveness_result
              ? EFFECTIVENESS_RESULT_LABEL[action.latest_effectiveness_result]
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Recursos</dt>
          <dd>{action.resources}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Critério</dt>
          <dd>{action.effectiveness_criterion}</dd>
        </div>
      </dl>
      {canWrite && action.status !== "closed" && (
        <div
          className="mt-5 rounded-xl border border-border bg-background p-3"
          data-testid="evidence-form"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Evidência de implementação
          </h3>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <Input
              label="Tipo de artefato"
              value={evidenceForm.artifactKind}
              set={(artifactKind) => setEvidenceForm({ ...evidenceForm, artifactKind })}
            />
            <Input
              label="Referência (URL ou código interno)"
              value={evidenceForm.reference}
              set={(reference) => setEvidenceForm({ ...evidenceForm, reference })}
            />
            <Input
              label="Descrição"
              value={evidenceForm.description}
              set={(description) => setEvidenceForm({ ...evidenceForm, description })}
            />
            <Input
              label="Hash SHA-256 do artefato"
              value={evidenceForm.hash}
              set={(hash) => setEvidenceForm({ ...evidenceForm, hash })}
            />
          </div>
          <button
            onClick={() => evidence.mutate()}
            disabled={
              evidence.isPending || !evidenceForm.reference.trim() || !evidenceForm.hash.trim()
            }
            data-testid="evidence-submit"
            className="mt-3 rounded-full border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            {evidence.isPending ? "Registrando…" : "Registrar evidência"}
          </button>
        </div>
      )}
      <div className="mt-3" data-testid="evidence-list">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Evidências
        </p>
        {!canWrite ? (
          capability === "viewer" ? (
            // Viewer: evidence is RLS-restricted. Show the restriction explicitly;
            // never present it as "no evidence".
            <p className="mt-1 text-[11px] text-muted-foreground" data-testid="evidence-restricted">
              Indisponível para este perfil
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-muted-foreground" data-testid="evidence-unverified">
              Evidência indisponível até a permissão ser verificada.
            </p>
          )
        ) : evidenceRows.error ? (
          <p className="mt-1 text-[11px] text-destructive">
            Não foi possível carregar as evidências: {(evidenceRows.error as Error).message}
          </p>
        ) : evidenceRows.isLoading ? (
          <p className="mt-1 text-[11px] text-muted-foreground">Carregando…</p>
        ) : evidenceRows.data?.length ? (
          <ul className="mt-1 space-y-1 text-[11px] text-muted-foreground">
            {evidenceRows.data.map((row) => (
              <li key={row.id} className="truncate">
                {row.id} · {row.reference} · {row.content_hash}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Nenhuma evidência registrada ainda.
          </p>
        )}
      </div>
      {canWrite && action.status === "implemented" && (
        <div className="mt-3 rounded-xl border border-border bg-background p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Verificação de eficácia
          </h3>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <label className="text-xs">
              Evidência usada
              <select
                value={effectivenessForm.evidenceId}
                onChange={(e) =>
                  setEffectivenessForm({ ...effectivenessForm, evidenceId: e.target.value })
                }
                data-testid="effectiveness-evidence"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Selecione</option>
                {evidenceRows.data?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.reference} · {row.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Resultado
              <select
                value={effectivenessForm.result}
                onChange={(e) =>
                  setEffectivenessForm({
                    ...effectivenessForm,
                    result: e.target.value as EffectivenessResult,
                  })
                }
                data-testid="effectiveness-result"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                {EFFECTIVENESS_RESULTS.map((r) => (
                  <option key={r} value={r}>
                    {EFFECTIVENESS_RESULT_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Resultado observado"
              value={effectivenessForm.criterion}
              set={(criterion) => setEffectivenessForm({ ...effectivenessForm, criterion })}
            />
            <Input
              label="Próxima revisão (opcional)"
              type="date"
              value={effectivenessForm.nextReviewDate}
              set={(nextReviewDate) =>
                setEffectivenessForm({ ...effectivenessForm, nextReviewDate })
              }
            />
          </div>
          <button
            onClick={() => effectiveness.mutate()}
            disabled={
              effectiveness.isPending ||
              !effectivenessForm.evidenceId ||
              !effectivenessForm.criterion.trim()
            }
            data-testid="effectiveness-submit"
            className="mt-3 rounded-full border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            {effectiveness.isPending ? "Registrando…" : "Registrar eficácia"}
          </button>
        </div>
      )}
      {canWrite && transitions.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" data-testid="action-transitions">
          {transitions.map((to) => (
            <button
              key={to}
              onClick={() => transition.mutate(to)}
              disabled={transition.isPending}
              data-testid={`transition-${to}`}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${to === "blocked" ? "border border-border" : "bg-primary text-primary-foreground"}`}
            >
              {transition.isPending ? "Atualizando…" : actionTransitionLabel(action.status, to)}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {(error as Error).message}
        </p>
      )}
    </article>
  );
}

function Input({
  label,
  value,
  set,
  type = "text",
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="text-xs">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
      />
    </label>
  );
}
