import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Clock, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { rpcArgsWithNulls } from "@/lib/supabase-rpc-args";
import { PilotStateBanner } from "@/components/PilotStateBanner";
import { RealClientOperationKit } from "@/components/RealClientOperationKit";
import { canActivateRealCycle, hasReviewEvidence } from "@/lib/real-client-operation";
import { amIPlatformAdmin } from "@/lib/leads.functions";
import {
  usePilotRuntimeState,
  RUNTIME_STATE_LABEL,
  useInstrumentPromotionEligibility,
  INSTRUMENT_BLOCKER_LABEL,
} from "@/lib/pilot-runtime-state";

export const Route = createFileRoute("/_authenticated/pilot-activation")({
  head: () => ({ meta: [
    { title: "Operação real NR-1 | Instituto Felicidade para Todos" },
    { name: "description", content: "Prepare serviços, privacidade e ativação explícita de ciclos reais de avaliação NR-1." },
    { property: "og:title", content: "Operação real NR-1" },
    { property: "og:description", content: "Roteiro assistido de serviços e preparação da avaliação real." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PilotActivationPage,
});

// ─────────────────────────────────────────────────────────────────────────────
// TASK-ORIENTED PREPARATION JOURNEY
// ─────────────────────────────────────────────────────────────────────────────
// This page never re-derives readiness. Every step's status is a direct
// read of get_pilot_runtime_state (via usePilotRuntimeState) plus the minimal
// extra rows needed to render task copy (org, governance documents, the
// activation contract). Internal backend vocabulary (in_review,
// synthetic_only, real_worker, "instrument governance promotion",
// "activation contract", version registry ids) is never shown to the
// customer here — only task status, a short explanation, and one next
// action. Platform-global instrument governance is a platform-admin-only
// action; a normal tenant owner/admin only ever sees a passive waiting
// state for it (see InstrumentAdminNotice below).
// ─────────────────────────────────────────────────────────────────────────────

type StepStatus = "done" | "current" | "waiting_platform" | "blocked" | "locked";

type GovernanceDocument = {
  id: string;
  document_type: "consent" | "privacy_notice";
  version: string;
  status: "draft" | "published" | "retired";
};
type Activation = {
  id: string;
  cycle_id: string;
  status: "requested" | "approved" | "activated" | "revoked";
  consent_version: string;
  privacy_notice_version: string;
  retention_policy_id: string | null;
  approver_role: string | null;
  approved_at: string | null;
};
type Cycle = { id: string; name: string; status: string; instrument_version_id: string | null };
type RetentionPolicy = { id: string; policy_version: string };
type Org = { id: string; name: string; cnpj: string | null; headcount: number; sectors: string[] };

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "done") return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  if (status === "current") return <Circle className="h-5 w-5 text-primary" />;
  if (status === "waiting_platform" || status === "blocked")
    return <Clock className="h-5 w-5 text-amber-600" />;
  return <Lock className="h-5 w-5 text-muted-foreground" />;
}

function Step({
  index,
  title,
  status,
  explanation,
  children,
}: {
  index: number;
  title: string;
  status: StepStatus;
  explanation: string;
  children?: React.ReactNode;
}) {
  const borderTone =
    status === "done"
      ? "border-emerald-300"
      : status === "current"
        ? "border-primary"
        : status === "waiting_platform" || status === "blocked"
          ? "border-amber-300"
          : "border-border";
  return (
    <section className={`rounded-2xl border ${borderTone} bg-card p-5 shadow-soft`}>
      <div className="flex items-start gap-3">
        <StepIcon status={status} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Etapa {index}
          </p>
          <h2 className="mt-0.5 font-display text-lg font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{explanation}</p>
          {children && <div className="mt-4">{children}</div>}
        </div>
      </div>
    </section>
  );
}

function PilotActivationPage() {
  const qc = useQueryClient();
  const isPlatformAdminFn = useServerFn(amIPlatformAdmin);
  const [consentDocId, setConsentDocId] = useState("");
  const [privacyDocId, setPrivacyDocId] = useState("");
  const [retentionDays, setRetentionDays] = useState("");
  const [retentionBasis, setRetentionBasis] = useState("");
  const [reviewReference, setReviewReference] = useState("");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [activationConfirmed, setActivationConfirmed] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [showConsentSetup, setShowConsentSetup] = useState(false);

  const org = useQuery({
    queryKey: ["my-organization-for-pilot-prep"],
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      const uid = session.session?.user.id;
      if (!uid) return null;
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", uid)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.organization_id) return null;
      const { data, error } = await supabase
        .from("organizations")
        .select("id, name, cnpj, headcount, sectors")
        .eq("id", profile.organization_id)
        .single();
      if (error) throw error;
      return data as Org;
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
  // Zero-console default: a first-time owner has exactly one cycle. Select it
  // automatically instead of asking the customer to understand cycle ids.
  const [cycleId, setCycleId] = useState("");
  const openCycles = (cycles.data ?? []).filter((c) => c.status === "open" || c.status === "draft");
  useEffect(() => {
    if (!cycleId && openCycles.length > 0) setCycleId(openCycles[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCycles.length]);
  const selectedCycle = cycles.data?.find((c) => c.id === cycleId);

  const isPlatformAdmin = useQuery({
    queryKey: ["am-i-platform-admin"],
    queryFn: () => isPlatformAdminFn(),
  });

  const activations = useQuery({
    queryKey: ["pilot-activations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pilot_activations")
        .select("*")
        .order("requested_at", { ascending: false });
      if (error) throw error;
      // Generated Row types `status` as plain text; Activation narrows it to the lifecycle values.
      return (data ?? []) as Activation[];
    },
  });
  const activation = activations.data?.find((a) => a.cycle_id === cycleId);

  const policies = useQuery({
    queryKey: ["retention-policies-for-pilot"],
    queryFn: async () => {
      const { data, error } = await supabase.from("retention_policies").select("id,policy_version");
      if (error) throw error;
      return (data ?? []) as RetentionPolicy[];
    },
  });

  const documents = useQuery({
    queryKey: ["governance-documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("governance_documents")
        .select("id,document_type,version,status")
        .order("created_at", { ascending: false });
      if (error) throw error;
      // Generated Row types document_type/status as plain text; narrow to the known values.
      return (data ?? []) as GovernanceDocument[];
    },
  });
  const consentDocs = (documents.data ?? []).filter(
    (d) => d.document_type === "consent" && d.status === "published",
  );
  const privacyDocs = (documents.data ?? []).filter(
    (d) => d.document_type === "privacy_notice" && d.status === "published",
  );

  const runtime = usePilotRuntimeState(cycleId || undefined);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["pilot-activations"] });
    qc.invalidateQueries({ queryKey: ["governance-documents"] });
    qc.invalidateQueries({ queryKey: ["retention-policies-for-pilot"] });
    qc.invalidateQueries({ queryKey: ["pilot-runtime-state"] });
  };

  // Register-a-version-reference is the customer action. This never drafts
  // or approves legal text itself — it only records that a version the
  // organization already reviewed exists and lets the DPO/owner/admin mark
  // it as the one in effect. Role gate is enforced by the backend
  // (create_governance_document / publish_governance_document); this UI does
  // not broaden it.
  const createAndPublish = useMutation({
    mutationFn: async (input: {
      documentType: "consent" | "privacy_notice";
      version: string;
      reference: string;
    }) => {
      if (!org.data) throw new Error("Empresa não encontrada.");
      const { data: newId, error } = await supabase.rpc(
        "create_governance_document",
        // SQL coalesces a NULL _reference to ''.
        rpcArgsWithNulls("create_governance_document", ["_reference"], {
          _organization_id: org.data.id,
          _document_type: input.documentType,
          _version: input.version,
          _reference: input.reference || null,
        }),
      );
      if (error) throw error;
      const { error: publishError } = await supabase.rpc("publish_governance_document", {
        _document_id: newId,
      });
      if (publishError) throw publishError;
    },
    onSuccess: refresh,
  });

  // Adopt-a-published-document is the customer action; drafting/publishing
  // legal text stays on /company or a future legal workspace, out of scope
  // here — this page never fabricates or auto-publishes legal text.
  const adoptDocs = useMutation({
    mutationFn: async () => {
      const consent = consentDocs.find((d) => d.id === consentDocId);
      const privacy = privacyDocs.find((d) => d.id === privacyDocId);
      if (!consent || !privacy) throw new Error("Selecione as duas versões publicadas.");
      if (!activation) {
        const { error } = await supabase.rpc("request_pilot_activation", {
          _cycle_id: cycleId,
          _consent_version: consent.version,
          _privacy_notice_version: privacy.version,
        });
        if (error) throw error;
      }
    },
    onSuccess: refresh,
  });

  const oneClickRetention = useMutation({
    mutationFn: async () => {
      const days = Number(retentionDays);
      if (!Number.isInteger(days) || days <= 0) {
        throw new Error("Informe um número de dias válido.");
      }
      if (!retentionBasis.trim()) throw new Error("Informe a base legal revisada pelo encarregado/jurídico.");
      if (!org.data) throw new Error("Empresa não encontrada.");
      const { data: newPolicyId, error } = await supabase.rpc("create_retention_policy", {
        _organization_id: org.data.id,
        _policy_version: `pilot-${new Date().toISOString().slice(0, 10)}`,
        _retention_period: `${days} days`,
        _legal_basis: retentionBasis.trim(),
      });
      if (error) throw error;
      if (activation) {
        const { error: attachError } = await supabase
          .from("pilot_activations")
          .update({ retention_policy_id: newPolicyId })
          .eq("id", activation.id);
        if (attachError) throw attachError;
      }
    },
    onSuccess: refresh,
  });

  const attachExistingPolicy = useMutation({
    mutationFn: async (policyId: string) => {
      if (!activation) return;
      const { error } = await supabase
        .from("pilot_activations")
        .update({ retention_policy_id: policyId })
        .eq("id", activation.id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const submitForApproval = useMutation({
    mutationFn: async (activationId: string) => {
      if (!hasReviewEvidence(reviewReference, reviewConfirmed)) {
        throw new Error("Confirme a revisão e informe a referência da evidência.");
      }
      const { error } = await supabase.rpc("approve_pilot_activation", {
        _activation_id: activationId,
        _evidence: { reference: reviewReference.trim(), reviewed: true },
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const activate = useMutation({
    mutationFn: async () => {
      if (!activation || !canActivateRealCycle(runtime.data, activationConfirmed)) {
        throw new Error("Abra o ciclo, conclua os requisitos e confirme a autorização antes de ativar.");
      }
      const { error } = await supabase.rpc("activate_pilot", { _activation_id: activation.id });
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ["pilot-eligible-cycles"] });
      setActivationConfirmed(false);
    },
  });

  const revoke = useMutation({
    mutationFn: async (activationId: string) => {
      const { error } = await supabase.rpc("revoke_pilot_activation", {
        _activation_id: activationId,
        _reason: revokeReason,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const r = runtime.data;
  const companyReady = !!org.data && org.data.headcount > 0 && (org.data.sectors?.length ?? 0) > 0;
  const evaluationReady = !!selectedCycle;
  const consentPublished = consentDocs.length > 0 && privacyDocs.length > 0;
  // Once at least one of each type is published, collapse the setup panel
  // automatically so the customer lands back on the selection UI without an
  // extra click — a natural return to pilot preparation.
  useEffect(() => {
    if (consentPublished) setShowConsentSetup(false);
  }, [consentPublished]);
  const consentAdopted = !!activation;
  const retentionReady = !!r?.retention_policy_present;
  const instrumentReady =
    r?.instrument_status === "production_approved" && r?.usage_scope === "real_worker_approved";
  const humanReviewDone = activation?.status === "approved" || activation?.status === "activated";
  const pilotReady = r?.runtime_state === "PILOT_READY";

  const step1Status: StepStatus = companyReady ? "done" : "current";
  const step2Status: StepStatus = !companyReady ? "locked" : evaluationReady ? "done" : "current";
  const step3Status: StepStatus = !evaluationReady
    ? "locked"
    : consentAdopted
      ? "done"
      : consentPublished
        ? "current"
        : "blocked";
  const step4Status: StepStatus = !consentAdopted ? "locked" : retentionReady ? "done" : "current";
  const step5Status: StepStatus = !retentionReady
    ? "locked"
    : humanReviewDone
      ? "done"
      : !instrumentReady
        ? "waiting_platform"
        : "current";
  const pilotActive = r?.runtime_state === "PILOT_ACTIVE";
  const step6Status: StepStatus = pilotActive ? "done" : pilotReady ? "current" : "locked";

  return (
    <div className="px-6 py-10 sm:px-10">
      <PilotStateBanner cycleId={cycleId || undefined} />
      <header className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Preparação da primeira avaliação
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">
          Prepare sua primeira avaliação real
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Siga as etapas abaixo até o estado <strong>Pronto para iniciar</strong>. A ativação da
          coleta com trabalhadores reais é feita apenas depois, por uma pessoa autorizada, de forma
          explícita.
        </p>
      </header>

      <RealClientOperationKit organization={org.data?.name ?? ""} cnpj={org.data?.cnpj ?? ""} cycle={selectedCycle?.name ?? ""} />
      {[org.error, cycles.error, activations.error, documents.error, policies.error, runtime.error].some(Boolean) && (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/30 p-4 text-sm text-destructive">Não foi possível verificar todos os requisitos. Atualize a página antes de aprovar ou ativar a coleta.</p>
      )}
      <div className="mt-6 space-y-4">
        <Step
          index={1}
          title="Empresa"
          status={step1Status}
          explanation={
            companyReady
              ? `${org.data?.name} · ${org.data?.headcount} colaboradores · ${(org.data?.sectors ?? []).join(", ") || "sem setores"}`
              : "Complete o número de colaboradores e os setores da empresa para continuar."
          }
        >
          {!companyReady && (
            <Link
              to="/company"
              className="inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Completar dados da empresa
            </Link>
          )}
        </Step>

        <Step
          index={2}
          title="Avaliação"
          status={step2Status}
          explanation={
            evaluationReady
              ? `Ciclo selecionado: ${selectedCycle?.name}`
              : openCycles.length > 0
                ? "Escolha o ciclo de avaliação que será preparado para o piloto real."
                : "Crie um ciclo de avaliação em Avaliações antes de continuar."
          }
        >
          {step2Status !== "locked" && openCycles.length > 0 && (
            <select
              value={cycleId}
              onChange={(e) => setCycleId(e.target.value)}
              className="w-full max-w-sm rounded-xl border border-border bg-background px-3 py-2 text-sm"
            >
              {openCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {step2Status !== "locked" && openCycles.length === 0 && (
            <Link
              to="/cycles"
              className="inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Criar ciclo de avaliação
            </Link>
          )}
        </Step>

        <Step
          index={3}
          title="Privacidade e consentimento"
          status={step3Status}
          explanation={
            consentAdopted
              ? `Consentimento ${activation?.consent_version} e aviso de privacidade ${activation?.privacy_notice_version} adotados para este ciclo.`
              : consentPublished
                ? "Selecione as versões de consentimento e de aviso de privacidade que serão usadas nesta avaliação."
                : "Falta registrar e publicar as versões de consentimento e de aviso de privacidade da sua empresa. Você mesmo (owner, admin ou encarregado/DPO) pode fazer isso agora, sem sair desta tela."
          }
        >
          {(step3Status === "blocked" || step3Status === "current") && (
            <div className="space-y-4">
              {!showConsentSetup ? (
                <button
                  onClick={() => setShowConsentSetup(true)}
                  className="inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Configurar privacidade e consentimento
                </button>
              ) : (
                <ConsentSetupPanel
                  onCreate={(input) => createAndPublish.mutate(input)}
                  isPending={createAndPublish.isPending}
                  error={(createAndPublish.error as Error | null)?.message ?? null}
                  onClose={() => setShowConsentSetup(false)}
                />
              )}

              {step3Status === "current" && (
                <div className="grid gap-3 rounded-xl border border-dashed border-border p-4 sm:grid-cols-2">
                  <p className="col-span-full text-xs text-muted-foreground">
                    Versões já publicadas — selecione as que valem para esta avaliação:
                  </p>
                  <p className="col-span-full text-[11px] text-muted-foreground">
                    Isto é diferente do TCLE COPSOQ gerado em{" "}
                    <Link to="/documents" className="underline underline-offset-2">
                      Documentos
                    </Link>
                    : o TCLE é um PDF de apoio à coleta; a versão registrada aqui é o pré-requisito
                    de governança para a ativação do piloto real.
                  </p>
                  <label className="text-xs">
                    Consentimento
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
                    Aviso de privacidade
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
                  {adoptDocs.error && (
                    <p className="col-span-full text-sm text-destructive">
                      {(adoptDocs.error as Error).message}
                    </p>
                  )}
                  <button
                    onClick={() => adoptDocs.mutate()}
                    disabled={!consentDocId || !privacyDocId || adoptDocs.isPending}
                    className="col-span-full inline-flex w-fit rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    Confirmar versões e continuar
                  </button>
                </div>
              )}
            </div>
          )}
        </Step>

        <Step
          index={4}
          title="Retenção"
          status={step4Status}
          explanation={
            retentionReady
              ? "Política de retenção de dados anexada a esta avaliação."
              : "Defina prazo e base legal com o encarregado/jurídico. A política registrada não comprova que a exclusão foi executada; acompanhe o descarte na área de retenção."
          }
        >
          {step4Status === "current" && (
            <div className="space-y-3">
              {(policies.data?.length ?? 0) > 0 && (
                <label className="text-xs">
                  Usar uma política já criada
                  <select
                    onChange={(e) => e.target.value && attachExistingPolicy.mutate(e.target.value)}
                    defaultValue=""
                    className="mt-1 w-full max-w-sm rounded-xl border border-border bg-background px-3 py-2"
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
              <label className="block text-xs">Base legal revisada para a retenção
                <input value={retentionBasis} onChange={(e) => setRetentionBasis(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2" />
              </label>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs">
                  Ou crie uma nova — reter por (dias)
                  <input
                    type="number"
                    min={1}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(e.target.value)}
                    className="mt-1 w-32 rounded-xl border border-border bg-background px-3 py-2"
                  />
                </label>
                <button
                  onClick={() => oneClickRetention.mutate()}
                  disabled={!retentionBasis.trim() || !retentionDays || oneClickRetention.isPending}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Confirmar retenção
                </button>
              </div>
              {oneClickRetention.error && (
                <p className="text-sm text-destructive">
                  {(oneClickRetention.error as Error).message}
                </p>
              )}
              <Link
                to="/retention"
                className="inline-flex rounded-full border border-border px-4 py-2 text-sm font-semibold"
              >
                Configurar retenção de dados
              </Link>
            </div>
          )}
        </Step>

        <Step
          index={5}
          title="Revisão"
          status={step5Status}
          explanation={
            humanReviewDone
              ? "Preparação enviada e revisada. Aguardando os últimos requisitos de plataforma, se houver."
              : !instrumentReady
                ? "Instrumento aguardando validação da plataforma. Nenhuma ação é necessária da sua empresa."
                : "Envie a preparação para revisão do responsável por privacidade (DPO) da sua empresa."
          }
        >
          {!instrumentReady && step5Status === "waiting_platform" && (
            <InstrumentAdminNotice
              instrumentVersionId={selectedCycle?.instrument_version_id ?? null}
              isPlatformAdmin={!!isPlatformAdmin.data?.isAdmin}
              onDone={refresh}
            />
          )}
          {step5Status === "current" && activation && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">A aprovação é registrada pelo usuário com papel de encarregado/DPO, após revisão efetiva. Não é uma solicitação de revisão automática.</p>
              <label className="block text-xs">Referência da evidência de revisão
                <input value={reviewReference} onChange={(e) => setReviewReference(e.target.value)} placeholder="Código ou link do parecer revisado" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2" />
              </label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewConfirmed} onChange={(e) => setReviewConfirmed(e.target.checked)} className="mt-1" />Confirmo que revisei a privacidade e os documentos deste ciclo.</label>
              <button onClick={() => submitForApproval.mutate(activation.id)} disabled={!hasReviewEvidence(reviewReference, reviewConfirmed) || submitForApproval.isPending} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Registrar aprovação do DPO</button>
            </div>
          )}
          {submitForApproval.error && (
            <p className="mt-2 text-sm text-destructive">
              {(submitForApproval.error as Error).message}
            </p>
          )}
          {activation?.status === "activated" && (
            <div className="space-y-2">
              <p className="text-xs text-success">Piloto ativo para este ciclo.</p>
              <input
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Motivo da suspensão (obrigatório)"
                className="w-full max-w-md rounded-xl border border-border bg-background px-3 py-2 text-sm"
              />
              <button
                onClick={() => revoke.mutate(activation.id)}
                disabled={!revokeReason || revoke.isPending}
                className="rounded-full border border-destructive px-4 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
              >
                Suspender coleta real
              </button>
            </div>
          )}
        </Step>

        <Step
          index={6}
          title="Pronto para iniciar"
          status={step6Status}
          explanation={
            pilotActive
              ? "Coleta real habilitada para este ciclo. Acompanhe a participação e realize a devolutiva agregada."
              : pilotReady
                ? "Requisitos preparados. Abra o ciclo em Avaliações e confirme a autorização explícita para iniciar."
                : "Conclua os requisitos anteriores. Nenhuma coleta real é ativada automaticamente."
          }
        >
          {pilotReady && (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={activationConfirmed} onChange={(e) => setActivationConfirmed(e.target.checked)} className="mt-1" />Autorizo iniciar a coleta real deste ciclo, com as versões de privacidade e retenção revisadas.</label>
              {r?.cycle_status !== "open" && <Link to="/cycles" className="block text-sm text-primary underline">Abrir ciclo em Avaliações antes de ativar</Link>}
              <button onClick={() => activate.mutate()} disabled={!canActivateRealCycle(r, activationConfirmed) || activate.isPending} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{activate.isPending ? "Ativando…" : "Ativar coleta real deste ciclo"}</button>
            </div>
          )}
          {activate.error && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível ativar. Confirme os requisitos e sua permissão de responsável autorizado.</p>}
          {pilotActive && <Link to="/cycles" className="inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Acompanhar avaliação real</Link>}
        </Step>
      </div>

      {r && (
        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          Estado interno: {RUNTIME_STATE_LABEL[r.runtime_state]} · coleta real:{" "}
          {r.runtime_state === "PILOT_ACTIVE" ? "habilitada" : "bloqueada"}
        </p>
      )}
    </div>
  );
}

/**
 * Registro de versão/referência de consentimento e aviso de privacidade.
 * Cria como rascunho e publica em um único passo — o sistema nunca redige
 * texto legal nem afirma aprovação jurídica; apenas registra que uma versão
 * já revisada pela organização existe e passa a valer. Autorização é
 * garantida pelo backend (owner/admin/dpo); esta tela não amplia isso.
 */
function ConsentSetupPanel({
  onCreate,
  isPending,
  error,
  onClose,
}: {
  onCreate: (input: {
    documentType: "consent" | "privacy_notice";
    version: string;
    reference: string;
  }) => void;
  isPending: boolean;
  error: string | null;
  onClose: () => void;
}) {
  const [documentType, setDocumentType] = useState<"consent" | "privacy_notice">("consent");
  const [version, setVersion] = useState("");
  const [reference, setReference] = useState("");
  const [reviewed, setReviewed] = useState(false);

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border bg-secondary/30 p-4">
      <p className="text-xs text-muted-foreground">
        Registre aqui apenas a versão/referência de documentos previamente revisados pela sua
        organização. O sistema não redige nem substitui a revisão jurídica ou do encarregado/DPO.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs">
          Tipo de documento
          <select
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value as "consent" | "privacy_notice")}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          >
            <option value="consent">Consentimento</option>
            <option value="privacy_notice">Aviso de privacidade</option>
          </select>
        </label>
        <label className="text-xs">
          Identificador da versão
          <input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="Ex: v1-2026"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
        <label className="text-xs">
          Referência da versão integral revisada
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ex: link ou código interno"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-1" />Confirmo que a versão integral foi revisada e está disponível na referência informada.</label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onCreate({ documentType, version, reference })}
          disabled={!version.trim() || !hasReviewEvidence(reference, reviewed) || isPending}
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Registrar e publicar esta versão
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/**
 * Governança do instrumento é uma decisão da plataforma, não do cliente.
 * Um cliente comum sempre vê um estado passivo. Somente um platform admin
 * autenticado (am_i_platform_admin) vê a ação real — e mesmo assim, fora do
 * fluxo normal de preparação de um cliente comum.
 */
function InstrumentAdminNotice({
  instrumentVersionId,
  isPlatformAdmin,
  onDone,
}: {
  instrumentVersionId: string | null;
  isPlatformAdmin: boolean;
  onDone: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const eligibility = useInstrumentPromotionEligibility(instrumentVersionId);
  const blockers = eligibility.data?.blockers ?? [];
  const promote = useMutation({
    mutationFn: async () => {
      if (!instrumentVersionId) throw new Error("Nenhum instrumento vinculado.");
      if (!confirm) throw new Error("Confirmação obrigatória.");
      const { error } = await supabase.rpc("promote_instrument_governance", {
        _instrument_version_id: instrumentVersionId,
        _target_status: "production_approved",
        _target_usage_scope: "real_worker_approved",
        _confirm: confirm,
      });
      if (error) throw error;
    },
    onSuccess: onDone,
  });

  if (!isPlatformAdmin) {
    return (
      <div className="space-y-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3">
        <p className="text-xs text-amber-900">
          Instrumento aguardando validação da plataforma. Nenhuma ação é necessária da sua empresa.
        </p>
        {blockers.length > 0 && (
          <div className="text-xs text-amber-900">
            <p className="font-semibold">O que está bloqueado:</p>
            <ul className="mt-1 space-y-1">
              {blockers.map((code) => (
                <li key={code}>
                  • {INSTRUMENT_BLOCKER_LABEL[code].reason} Responsável:{" "}
                  {INSTRUMENT_BLOCKER_LABEL[code].resolver}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3">
      <p className="text-xs text-amber-900">
        Você tem acesso de administrador de plataforma. Esta ação afeta todas as organizações que
        usam este instrumento — não é uma ação de configuração desta empresa.
      </p>
      {blockers.length > 0 && (
        <div className="rounded-lg border border-amber-400 bg-amber-100 p-2 text-xs text-amber-900">
          <p className="font-semibold">Bloqueado — evidência científica/licenciamento pendente:</p>
          <ul className="mt-1 space-y-1">
            {blockers.map((code) => (
              <li key={code}>
                • <span className="font-mono">{code}</span> —{" "}
                {INSTRUMENT_BLOCKER_LABEL[code].reason} Quem resolve:{" "}
                {INSTRUMENT_BLOCKER_LABEL[code].resolver}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Próximo passo: registre a evidência via{" "}
            <span className="font-mono">record_scientific_approval</span> /{" "}
            <span className="font-mono">record_license_decision</span> antes de tentar promover.
          </p>
        </div>
      )}
      <label className="flex items-center gap-2 text-xs text-amber-900">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
        Confirmo a promoção de governança deste instrumento para produção e uso real-worker.
      </label>
      <button
        onClick={() => promote.mutate()}
        disabled={!confirm || promote.isPending || blockers.length > 0}
        className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        Aprovar governança do instrumento (plataforma)
      </button>
      {promote.error && (
        <p className="text-xs text-destructive">{(promote.error as Error).message}</p>
      )}
    </div>
  );
}
