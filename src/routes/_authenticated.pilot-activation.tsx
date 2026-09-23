import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PilotStateBanner } from "@/components/PilotStateBanner";
import {
  usePilotRuntimeState,
  RUNTIME_STATE_LABEL,
  BLOCKING_REASON_LABEL,
  deriveReadinessChecklist,
  nextBestAction,
  type ReadinessItemStatus,
} from "@/lib/pilot-runtime-state";

export const Route = createFileRoute("/_authenticated/pilot-activation")({
  component: PilotActivationPage,
});

type ActivationStatus = "requested" | "approved" | "activated" | "revoked";

type GovernanceDocument = {
  id: string;
  document_type: "consent" | "privacy_notice";
  version: string;
  status: "draft" | "published" | "retired";
};

const READINESS_ICON: Record<ReadinessItemStatus, string> = {
  READY: "✓",
  PENDING: "!",
  BLOCKED: "✕",
  NOT_CONFIGURED: "—",
};
const READINESS_COLOR: Record<ReadinessItemStatus, string> = {
  READY: "text-emerald-600",
  PENDING: "text-amber-600",
  BLOCKED: "text-destructive",
  NOT_CONFIGURED: "text-muted-foreground",
};

type Activation = {
  id: string;
  cycle_id: string;
  instrument_version_id: string;
  consent_version: string;
  privacy_notice_version: string;
  retention_policy_id: string | null;
  status: ActivationStatus;
  requested_by: string;
  requested_at: string;
  approved_by: string | null;
  approver_role: string | null;
  approved_at: string | null;
  activated_at: string | null;
  revoked_reason: string | null;
  revoked_at: string | null;
};

type Cycle = { id: string; name: string; status: string; instrument_version_id: string | null };
type RetentionPolicy = { id: string; policy_version: string };

const STATUS_LABEL: Record<ActivationStatus, string> = {
  requested: "Solicitado — aguardando aprovação DPO",
  approved: "Aprovado pelo DPO — pronto para ativar",
  activated: "Ativado — coleta real-worker habilitada",
  revoked: "Revogado",
};

