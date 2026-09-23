import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PilotStateBanner } from "@/components/PilotStateBanner";
import { usePilotRuntimeState, BLOCKING_REASON_LABEL } from "@/lib/pilot-runtime-state";

export const Route = createFileRoute("/_authenticated/retention")({
  component: RetentionPage,
});

type RetentionPolicy = {
  id: string;
  organization_id: string;
  policy_version: string;
  retention_period: string;
  legal_basis: string;
  created_at: string;
};

type PreviewRow = {
  response_id: string;
  cycle_id: string;
  retention_until: string;
  legal_hold: boolean;
};

type Cycle = { id: string; name: string; status: string };

function RetentionPage() {
  const qc = useQueryClient();
  const [orgId, setOrgId] = useState("");
  const [policyVersion, setPolicyVersion] = useState("");
  const [days, setDays] = useState("365");
  const [legalBasis, setLegalBasis] = useState("");
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [selectedCycleId, setSelectedCycleId] = useState("");

  const org = useQuery({
    queryKey: ["my-organization"],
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
    queryKey: ["retention-cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name,status")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as Cycle[];
      if (rows[0] && !selectedCycleId) setSelectedCycleId(rows[0].id);
      return rows;
    },
  });
  const runtime = usePilotRuntimeState(selectedCycleId || undefined);

  const policies = useQuery({
    queryKey: ["retention-policies"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("retention_policies").select("*");
      if (error) throw error;
      return (data ?? []) as RetentionPolicy[];
    },
  });

  const preview = useQuery({
    queryKey: ["retention-preview", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("preview_retention_purge", {
        _organization_id: orgId,
      });
      if (error) throw error;
      return (data ?? []) as PreviewRow[];
    },
  });

  const daysValue = Number(days);
  const daysValid = Number.isInteger(daysValue) && daysValue > 0;
  const createPolicy = useMutation({
    mutationFn: async () => {
      if (!daysValid)
        throw new Error("Período de retenção deve ser um número inteiro maior que zero.");
      const { error } = await (supabase.rpc as any)("create_retention_policy", {
        _organization_id: orgId,
        _policy_version: policyVersion,
        _retention_period: `${daysValue} days`,
        _legal_basis: legalBasis,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["retention-policies"] }),
  });

  const purge = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase.rpc as any)("execute_retention_purge", {
        _organization_id: orgId,
        _confirm: true,
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: () => {
      setConfirmPurge(false);
      qc.invalidateQueries({ queryKey: ["retention-preview", orgId] });
    },
  });

  void org.data;

  return (
    <div className="px-6 py-10 sm:px-10">
      <PilotStateBanner cycleId={selectedCycleId || undefined} />
      <header className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Retenção e exclusão auditável
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Ciclo de vida dos dados</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          A exclusão nunca remove a linha da resposta nem os eventos de auditoria: apenas o conteúdo
          das respostas é limpo. Respostas sob retenção legal (legal hold) nunca são apagadas, mesmo
          vencidas. Esta é uma operação manual, sempre precedida de uma pré-visualização sem efeito.
        </p>
      </header>

      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-xs">
            Ciclo de referência para prontidão
            <select
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="mt-1 w-full min-w-[16rem] rounded-xl border border-border bg-background px-3 py-2"
            >
              {cycles.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.status}
                </option>
              ))}
            </select>
          </label>
          {runtime.data && !runtime.data.retention_policy_present && (
            <p className="text-xs text-muted-foreground">
              {BLOCKING_REASON_LABEL.RETENTION_POLICY_REQUIRED} Crie a política abaixo, depois
              anexe-a ao contrato em{" "}
              <Link to="/pilot-activation" className="underline underline-offset-2">
                Preparação do piloto
              </Link>
              .
            </p>
          )}
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">Nova política de retenção</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="text-xs">
            Versão da política
            <input
              value={policyVersion}
              onChange={(e) => setPolicyVersion(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
          <label className="text-xs">
            Período de retenção (dias)
            <input
              type="number"
              min={1}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
          <label className="text-xs">
            Base legal
            <input
              value={legalBasis}
              onChange={(e) => setLegalBasis(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
        </div>
        {createPolicy.error && (
          <p className="mt-3 text-sm text-destructive">{(createPolicy.error as Error).message}</p>
        )}
        {!daysValid && days !== "" && (
          <p className="mt-2 text-xs text-destructive">
            Informe um número inteiro de dias maior que zero.
          </p>
        )}
        <button
          onClick={() => createPolicy.mutate()}
          disabled={!orgId || !policyVersion || !legalBasis || !daysValid || createPolicy.isPending}
          className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Criar política
        </button>
        <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
          {policies.data?.map((p) => (
            <li key={p.id}>
              {p.policy_version} · {p.retention_period} · {p.legal_basis}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h2 className="font-display font-semibold">
          Pré-visualização de exclusão ({preview.data?.length ?? 0} resposta(s) elegível(is))
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Somente respostas vencidas, ativas e sem retenção legal aparecem aqui — é exatamente o que
          a exclusão real afetaria.
        </p>
        <ul className="mt-4 space-y-1 text-xs">
          {preview.data?.map((row) => (
            <li key={row.response_id} className="font-mono">
              {row.response_id.slice(0, 8)} · vencida em{" "}
              {new Date(row.retention_until).toLocaleDateString("pt-BR")}
            </li>
          ))}
          {!preview.isLoading && !preview.data?.length && (
            <li className="text-muted-foreground">
              Nenhuma resposta elegível para exclusão agora.
            </li>
          )}
        </ul>

        <div className="mt-4 flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={confirmPurge}
              onChange={(e) => setConfirmPurge(e.target.checked)}
            />
            Confirmo a exclusão irreversível do conteúdo das respostas listadas acima
          </label>
        </div>
        {purge.error && (
          <p className="mt-3 text-sm text-destructive">{(purge.error as Error).message}</p>
        )}
        {purge.isSuccess && (
          <p className="mt-3 text-sm text-success">
            {purge.data} resposta(s) tiveram o conteúdo excluído.
          </p>
        )}
        <button
          onClick={() => purge.mutate()}
          disabled={!confirmPurge || !preview.data?.length || purge.isPending}
          className="mt-4 rounded-full border border-destructive px-5 py-2 text-sm font-semibold text-destructive disabled:opacity-50"
        >
          Executar exclusão agora
        </button>
      </section>
    </div>
  );
}
