import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardCheck,
  Info,
  Loader2,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { recordAuditEvent } from "@/lib/audit.functions";
import { SectionHeader, EmptyState, LoadingShimmer } from "@/components/ui/state";
import {
  DEFAULT_CRITERIA,
  canApprove,
  canTransition,
  riskLabel,
  riskLevel,
  suggestProbabilityFromSignal,
} from "@/lib/risk/governance";
import { CONTROL_EFFECTIVENESS, type Band, type ControlEffectiveness } from "@/lib/risk/types";

export const Route = createFileRoute("/_authenticated/risk-review")({
  head: () => ({ meta: [{ title: "Revisão contextual de risco · NR-1" }] }),
  component: RiskReviewPage,
});

// ─────────────────────────────────────────────────────────────────────────────
// Types (espelham public.contextual_risk_reviews)
// ─────────────────────────────────────────────────────────────────────────────

type ReviewRow = {
  id: string;
  cycle_id: string | null;
  unit_id: string | null;
  dimension: string;
  signal_score: number | null;
  qualitative: string;
  activity: string;
  hazard_source: string;
  exposed_group: string;
  potential_harm: string;
  existing_controls: string;
  control_effectiveness: ControlEffectiveness;
  proposed_probability: number | null;
  proposed_severity: number | null;
  initial_risk: number | null;
  residual_probability: number | null;
  residual_severity: number | null;
  residual_risk: number | null;
  criteria_version: string;
  status: "draft" | "in_review" | "approved" | "rejected";
  reviewer_name: string | null;
  reviewed_at: string | null;
  decision_notes: string;
  version: number;
  updated_at: string;
};

type Cycle = { id: string; name: string; status: string };
type Unit = { id: string; name: string };
type ScoreRow = { dimension: string; unit_id: string | null; mean_score: number };

const STATUS_META: Record<ReviewRow["status"], { label: string; cls: string; hint: string }> = {
  draft: {
    label: "Rascunho",
    cls: "bg-secondary text-secondary-foreground",
    hint: "Em preenchimento pelo responsável",
  },
  in_review: {
    label: "Em revisão",
    cls: "bg-warning/15 text-warning",
    hint: "Aguardando decisão do revisor",
  },
  approved: {
    label: "Aprovada",
    cls: "bg-success/15 text-success",
    hint: "Risco válido e versionado",
  },
  rejected: {
    label: "Rejeitada",
    cls: "bg-destructive/15 text-destructive",
    hint: "Devolvida — pode ser reaberta",
  },
};

