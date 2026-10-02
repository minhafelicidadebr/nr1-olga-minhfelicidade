import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PsychosocialSignal, ReviewStatus } from "@/lib/gro/operational";
import { invalidateGroActionQueries } from "@/lib/gro/actions";

export const Route = createFileRoute("/_authenticated/risk-review")({ component: ReviewPage });

type Review = {
  id: string;
  signal_id: string;
  cycle_id: string;
  version: number;
  status: ReviewStatus;
  activity: string;
  work_context: string;
  exposed_group: string;
  frequency: string;
  duration: string;
  exposure: string;
  organizational_context: string;
  existing_controls: string;
  evidence_references: string[];
  probability: number | null;
  severity: number | null;
  support_metric: number | null;
  risk_classification: string | null;
  reviewer_role: string | null;
  decision: string | null;
  rationale: string;
  approved_at: string | null;
};

const STATUS_LABEL: Record<ReviewStatus, string> = {
  draft: "Rascunho",
  context_required: "Contexto obrigatório",
  technical_review: "Revisão técnica",
  approved: "Aprovado por humano",
  superseded: "Substituído",
};

function ReviewPage() {
  const qc = useQueryClient();
  // Approving/superseding a review changes which reviews can originate actions
  // (actions page form) and the action read model (approved review → action).
  const refreshReviews = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["gro-review-versions"] }),
      qc.invalidateQueries({ queryKey: ["operational-overview-reviews"] }),
      invalidateGroActionQueries(qc),
    ]);
  const signals = useQuery({
    queryKey: ["operational-review-signals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("psychosocial_signals")
        .select("*")
        .order("created_at", { ascending: false })
        .order("dimension_position");
      if (error) throw error;
      // signal_kind is a CHECK-constrained text column; the generator types it as plain string.
      return (data ?? []) as PsychosocialSignal[];
    },
  });
  const reviews = useQuery({
    queryKey: ["gro-review-versions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gro_review_versions")
        .select("*")
        .order("version", { ascending: false });
      if (error) throw error;
      // status is CHECK-constrained and evidence_references is a jsonb array; generator has string/Json.
      return (data ?? []) as Review[];
    },
  });
  const latest = useMemo(() => {
    const map = new Map<string, Review>();
    for (const review of reviews.data ?? [])
      if (!map.has(review.signal_id)) map.set(review.signal_id, review);
    return map;
  }, [reviews.data]);

  const start = useMutation({
    mutationFn: async (signalId: string) => {
      const { error } = await supabase.rpc("start_gro_review", {
        _signal_id: signalId,
        _context: {},
      });
      if (error) throw error;
    },
    onSuccess: () => refreshReviews(),
  });

  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Decisão profissional versionada
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Revisão contextual GRO</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          DRAFT → CONTEXT_REQUIRED → TECHNICAL_REVIEW → APPROVED. Cada transição cria uma nova
          versão, exige versão esperada e entra na trilha de auditoria. O score COPSOQ nunca
          preenche P×S.
        </p>
      </header>
      <section className="mt-8 space-y-4">
        {(signals.data ?? []).map((signal) => {
          const review = latest.get(signal.id);
          return review ? (
            <ReviewCard
              key={signal.id}
              signal={signal}
              review={review}
              onChanged={() => refreshReviews()}
            />
          ) : (
            <article
              key={signal.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-soft"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold">{signal.dimension_label}</h2>
                  <p className="text-xs text-muted-foreground">
                    Sinal congelado · n={signal.n_responses} · sem classificação final
                  </p>
                </div>
                <button
                  onClick={() => start.mutate(signal.id)}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Iniciar rascunho
                </button>
              </div>
            </article>
          );
        })}
        {!signals.isLoading && !signals.data?.length && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Congele primeiro os sinais de um ciclo fechado.
          </p>
        )}
      </section>
      <Link
        to="/actions"
        className="mt-8 inline-flex rounded-full border border-border px-4 py-2 text-sm font-semibold"
      >
        Plano de ação governado →
      </Link>
    </div>
  );
}

