import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CONTROL_HIERARCHY, type ActionStatus } from "@/lib/gro/operational";
import { rpcArgsWithNulls } from "@/lib/supabase-rpc-args";

export const Route = createFileRoute("/_authenticated/actions")({ component: ActionsPage });

type ApprovedReview = { id: string; risk_classification: string | null; signal_id: string };
type Action = {
  id: string;
  approved_review_id: string;
  title: string;
  description: string;
  control_hierarchy: string;
  owner_name: string;
  due_date: string;
  resources: string;
  effectiveness_criterion: string;
  review_date: string;
  status: ActionStatus;
  version: number;
};

const NEXT: Partial<Record<ActionStatus, ActionStatus>> = {
  planned: "in_progress",
  blocked: "in_progress",
  in_progress: "implemented",
  implemented: "effectiveness_reviewed",
  effectiveness_reviewed: "closed",
};

function ActionsPage() {
  const qc = useQueryClient();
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
  const reviews = useQuery({
    queryKey: ["approved-gro-reviews"],
    queryFn: async (): Promise<ApprovedReview[]> => {
      const { data, error } = await supabase
        .from("gro_review_versions")
        .select("id,risk_classification,signal_id")
        .eq("status", "approved");
      if (error) throw error;
      return data ?? [];
    },
  });
  const actions = useQuery({
    queryKey: ["gro-actions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gro_actions")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      // status is a CHECK-constrained text column; the generator types it as plain string.
      return (data ?? []) as Action[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["gro-actions"] });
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
      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">Nova ação</h2>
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
                  {r.risk_classification ?? "Classificação humana"} · {r.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <Input label="Título" value={form.title} set={(title) => setForm({ ...form, title })} />
          <Input
            label="Descrição"
            value={form.description}
            set={(description) => setForm({ ...form, description })}
          />
          <label className="text-xs">
            Hierarquia
            <select
              value={form.hierarchy}
              onChange={(e) => setForm({ ...form, hierarchy: e.target.value })}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              {CONTROL_HIERARCHY.map((h) => (
                <option key={h} value={h}>
                  {h.replaceAll("_", " ")}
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
            label="Prazo"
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
            label="Data de revisão"
            type="date"
            value={form.reviewDate}
            set={(reviewDate) => setForm({ ...form, reviewDate })}
          />
        </div>
        {create.error && (
          <p className="mt-3 text-sm text-destructive">{(create.error as Error).message}</p>
        )}
        <button
          onClick={() => create.mutate()}
          disabled={!form.review || !form.title || create.isPending}
          className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Criar ação planejada
        </button>
      </section>
      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        {actions.data?.map((action) => (
          <ActionCard key={action.id} action={action} refresh={refresh} />
        ))}
      </section>
    </div>
  );
}

function ActionCard({ action, refresh }: { action: Action; refresh: () => void }) {
  const [evidenceForm, setEvidenceForm] = useState({
    artifactKind: "record",
    reference: "",
    description: "Evidência de implementação",
    hash: "",
  });
  const [effectivenessForm, setEffectivenessForm] = useState({
    evidenceId: "",
    result: "effective",
    criterion: "",
    nextReviewDate: "",
  });
  const evidenceRows = useQuery({
    queryKey: ["gro-action-evidence", action.id],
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
    onSuccess: () => {
      refresh();
      void evidenceRows.refetch();
      setEvidenceForm((old) => ({ ...old, reference: "", hash: "" }));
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
  const next = NEXT[action.status];
  const error = transition.error ?? evidence.error ?? effectiveness.error;
  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold">{action.title}</h2>
          <p className="text-xs text-muted-foreground">
            {action.control_hierarchy.replaceAll("_", " ")} · v{action.version}
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          {action.status}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Responsável</dt>
          <dd>{action.owner_name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Prazo</dt>
          <dd>{action.due_date}</dd>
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
      <div className="mt-5 rounded-xl border border-border bg-background p-3">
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
          className="mt-3 rounded-full border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
        >
          {evidence.isPending ? "Registrando…" : "Registrar evidência"}
        </button>
        {evidenceRows.data?.length ? (
          <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
            {evidenceRows.data.map((row) => (
              <li key={row.id} className="truncate">
                {row.id} · {row.reference} · {row.content_hash}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {action.status === "implemented" && (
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
                  setEffectivenessForm({ ...effectivenessForm, result: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="effective">Effective</option>
                <option value="partial">Partial</option>
                <option value="ineffective">Ineffective</option>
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
            className="mt-3 rounded-full border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            {effectiveness.isPending ? "Registrando…" : "Registrar eficácia"}
          </button>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {next && (
          <button
            onClick={() => transition.mutate(next)}
            disabled={transition.isPending}
            className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {transition.isPending ? "Atualizando…" : `Avançar para ${next}`}
          </button>
        )}
      </div>
      {error && <p className="mt-3 text-xs text-destructive">{(error as Error).message}</p>}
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
