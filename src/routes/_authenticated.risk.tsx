import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { COPSOQ2_BR_SHORT_VERSION_ID } from "@/lib/instruments/copsoq2-br-short";
import { signalDecisionBoundary, type PsychosocialSignal } from "@/lib/gro/operational";

export const Route = createFileRoute("/_authenticated/risk")({ component: RiskPage });

type Cycle = {
  id: string;
  name: string;
  status: string;
  instrument_version_id: string | null;
};

function RiskPage() {
  const qc = useQueryClient();
  const [selectedCycle, setSelectedCycle] = useState("");
  const cycles = useQuery({
    queryKey: ["operational-cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name,status,instrument_version_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as Cycle[];
      if (!selectedCycle && rows.length) setSelectedCycle(rows[0].id);
      return rows;
    },
  });
  const cycle = cycles.data?.find((row) => row.id === selectedCycle);
  const canonical = cycle?.instrument_version_id === COPSOQ2_BR_SHORT_VERSION_ID;
  const releasable = cycle?.status === "closed" || cycle?.status === "archived";

  const signals = useQuery({
    queryKey: ["psychosocial-signals", selectedCycle],
    enabled: !!selectedCycle && canonical,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("psychosocial_signals")
        .select("*")
        .eq("cycle_id", selectedCycle)
        .order("dimension_position");
      if (error) throw error;
      // signal_kind is a CHECK-constrained text column; the generator types it as plain string.
      return (data ?? []) as PsychosocialSignal[];
    },
  });

  const freeze = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("freeze_canonical_cycle_signals", {
        _cycle_id: selectedCycle,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["psychosocial-signals", selectedCycle] }),
  });

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Sinal psicossocial · coorte fechada
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold">COPSOQ II-Br SHORT</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Sinais agregados e imutáveis com k ≥ 5. Eles não definem probabilidade, severidade,
            diagnóstico ou risco GRO final; essa decisão exige contexto e revisão humana
            qualificada.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={selectedCycle}
            onChange={(event) => setSelectedCycle(event.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">Selecione o ciclo</option>
            {cycles.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} · {row.status}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => freeze.mutate()}
            disabled={
              !canonical || !releasable || freeze.isPending || (signals.data?.length ?? 0) > 0
            }
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {(signals.data?.length ?? 0) > 0 ? "Coorte congelada" : "Congelar sinais do ciclo"}
          </button>
        </div>
      </header>

      {!canonical && selectedCycle && (
        <p className="mt-6 rounded-xl border border-warning/40 bg-warning/5 p-4 text-sm text-warning">
          Este ciclo não usa o instrumento canônico brasileiro SHORT.
        </p>
      )}
      {canonical && !releasable && (
        <p className="mt-6 rounded-xl border border-warning/40 bg-warning/5 p-4 text-sm text-warning">
          Feche o ciclo antes de materializar a coorte. Consultas repetidas durante coleta são
          bloqueadas.
        </p>
      )}
      {freeze.isError && (
        <p className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          {(freeze.error as Error).message}
        </p>
      )}

      <section className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {signals.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando sinais protegidos…</p>
        ) : signals.data?.length ? (
          signals.data.map((signal) => <SignalCard key={signal.id} signal={signal} />)
        ) : (
          <p className="col-span-full rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Nenhum sinal liberado. O ciclo deve estar fechado e conter pelo menos cinco respostas
            válidas.
          </p>
        )}
      </section>
      <Link
        to="/risk-review"
        className="mt-8 inline-flex rounded-full border border-border px-4 py-2 text-sm font-semibold"
      >
        Abrir revisão técnica contextual →
      </Link>
    </div>
  );
}

function SignalCard({ signal }: { signal: PsychosocialSignal }) {
  const boundary = signalDecisionBoundary(signal);
  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-sm font-semibold">{signal.dimension_label}</h2>
        <span className="text-[10px] text-muted-foreground">n={signal.n_responses}</span>
      </div>
      {signal.signal_kind === "offensive_occurrence" ? (
        <p
          className={`mt-3 text-sm font-semibold ${signal.occurrence_present ? "text-destructive" : "text-success"}`}
        >
          {signal.occurrence_present
            ? "Ocorrência sinalizada — acolher e apurar"
            : "Sem ocorrência sinalizada"}
        </p>
      ) : (
        <p className="mt-3 font-display text-2xl font-semibold text-primary">
          {Number(signal.mean_score).toFixed(2)}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            média da soma fonte
          </span>
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{boundary.rationale}</p>
      <p
        className="mt-2 truncate font-mono text-[9px] text-muted-foreground"
        title={signal.aggregate_hash}
      >
        evidência {signal.aggregate_hash}
      </p>
    </article>
  );
}