const EFFECTIVENESS_LABEL: Record<ControlEffectiveness, string> = {
  none: "Inexistente",
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

// ─────────────────────────────────────────────────────────────────────────────
// Página
// ─────────────────────────────────────────────────────────────────────────────

function RiskReviewPage() {
  const qc = useQueryClient();
  const [selectedCycle, setSelectedCycle] = useState<string>("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: cycles } = useQuery({
    queryKey: ["cycles", "risk-review"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, name, status")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as Cycle[];
      if (rows.length && !selectedCycle) setSelectedCycle(rows[0].id);
      return rows;
    },
  });

  const { data: units } = useQuery({
    queryKey: ["units", "risk-review"],
    queryFn: async () => {
      const { data, error } = await supabase.from("units").select("id, name").order("name");
      if (error) throw error;
      return (data ?? []) as Unit[];
    },
  });

  const { data: reviews, isLoading } = useQuery({
    queryKey: ["crr", selectedCycle],
    enabled: !!selectedCycle,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("contextual_risk_reviews")
        .select("*")
        .eq("cycle_id", selectedCycle)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ReviewRow[];
    },
  });

  // Sinais do instrumento disponíveis no ciclo — base para criar revisões.
  const { data: signals } = useQuery({
    queryKey: ["risk_scores", "risk-review", selectedCycle],
    enabled: !!selectedCycle,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("risk_scores")
        .select("dimension, unit_id, mean_score")
        .eq("cycle_id", selectedCycle);
      if (error) throw error;
      return (data ?? []) as ScoreRow[];
    },
  });

  const unitName = useMemo(() => {
    const m = new Map<string, string>();
    (units ?? []).forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const counts = useMemo(() => {
    const r = reviews ?? [];
    return {
      total: r.length,
      draft: r.filter((x) => x.status === "draft").length,
      in_review: r.filter((x) => x.status === "in_review").length,
      approved: r.filter((x) => x.status === "approved").length,
      rejected: r.filter((x) => x.status === "rejected").length,
    };
  }, [reviews]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["crr"] });
  };

  return (
    <div className="px-6 py-10 sm:px-10 animate-fade-in">
      <SectionHeader
        eyebrow="Governança de risco · ADR-0003"
        title="Revisão contextual de risco"
        subtitle="O risco psicossocial não é derivado da média do questionário. Ele nasce de uma decisão humana contextual, revisada, aprovada e versionada."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCycle}
              onChange={(e) => setSelectedCycle(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
              aria-label="Selecionar ciclo"
            >
              <option value="">Selecione o ciclo</option>
              {cycles?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.status}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              disabled={!selectedCycle}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {creating ? "Fechar" : "Nova revisão"}
            </button>
          </div>
        }
      />

      {/* Aviso metodológico — barra o "laudo automático" */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Info className="h-4 w-4" />
        </span>
        <div className="text-sm">
          <p className="font-semibold text-foreground">Por que esta etapa existe</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            O score do instrumento é apenas um <strong className="text-foreground">sinal</strong>. A
            probabilidade e a severidade finais precisam considerar atividade, fonte do perigo,
            grupo exposto, agravos possíveis e eficácia dos controles existentes. Sem revisão humana
            aprovada, não existe classificação de risco válida — o banco recusa a aprovação se o
            contexto mínimo ou o revisor estiverem ausentes.
          </p>
        </div>
      </div>

      {/* Contadores de workflow */}
      <section className="mt-6 grid gap-3 sm:grid-cols-4">
        <WorkflowCount label="Rascunho" value={counts.draft} tone="muted" />
        <WorkflowCount label="Em revisão" value={counts.in_review} tone="warning" />
        <WorkflowCount label="Aprovadas" value={counts.approved} tone="success" />
        <WorkflowCount label="Rejeitadas" value={counts.rejected} tone="destructive" />
      </section>

      {creating && selectedCycle && (
        <div className="mt-6">
          <NewReviewPanel
            cycleId={selectedCycle}
            units={units ?? []}
            signals={signals ?? []}
            existing={reviews ?? []}
            onDone={() => {
              setCreating(false);
              invalidate();
            }}
          />
        </div>
      )}

      {/* Lista de revisões */}
      <section className="mt-8">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Revisões do ciclo
          {counts.total > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">({counts.total})</span>
          )}
        </h2>
        {isLoading ? (
          <LoadingShimmer rows={4} className="mt-4" />
        ) : !selectedCycle ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Selecione um ciclo para ver as revisões.
          </p>
        ) : (reviews ?? []).length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={ClipboardCheck}
              title="Nenhuma revisão neste ciclo"
              body="Crie uma revisão para cada dimensão e recorte que precise de classificação de risco. O sinal do instrumento entra como referência, não como veredito."
              cta={{ onClick: () => setCreating(true), label: "Criar primeira revisão" }}
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {(reviews ?? []).map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                unitLabel={r.unit_id ? (unitName.get(r.unit_id) ?? "—") : "Organização (geral)"}
                open={expanded === r.id}
                onToggle={() => setExpanded(expanded === r.id ? null : r.id)}
                onChanged={invalidate}
              />
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          to="/cockpit"
          className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1"
        >
          Cockpit NR-1 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          to="/actions"
          className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1"
        >
          Plano de ação <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Contador de workflow                                                      */
/* -------------------------------------------------------------------------- */

function WorkflowCount({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "muted" | "warning" | "success" | "destructive";
}) {
  const color =
    tone === "success"
      ? "var(--brand-green)"
      : tone === "warning"
        ? "var(--brand-sun)"
        : tone === "destructive"
          ? "var(--destructive)"
          : "var(--muted-foreground)";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 font-display text-2xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Painel de criação                                                         */
/* -------------------------------------------------------------------------- */

function NewReviewPanel({
  cycleId,
  units,
  signals,
  existing,
  onDone,
}: {
  cycleId: string;
  units: Unit[];
  signals: ScoreRow[];
  existing: ReviewRow[];
  onDone: () => void;
}) {
  const audit = useServerFn(recordAuditEvent);
  const [dimension, setDimension] = useState("");
  const [unitId, setUnitId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Dimensões disponíveis a partir dos sinais do ciclo.
  const dimensions = useMemo(() => [...new Set(signals.map((s) => s.dimension))].sort(), [signals]);

  // Sinal correspondente ao par dimensão+unidade escolhido.
  const signal = useMemo(() => {
    if (!dimension) return null;
    const matches = signals.filter(
      (s) => s.dimension === dimension && (unitId ? s.unit_id === unitId : s.unit_id === null),
    );
    if (matches.length === 0) return null;
    return matches.reduce((a, s) => a + Number(s.mean_score), 0) / matches.length;
  }, [signals, dimension, unitId]);

  const suggestion = useMemo(() => suggestProbabilityFromSignal(signal), [signal]);

  const duplicate = useMemo(
    () => existing.some((r) => r.dimension === dimension && (r.unit_id ?? "") === (unitId || "")),
    [existing, dimension, unitId],
  );

  const create = useMutation({
    mutationFn: async () => {
      setError(null);
      if (!dimension) throw new Error("Selecione a dimensão.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user!.id)
        .maybeSingle();
      if (!profile?.organization_id)
        throw new Error("Sua conta não está vinculada a uma organização.");

      const { data: row, error: insErr } = await (supabase as any)
        .from("contextual_risk_reviews")
        .insert({
          organization_id: profile.organization_id,
          cycle_id: cycleId,
          unit_id: unitId || null,
          dimension,
          signal_score: signal,
          criteria_version: DEFAULT_CRITERIA.version,
          created_by: user!.id,
        })
        .select("id")
        .single();
      if (insErr) throw insErr;
      return row;
    },
    onSuccess: async (row) => {
      try {
        await audit({
          data: {
            event_type: "risk_review.created",
            entity: "contextual_risk_reviews",
            entity_id: row?.id ?? null,
            payload: { dimension, unit_id: unitId || null, signal_score: signal },
          },
        });
      } catch {
        /* audit non-fatal */
      }
      toast.success("Revisão criada em rascunho");
      setDimension("");
      setUnitId("");
      onDone();
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <section className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 to-card p-6 shadow-soft animate-fade-in">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">Nova revisão</h2>
          <p className="text-xs text-muted-foreground">
            Escolha o recorte. O contexto e o P×S são preenchidos no passo seguinte.
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {dimensions.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          Este ciclo ainda não tem sinais do instrumento. É possível criar a revisão sem sinal, mas
          o recomendado é coletar respostas primeiro para ter referência psicométrica.
        </p>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Dimensão
          </span>
          <select
            value={dimension}
            onChange={(e) => setDimension(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          >
            <option value="">Selecione…</option>
            {dimensions.map((d) => (
              <option key={d} value={d}>
                {prettyDim(d)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Recorte
          </span>
          <select
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          >
            <option value="">Organização (geral)</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Sinal + sugestão (apoio, não veredito) */}
      {dimension && (
        <div className="mt-4 rounded-xl border border-border bg-background p-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Sinal do instrumento
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-2xl font-semibold text-foreground">
              {signal == null ? "—" : signal.toFixed(1)}
            </span>
            <span className="text-xs text-muted-foreground">
              {signal == null ? "sem sinal para este recorte" : "escala 0–100, maior = melhor"}
            </span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            <strong className="text-foreground">
              Sugestão de probabilidade:{" "}
              {suggestion.suggested == null ? "indisponível" : suggestion.suggested}
            </strong>{" "}
            — {suggestion.rationale}
          </p>
        </div>
      )}

      {duplicate && (
        <p className="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
          Já existe uma revisão para esta dimensão e recorte neste ciclo. Criar outra gera um
          registro paralelo — considere editar a existente.
        </p>
      )}

      {error && (
        <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => create.mutate()}
        disabled={!dimension || create.isPending}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-50"
      >
        {create.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
        Criar rascunho
      </button>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Card de revisão com formulário do workflow                                */
/* -------------------------------------------------------------------------- */

function ReviewCard({
  review,
  unitLabel,
  open,
  onToggle,
  onChanged,
}: {
  review: ReviewRow;
  unitLabel: string;
  open: boolean;
  onToggle: () => void;
  onChanged: () => void;
}) {
  const audit = useServerFn(recordAuditEvent);
  const locked = review.status === "approved";

  const [form, setForm] = useState({
    qualitative: review.qualitative,
    activity: review.activity,
    hazard_source: review.hazard_source,
    exposed_group: review.exposed_group,
    potential_harm: review.potential_harm,
    existing_controls: review.existing_controls,
    control_effectiveness: review.control_effectiveness,
    proposed_probability: review.proposed_probability,
    proposed_severity: review.proposed_severity,
    residual_probability: review.residual_probability,
    residual_severity: review.residual_severity,
    reviewer_name: review.reviewer_name ?? "",
    decision_notes: review.decision_notes,
  });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  // Validação espelhando o guard do banco (canApprove é a fonte compartilhada).
  const approvalCheck = useMemo(
    () =>
      canApprove({
        organizationId: "",
        cycleId: "",
        unitId: review.unit_id,
        dimension: review.dimension,
        signalScore: review.signal_score,
        qualitative: form.qualitative,
        activity: form.activity,
        hazardSource: form.hazard_source,
        exposedGroup: form.exposed_group,
        potentialHarm: form.potential_harm,
        existingControls: form.existing_controls,
        controlEffectiveness: form.control_effectiveness,
        proposedProbability: form.proposed_probability as Band,
        proposedSeverity: form.proposed_severity as Band,
        residualProbability: form.residual_probability as Band,
        residualSeverity: form.residual_severity as Band,
        criteriaVersion: review.criteria_version,
        status: review.status,
        reviewerName: form.reviewer_name,
        decisionNotes: form.decision_notes,
        version: review.version,
      }),
    [form, review],
  );

  const initial =
    form.proposed_probability && form.proposed_severity
      ? riskLevel(form.proposed_probability as Band, form.proposed_severity as Band)
      : null;
  const residual =
    form.residual_probability && form.residual_severity
      ? riskLevel(form.residual_probability as Band, form.residual_severity as Band)
      : null;

  const save = useMutation({
    mutationFn: async (nextStatus?: ReviewRow["status"]) => {
      if (nextStatus && !canTransition(review.status, nextStatus)) {
        throw new Error(
          `Transição inválida: ${review.status} -> ${nextStatus}. Fluxo: rascunho -> em revisão -> aprovada/rejeitada.`,
        );
      }
      const patch = {
        qualitative: form.qualitative,
        activity: form.activity,
        hazard_source: form.hazard_source,
        exposed_group: form.exposed_group,
        potential_harm: form.potential_harm,
        existing_controls: form.existing_controls,
        control_effectiveness: form.control_effectiveness,
        proposed_probability: form.proposed_probability,
        proposed_severity: form.proposed_severity,
        residual_probability: form.residual_probability,
        residual_severity: form.residual_severity,
        reviewer_name: form.reviewer_name || null,
        decision_notes: form.decision_notes,
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(nextStatus === "approved" ? { version: review.version + 1 } : {}),
      };
      const { error } = await (supabase as any)
        .from("contextual_risk_reviews")
        .update(patch)
        .eq("id", review.id);
      if (error) throw error;
      return nextStatus;
    },
    onSuccess: async (nextStatus) => {
      try {
        await audit({
          data: {
            event_type: nextStatus ? `risk_review.${nextStatus}` : "risk_review.updated",
            entity: "contextual_risk_reviews",
            entity_id: review.id,
            payload: {
              dimension: review.dimension,
              initial_risk: initial,
              residual_risk: residual,
              reviewer: form.reviewer_name,
            },
          },
        });
      } catch {
        /* audit non-fatal */
      }
      toast.success(
        nextStatus ? `Revisão ${STATUS_META[nextStatus].label.toLowerCase()}` : "Alterações salvas",
      );
      onChanged();
    },
    onError: (e: Error) => toast.error(e.message ?? "Falha ao salvar"),
  });

  const meta = STATUS_META[review.status];

  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-muted/40"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-foreground">
              {prettyDim(review.dimension)}
            </h3>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
              {meta.label}
            </span>
            <span className="text-[11px] text-muted-foreground">v{review.version}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {unitLabel}
            {review.signal_score != null && ` · sinal ${Number(review.signal_score).toFixed(1)}`}
            {review.initial_risk != null &&
              ` · inicial ${review.initial_risk} (${riskLabel(review.initial_risk)})`}
            {review.residual_risk != null &&
              ` · residual ${review.residual_risk} (${riskLabel(review.residual_risk)})`}
          </p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="border-t border-border">
          {locked && (
            <div className="flex items-start gap-2 border-b border-border bg-success/5 px-5 py-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <p className="text-xs text-muted-foreground">
                Revisão aprovada em{" "}
                {review.reviewed_at ? new Date(review.reviewed_at).toLocaleString("pt-BR") : "—"}{" "}
                por <strong className="text-foreground">{review.reviewer_name ?? "—"}</strong>.
                Campos travados para preservar a trilha. Rejeite e reabra para alterar.
              </p>
            </div>
          )}

          <div className="space-y-5 px-5 py-5">
            {/* Contexto qualitativo */}
            <fieldset disabled={locked} className="space-y-3 disabled:opacity-70">
              <legend className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                Contexto (decisão humana)
              </legend>
              <Field
                label="Dado qualitativo / escuta"
                value={form.qualitative}
                onChange={(v) => set("qualitative", v)}
                placeholder="O que a escuta, CIPA ou canal de denúncia trouxe sobre esta dimensão?"
                textarea
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Atividade de trabalho *"
                  value={form.activity}
                  onChange={(v) => set("activity", v)}
                  placeholder="Ex.: atendimento telefônico em fila contínua"
                />
                <Field
                  label="Fonte / circunstância *"
                  value={form.hazard_source}
                  onChange={(v) => set("hazard_source", v)}
                  placeholder="Ex.: meta por chamada sem pausa prevista"
                />
                <Field
                  label="Grupo exposto *"
                  value={form.exposed_group}
                  onChange={(v) => set("exposed_group", v)}
                  placeholder="Ex.: 18 operadores do turno noturno"
                />
                <Field
                  label="Agravos possíveis *"
                  value={form.potential_harm}
                  onChange={(v) => set("potential_harm", v)}
                  placeholder="Ex.: exaustão emocional, afastamento por transtorno de ansiedade"
                />
              </div>
              <Field
                label="Controles existentes"
                value={form.existing_controls}
                onChange={(v) => set("existing_controls", v)}
                placeholder="O que já está implantado para mitigar esta exposição?"
                textarea
              />
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
                  Eficácia dos controles existentes
                </span>
                <select
                  value={form.control_effectiveness}
                  onChange={(e) =>
                    set("control_effectiveness", e.target.value as ControlEffectiveness)
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 sm:w-64"
                >
                  {CONTROL_EFFECTIVENESS.map((e) => (
                    <option key={e} value={e}>
                      {EFFECTIVENESS_LABEL[e]}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>

            {/* P×S humano */}
            <fieldset disabled={locked} className="space-y-3 disabled:opacity-70">
              <legend className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                Probabilidade × Severidade (valores humanos)
              </legend>
              <p className="text-xs text-muted-foreground">
                Estes valores não são calculados a partir do score. Devem refletir o julgamento do
                responsável sobre o contexto descrito acima.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <BandPair
                  title="Risco inicial (sem novos controles)"
                  probability={form.proposed_probability}
                  severity={form.proposed_severity}
                  onProbability={(v) => set("proposed_probability", v)}
                  onSeverity={(v) => set("proposed_severity", v)}
                  level={initial}
                />
                <BandPair
                  title="Risco residual (após controles propostos)"
                  probability={form.residual_probability}
                  severity={form.residual_severity}
                  onProbability={(v) => set("residual_probability", v)}
                  onSeverity={(v) => set("residual_severity", v)}
                  level={residual}
                />
              </div>
            </fieldset>

            {/* Revisão e decisão */}
            <fieldset disabled={locked} className="space-y-3 disabled:opacity-70">
              <legend className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                Revisão e decisão
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Nome do revisor responsável *"
                  value={form.reviewer_name}
                  onChange={(v) => set("reviewer_name", v)}
                  placeholder="Quem assume a decisão técnica"
                />
                <div className="rounded-xl border border-border bg-surface-1 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Critérios aplicados
                  </p>
                  <p className="mt-1 text-sm text-foreground">v{review.criteria_version}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {DEFAULT_CRITERIA.bands.map((b) => b.label).join(" · ")}
                  </p>
                </div>
              </div>
              <Field
                label="Notas da decisão"
                value={form.decision_notes}
                onChange={(v) => set("decision_notes", v)}
                placeholder="Justificativa do P×S escolhido, divergências e ressalvas"
                textarea
              />
            </fieldset>

            {/* Pendências de aprovação */}
            {!locked && !approvalCheck.ok && (
              <div className="rounded-xl border border-warning/40 bg-warning/5 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-warning">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Falta para aprovar ({approvalCheck.missing.length})
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {approvalCheck.missing.map((m) => (
                    <li
                      key={m}
                      className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning"
                    >
                      {MISSING_LABEL[m] ?? m}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Ações do workflow */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-1 px-5 py-3">
            <p className="text-xs text-muted-foreground">{meta.hint}</p>
            <div className="flex flex-wrap items-center gap-2">
              {!locked && (
                <button
                  onClick={() => save.mutate(undefined)}
                  disabled={save.isPending}
                  className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary disabled:opacity-40"
                >
                  {save.isPending ? "Salvando…" : "Salvar rascunho"}
                </button>
              )}
              {canTransition(review.status, "in_review") && (
                <button
                  onClick={() => save.mutate("in_review")}
                  disabled={save.isPending}
                  className="rounded-full border border-warning/40 bg-warning/10 px-4 py-1.5 text-xs font-semibold text-warning transition hover:bg-warning/20 disabled:opacity-40"
                >
                  Enviar para revisão
                </button>
              )}
              {canTransition(review.status, "rejected") && (
                <button
                  onClick={() => save.mutate("rejected")}
                  disabled={save.isPending}
                  className="rounded-full border border-destructive/40 bg-destructive/10 px-4 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:opacity-40"
                >
                  Rejeitar
                </button>
              )}
              {canTransition(review.status, "approved") && (
                <button
                  onClick={() => save.mutate("approved")}
                  disabled={save.isPending || !approvalCheck.ok}
                  title={
                    approvalCheck.ok
                      ? "Aprovar e versionar"
                      : "Complete o contexto obrigatório e o P×S antes de aprovar"
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-50"
                >
                  {save.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Aprovar
                </button>
              )}
              {canTransition(review.status, "draft") && (
                <button
                  onClick={() => save.mutate("draft")}
                  disabled={save.isPending}
                  className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary disabled:opacity-40"
                >
                  Reabrir como rascunho
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Primitivos de formulário                                                  */
/* -------------------------------------------------------------------------- */

const MISSING_LABEL: Record<string, string> = {
  reviewerName: "Revisor",
  activity: "Atividade",
  hazardSource: "Fonte do perigo",
  exposedGroup: "Grupo exposto",
  potentialHarm: "Agravos possíveis",
  proposedProbability: "Probabilidade inicial",
  proposedSeverity: "Severidade inicial",
  residualProbability: "Probabilidade residual",
  residualSeverity: "Severidade residual",
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  textarea,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  textarea?: boolean;
}) {
  const cls =
    "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30";
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={2}
          className={cls}
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cls}
        />
      )}
    </label>
  );
}

function BandPair({
  title,
  probability,
  severity,
  onProbability,
  onSeverity,
  level,
}: {
  title: string;
  probability: number | null;
  severity: number | null;
  onProbability: (v: number | null) => void;
  onSeverity: (v: number | null) => void;
  level: number | null;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-4">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <div className="mt-3 space-y-3">
        <BandPicker label="Probabilidade" value={probability} onChange={onProbability} />
        <BandPicker label="Severidade" value={severity} onChange={onSeverity} />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
        <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
          Nível (P×S)
        </span>
        {level == null ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
            style={{ background: bandColor(level) }}
          >
            {level} · {riskLabel(level)}
          </span>
        )}
      </div>
    </div>
  );
}

function BandPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div>
      <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</span>
      <div className="mt-1 flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active ? null : n)}
              aria-pressed={active}
              className={`h-8 flex-1 rounded-lg border text-xs font-semibold transition ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/40"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function bandColor(level: number) {
  if (level <= 4) return "color-mix(in oklab, var(--brand-green) 70%, black)";
  if (level <= 8) return "color-mix(in oklab, var(--brand-sun) 70%, black)";
  if (level <= 12) return "color-mix(in oklab, var(--brand-orange) 75%, black)";
  if (level <= 16) return "color-mix(in oklab, var(--brand-pink) 80%, black)";
  return "var(--destructive)";
}

function prettyDim(k: string) {
  return k.replace(/_/g, " ").replace(/\b\w/g, (s) => s.toUpperCase());
}