function PilotActivationPage() {
  const qc = useQueryClient();
  const [orgId, setOrgId] = useState("");
  const [cycleId, setCycleId] = useState("");
  const [consentDocId, setConsentDocId] = useState("");
  const [privacyDocId, setPrivacyDocId] = useState("");
  const [evidence, setEvidence] = useState("");
  const [revokeReason, setRevokeReason] = useState<Record<string, string>>({});
  const [newDocType, setNewDocType] = useState<"consent" | "privacy_notice">("consent");
  const [newDocVersion, setNewDocVersion] = useState("");
  const [newDocReference, setNewDocReference] = useState("");
  const [promoteConfirm, setPromoteConfirm] = useState(false);

  const org = useQuery({
    queryKey: ["my-organization-for-pilot-prep"],
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      const uid = session.session?.user.id;
      if (!uid) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", uid)
        .maybeSingle();
      if (error) throw error;
      if (data?.organization_id && !orgId) setOrgId(data.organization_id);
      return data;
    },
  });

  const cycles = useQuery({
    queryKey: ["pilot-eligible-cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name,status,instrument_version_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Cycle[];
    },
  });
  const activations = useQuery({
    queryKey: ["pilot-activations"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("pilot_activations")
        .select("*")
        .order("requested_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Activation[];
    },
  });
  const policies = useQuery({
    queryKey: ["retention-policies-for-pilot"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("retention_policies")
        .select("id,policy_version");
      if (error) throw error;
      return (data ?? []) as RetentionPolicy[];
    },
  });
  const documents = useQuery({
    queryKey: ["governance-documents"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("governance_documents")
        .select("id,document_type,version,status")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as GovernanceDocument[];
    },
  });
  // Only PUBLISHED versions may be selected for a real activation request —
  // a draft reference is not yet legally usable.
  const consentDocs = (documents.data ?? []).filter(
    (d) => d.document_type === "consent" && d.status === "published",
  );
  const privacyDocs = (documents.data ?? []).filter(
    (d) => d.document_type === "privacy_notice" && d.status === "published",
  );

  const selectedCycle = cycles.data?.find((c) => c.id === cycleId);
  const runtime = usePilotRuntimeState(cycleId || undefined);
  const readiness = runtime.data ? deriveReadinessChecklist(runtime.data) : [];
  const action = runtime.data ? nextBestAction(runtime.data) : "Selecione um ciclo para começar.";

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["pilot-activations"] });
    qc.invalidateQueries({ queryKey: ["governance-documents"] });
    qc.invalidateQueries({ queryKey: ["pilot-runtime-state"] });
  };

  const createDoc = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase.rpc as any)("create_governance_document", {
        _organization_id: orgId,
        _document_type: newDocType,
        _version: newDocVersion,
        _reference: newDocReference,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNewDocVersion("");
      setNewDocReference("");
      refresh();
    },
  });
  const publishDoc = useMutation({
    mutationFn: async (documentId: string) => {
      const { error } = await (supabase.rpc as any)("publish_governance_document", {
        _document_id: documentId,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const promoteInstrument = useMutation({
    mutationFn: async () => {
      if (!selectedCycle?.instrument_version_id) throw new Error("Nenhum instrumento vinculado.");
      const { error } = await (supabase.rpc as any)("promote_instrument_governance", {
        _instrument_version_id: selectedCycle.instrument_version_id,
        _target_status: "production_approved",
        _target_usage_scope: "real_worker_approved",
        _confirm: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setPromoteConfirm(false);
      refresh();
    },
  });

  const request = useMutation({
    mutationFn: async () => {
      const consent = consentDocs.find((d) => d.id === consentDocId);
      const privacy = privacyDocs.find((d) => d.id === privacyDocId);
      if (!consent || !privacy)
        throw new Error("Selecione versões de consentimento e privacidade publicadas.");
      const { error } = await (supabase.rpc as any)("request_pilot_activation", {
        _cycle_id: cycleId,
        _consent_version: consent.version,
        _privacy_notice_version: privacy.version,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const approve = useMutation({
    mutationFn: async (activationId: string) => {
      const { error } = await (supabase.rpc as any)("approve_pilot_activation", {
        _activation_id: activationId,
        _evidence: evidence ? { note: evidence } : { note: "revisão de privacidade concluída" },
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const attachPolicy = useMutation({
    mutationFn: async ({ activationId, policyId }: { activationId: string; policyId: string }) => {
      const { error } = await (supabase as any)
        .from("pilot_activations")
        .update({ retention_policy_id: policyId })
        .eq("id", activationId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: async (activationId: string) => {
      const { error } = await (supabase.rpc as any)("revoke_pilot_activation", {
        _activation_id: activationId,
        _reason: revokeReason[activationId] ?? "",
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const requestDisabled =
    !cycleId ||
    !consentDocId ||
    !privacyDocId ||
    request.isPending ||
    !!activations.data?.some((a) => a.cycle_id === cycleId);

  return (
    <div className="px-6 py-10 sm:px-10">
      <PilotStateBanner cycleId={cycleId || activations.data?.[0]?.cycle_id} />
      <header className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Preparação do piloto · contrato governado
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Preparação do piloto real</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Esta página prepara o contrato até o estado PILOT_READY. A ativação da coleta com
          trabalhadores reais é um gate humano separado, feito explicitamente e apenas quando todos
          os pré-requisitos abaixo estiverem satisfeitos.
        </p>
      </header>

      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <label className="text-xs">
          Ciclo de preparação
          <select
            value={cycleId}
            onChange={(e) => setCycleId(e.target.value)}
            className="mt-1 w-full min-w-[16rem] rounded-xl border border-border bg-background px-3 py-2"
          >
            <option value="">Selecione</option>
            {cycles.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.status}
                {c.status !== "open" && c.status !== "draft" ? " (encerrado para coleta real)" : ""}
              </option>
            ))}
          </select>
        </label>
        {selectedCycle && selectedCycle.status !== "open" && selectedCycle.status !== "draft" && (
          <p className="mt-2 text-xs text-amber-700">
            Este ciclo está {selectedCycle.status} e não pode receber respostas reais. Um piloto
            real-worker precisa de um ciclo próprio em draft/open — não reaproveite um ciclo já
            usado para ensaio sintético e encerrado.
          </p>
        )}

        {cycleId && runtime.data && (
          <>
            <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {readiness.map((item) => (
                <span key={item.key} className="flex items-center gap-1.5 text-xs">
                  <span className={`font-bold ${READINESS_COLOR[item.status]}`}>
                    [{READINESS_ICON[item.status]}]
                  </span>
                  {item.label}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/50 p-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Estado · Próxima ação
                </p>
                <p className="mt-0.5 text-sm font-semibold">
                  {RUNTIME_STATE_LABEL[runtime.data.runtime_state]}
                </p>
                <p className="text-xs text-muted-foreground">{action}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  runtime.data.runtime_state === "PILOT_ACTIVE"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                Coleta: {runtime.data.runtime_state === "PILOT_ACTIVE" ? "HABILITADA" : "BLOQUEADA"}
              </span>
            </div>
            {runtime.data.runtime_state === "PILOT_READY" && (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
                <p className="font-semibold">PILOTO PRONTO PARA ATIVAÇÃO</p>
                <p className="mt-1 text-xs">
                  Coleta de trabalhadores permanece bloqueada até autorização explícita para
                  ativação do primeiro piloto real. Esta preparação não ativa a coleta.
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* Governança do instrumento — somente metadados, sem edição de conteúdo científico */}
      {cycleId && selectedCycle?.instrument_version_id && runtime.data && (
        <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
          <h2 className="font-display font-semibold">Governança do instrumento</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Status atual: {runtime.data.instrument_status ?? "—"} · escopo:{" "}
            {runtime.data.usage_scope ?? "—"}. Esta ação altera apenas metadados de governança —
            nunca o conteúdo científico, a pontuação ou a metodologia do COPSOQ.
          </p>
          {runtime.data.instrument_status !== "production_approved" ||
          runtime.data.usage_scope !== "real_worker_approved" ? (
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={promoteConfirm}
                  onChange={(e) => setPromoteConfirm(e.target.checked)}
                />
                Confirmo a promoção de governança deste instrumento para produção e uso real-worker.
              </label>
              <p className="text-[11px] text-muted-foreground">
                Este instrumento é compartilhado por todas as organizações da plataforma. A promoção
                requer um administrador de plataforma — não basta ser owner/admin/DPO apenas desta
                organização.
              </p>
              <button
                onClick={() => promoteInstrument.mutate()}
                disabled={!promoteConfirm || promoteInstrument.isPending}
                className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Aprovar governança do instrumento (administrador de plataforma)
              </button>
              {promoteInstrument.error && (
                <p className="text-sm text-destructive">
                  {(promoteInstrument.error as Error).message.includes("forbidden")
                    ? "Você não tem permissão de administrador de plataforma para esta ação."
                    : (promoteInstrument.error as Error).message}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              ✓ Instrumento aprovado para produção e uso real-worker.
            </p>
          )}
        </section>
      )}

      {/* Registro de versões de consentimento/privacidade */}
      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">Versões de consentimento e privacidade</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Referências de versão apenas — este sistema não redige nem aprova o texto legal. Marque
          uma versão como publicada somente após a revisão jurídica/DPO ter concluído fora deste
          sistema.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="text-xs">
            Tipo
            <select
              value={newDocType}
              onChange={(e) => setNewDocType(e.target.value as "consent" | "privacy_notice")}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="consent">Consentimento</option>
              <option value="privacy_notice">Aviso de privacidade</option>
            </select>
          </label>
          <Input label="Versão" value={newDocVersion} set={setNewDocVersion} />
          <Input label="Referência da revisão" value={newDocReference} set={setNewDocReference} />
        </div>
        <button
          onClick={() => createDoc.mutate()}
          disabled={!orgId || !newDocVersion || createDoc.isPending}
          className="mt-3 rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Registrar versão (rascunho)
        </button>
        <ul className="mt-4 space-y-1 text-xs">
          {documents.data?.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2">
              <span>
                {d.document_type === "consent" ? "Consentimento" : "Aviso de privacidade"} ·{" "}
                {d.version} · {d.status}
              </span>
              {d.status === "draft" && (
                <button
                  onClick={() => publishDoc.mutate(d.id)}
                  disabled={publishDoc.isPending}
                  className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
                >
                  Publicar
                </button>
              )}
            </li>
          ))}
          {!documents.isLoading && !documents.data?.length && (
            <li className="text-muted-foreground">Nenhuma versão registrada ainda.</li>
          )}
        </ul>
        {publishDoc.error && (
          <p className="mt-2 text-xs text-destructive">{(publishDoc.error as Error).message}</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">Solicitar contrato de ativação</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-xs">
            Versão de consentimento (publicada)
            <select
              value={consentDocId}
              onChange={(e) => setConsentDocId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Selecione</option>
              {consentDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.version}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Aviso de privacidade (publicado)
            <select
              value={privacyDocId}
              onChange={(e) => setPrivacyDocId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Selecione</option>
              {privacyDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.version}
                </option>
              ))}
            </select>
          </label>
        </div>
        {request.error && (
          <p className="mt-3 text-sm text-destructive">{(request.error as Error).message}</p>
        )}
        <button
          onClick={() => request.mutate()}
          disabled={requestDisabled}
          className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Solicitar contrato de ativação
        </button>
      </section>

      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        {activations.data?.map((activation) => (
          <article
            key={activation.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-soft"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">
                  Ciclo {activation.cycle_id.slice(0, 8)} · consentimento{" "}
                  {activation.consent_version}
                </p>
                <p className="mt-1 font-display font-semibold">{STATUS_LABEL[activation.status]}</p>
              </div>
            </div>

            <ActivationRuntimeSummary cycleId={activation.cycle_id} />

            {activation.status === "requested" && (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Requer aprovação de um usuário com papel DPO na organização.
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Solicitado por {activation.requested_by.slice(0, 8)} em{" "}
                  {new Date(activation.requested_at).toLocaleString("pt-BR")} · instrumento{" "}
                  {activation.instrument_version_id.slice(0, 8)}
                </p>
                <textarea
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="Evidência da revisão de privacidade (obrigatório)"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
                <button
                  onClick={() => approve.mutate(activation.id)}
                  disabled={approve.isPending}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Aprovar como DPO
                </button>
              </div>
            )}

            {activation.status === "approved" && (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] text-muted-foreground">
                  Aprovado por {activation.approver_role ?? "—"} em{" "}
                  {activation.approved_at
                    ? new Date(activation.approved_at).toLocaleString("pt-BR")
                    : "—"}
                </p>
                {!activation.retention_policy_id && (
                  <label className="text-xs">
                    Política de retenção (obrigatória antes de ativar)
                    <select
                      onChange={(e) =>
                        e.target.value &&
                        attachPolicy.mutate({
                          activationId: activation.id,
                          policyId: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                      defaultValue=""
                    >
                      <option value="">Selecione</option>
                      {policies.data?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.policy_version}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {/* Wave FIRST-CONTROLLED-PILOT-PREP: hard stop before activation.
                    The governed activate_pilot RPC still exists and works; this
                    UI intentionally does not expose a way to call it during
                    this preparation wave. Activation is the next human gate. */}
                <div className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
                  Piloto em preparação. A ativação de coleta real-worker requer autorização humana
                  explícita fora desta etapa e não está disponível nesta tela.
                </div>
              </div>
            )}

            {activation.status === "activated" && (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-success">
                  Ativado em {new Date(activation.activated_at ?? "").toLocaleString("pt-BR")}
                </p>
                <input
                  value={revokeReason[activation.id] ?? ""}
                  onChange={(e) =>
                    setRevokeReason((old) => ({ ...old, [activation.id]: e.target.value }))
                  }
                  placeholder="Motivo da revogação (obrigatório para revogar)"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                />
                <button
                  onClick={() => revoke.mutate(activation.id)}
                  disabled={!revokeReason[activation.id] || revoke.isPending}
                  className="rounded-full border border-destructive px-4 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
                >
                  Revogar e suspender coleta real
                </button>
              </div>
            )}

            {activation.status === "revoked" && (
              <p className="mt-4 text-xs text-muted-foreground">
                Revogado: {activation.revoked_reason}
              </p>
            )}
          </article>
        ))}
        {!activations.isLoading && !activations.data?.length && (
          <p className="col-span-full rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Nenhum contrato de ativação solicitado ainda.
          </p>
        )}
      </section>
    </div>
  );
}

/**
 * Resumo do estado derivado (get_pilot_runtime_state) para o ciclo desta
 * ativação — a mesma fonte de verdade usada no cockpit e no banner global.
 * Nunca recalcula o estado localmente.
 */
function ActivationRuntimeSummary({ cycleId }: { cycleId: string }) {
  const runtime = usePilotRuntimeState(cycleId);
  if (runtime.isLoading || !runtime.data) return null;
  const r = runtime.data;
  return (
    <div className="mt-2 rounded-lg bg-secondary/40 p-2 text-[11px] text-muted-foreground">
      <p>
        Estado derivado: <strong>{RUNTIME_STATE_LABEL[r.runtime_state]}</strong> · respostas:{" "}
        {r.response_count} · k≥5: {r.k_threshold_reached ? "atingido" : "aguardando"}
      </p>
      {r.blocking_reasons.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {r.blocking_reasons.map((reason) => (
            <li key={reason}>• {BLOCKING_REASON_LABEL[reason]}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Input({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
}) {
  return (
    <label className="text-xs">
      {label}
      <input
        value={value}
        onChange={(e) => set(e.target.value)}
        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
      />
    </label>
  );
}
