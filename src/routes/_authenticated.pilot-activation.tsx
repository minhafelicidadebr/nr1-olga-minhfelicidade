import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PilotStateBanner } from "@/components/PilotStateBanner";
import {
  usePilotRuntimeState,
  RUNTIME_STATE_LABEL,
  BLOCKING_REASON_LABEL,
} from "@/lib/pilot-runtime-state";

export const Route = createFileRoute("/_authenticated/pilot-activation")({
  component: PilotActivationPage,
});

type ActivationStatus = "requested" | "approved" | "activated" | "revoked";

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
  const [cycleId, setCycleId] = useState("");
  const [consentVersion, setConsentVersion] = useState("");
  const [privacyVersion, setPrivacyVersion] = useState("");
  const [evidence, setEvidence] = useState("");
  const [revokeReason, setRevokeReason] = useState<Record<string, string>>({});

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

  const refresh = () => qc.invalidateQueries({ queryKey: ["pilot-activations"] });

  const request = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase.rpc as any)("request_pilot_activation", {
        _cycle_id: cycleId,
        _consent_version: consentVersion,
        _privacy_notice_version: privacyVersion,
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
  const activate = useMutation({
    mutationFn: async (activationId: string) => {
      const { error } = await (supabase.rpc as any)("activate_pilot", {
        _activation_id: activationId,
      });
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

  return (
    <div className="px-6 py-10 sm:px-10">
      <PilotStateBanner cycleId={cycleId || activations.data?.[0]?.cycle_id} />
      <header className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Contrato governado · piloto real controlado
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Ativação de piloto real</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Coleta com trabalhadores reais só é permitida para um ciclo específico depois que este
          contrato passa por solicitação, aprovação de um profissional com papel de DPO, e ativação
          explícita. Nenhuma etapa aqui introduz dados reais — ativar apenas habilita o instrumento
          a aceitar respostas reais quando o instrumento estiver com governança
          production_approved/real_worker_approved e uma política de retenção estiver anexada.
        </p>
      </header>

      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">Solicitar ativação para um ciclo</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-xs">
            Ciclo
            <select
              value={cycleId}
              onChange={(e) => setCycleId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Selecione</option>
              {cycles.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.status}
                </option>
              ))}
            </select>
          </label>
          <Input label="Versão do consentimento" value={consentVersion} set={setConsentVersion} />
          <Input
            label="Versão do aviso de privacidade"
            value={privacyVersion}
            set={setPrivacyVersion}
          />
        </div>
        {request.error && (
          <p className="mt-3 text-sm text-destructive">{(request.error as Error).message}</p>
        )}
        <button
          onClick={() => request.mutate()}
          disabled={!cycleId || !consentVersion || !privacyVersion || request.isPending}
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
                <button
                  onClick={() => activate.mutate(activation.id)}
                  disabled={!activation.retention_policy_id || activate.isPending}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Ativar coleta real-worker para este ciclo
                </button>
                {activate.error && (
                  <p className="text-sm text-destructive">{(activate.error as Error).message}</p>
                )}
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