function ReviewCard({
  signal,
  review,
  onChanged,
}: {
  signal: PsychosocialSignal;
  review: Review;
  onChanged: () => void;
}) {
  const [form, setForm] = useState({
    activity: review.activity,
    work_context: review.work_context,
    exposed_group: review.exposed_group,
    frequency: review.frequency,
    duration: review.duration,
    exposure: review.exposure,
    organizational_context: review.organizational_context,
    existing_controls: review.existing_controls,
    evidence: review.evidence_references[0] ?? "",
    probability: review.probability?.toString() ?? "",
    severity: review.severity?.toString() ?? "",
    risk_classification: review.risk_classification ?? "",
    reviewer_role: review.reviewer_role ?? "sst",
    decision: review.decision ?? "",
    rationale: review.rationale,
  });
  const set = (key: keyof typeof form, value: string) =>
    setForm((old) => ({ ...old, [key]: value }));
  const next: Partial<Record<ReviewStatus, ReviewStatus>> = {
    draft: "context_required",
    context_required: "technical_review",
    technical_review: "approved",
    approved: "superseded",
  };
  const transition = useMutation({
    mutationFn: async () => {
      const to = next[review.status];
      if (!to) throw new Error("Estado terminal.");
      const context = {
        activity: form.activity,
        work_context: form.work_context,
        exposed_group: form.exposed_group,
        frequency: form.frequency,
        duration: form.duration,
        exposure: form.exposure,
        organizational_context: form.organizational_context,
        existing_controls: form.existing_controls,
        evidence_references: form.evidence ? [form.evidence] : [],
        ...(form.probability ? { probability: Number(form.probability) } : {}),
        ...(form.severity ? { severity: Number(form.severity) } : {}),
        ...(form.risk_classification ? { risk_classification: form.risk_classification } : {}),
      };
      const { error } = await supabase.rpc("transition_gro_review", {
        _review_id: review.id,
        _expected_version: review.version,
        _to_status: to,
        _reviewer_role: form.reviewer_role,
        _decision: form.decision,
        _rationale: form.rationale,
        _context: context,
      });
      if (error) throw error;
    },
    onSuccess: onChanged,
  });
  const locked = review.status === "approved" || review.status === "superseded";
  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold">{signal.dimension_label}</h2>
          <p className="text-xs text-muted-foreground">
            {STATUS_LABEL[review.status]} · versão {review.version} · sinal n={signal.n_responses}
          </p>
        </div>
        {review.support_metric != null && (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            P×S informado: {review.support_metric} · {review.risk_classification}
          </span>
        )}
      </div>
      <fieldset disabled={locked} className="mt-5 grid gap-3 md:grid-cols-2 disabled:opacity-70">
        <Field label="Atividade" value={form.activity} set={(v) => set("activity", v)} />
        <Field
          label="Contexto do trabalho"
          value={form.work_context}
          set={(v) => set("work_context", v)}
        />
        <Field
          label="Grupo exposto"
          value={form.exposed_group}
          set={(v) => set("exposed_group", v)}
        />
        <Field label="Frequência" value={form.frequency} set={(v) => set("frequency", v)} />
        <Field label="Duração" value={form.duration} set={(v) => set("duration", v)} />
        <Field label="Exposição" value={form.exposure} set={(v) => set("exposure", v)} />
        <Field
          label="Contexto organizacional"
          value={form.organizational_context}
          set={(v) => set("organizational_context", v)}
        />
        <Field
          label="Controles existentes"
          value={form.existing_controls}
          set={(v) => set("existing_controls", v)}
        />
        <Field
          label="Referência de evidência"
          value={form.evidence}
          set={(v) => set("evidence", v)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Field
            label="Probabilidade humana (1–5)"
            value={form.probability}
            set={(v) => set("probability", v)}
          />
          <Field
            label="Severidade humana (1–5)"
            value={form.severity}
            set={(v) => set("severity", v)}
          />
        </div>
        <Field
          label="Classificação decidida"
          value={form.risk_classification}
          set={(v) => set("risk_classification", v)}
        />
        <Field
          label="Papel do revisor"
          value={form.reviewer_role}
          set={(v) => set("reviewer_role", v)}
        />
        <Field label="Decisão" value={form.decision} set={(v) => set("decision", v)} />
        <Field label="Justificativa" value={form.rationale} set={(v) => set("rationale", v)} />
      </fieldset>
      {transition.error && (
        <p className="mt-3 text-sm text-destructive">{(transition.error as Error).message}</p>
      )}
      {next[review.status] && (
        <button
          onClick={() => transition.mutate()}
          disabled={transition.isPending}
          className="mt-4 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Avançar para {STATUS_LABEL[next[review.status]!]}
        </button>
      )}
    </article>
  );
}

function Field({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <input
        value={value}
        onChange={(event) => set(event.target.value)}
        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
      />
    </label>
  );
}
