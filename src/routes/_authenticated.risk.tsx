import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { flags } from "@/lib/flags";

export const Route = createFileRoute("/_authenticated/risk")({
  component: RiskPage,
});

type Score = {
  id: string;
  cycle_id: string;
  unit_id: string | null;
  dimension: string;
  mean_score: number;
  probability: number;
  severity: number;
  risk_level: number;
  n_responses: number;
};

function RiskPage() {
  const qc = useQueryClient();
  const [selectedCycle, setSelectedCycle] = useState<string>("");

  const { data: cycles } = useQuery({
    queryKey: ["cycles", "for-risk"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, name, status")
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (data && data.length && !selectedCycle) setSelectedCycle(data[0].id);
      return data;
    },
  });

  const { data: scores, isLoading } = useQuery({
    queryKey: ["risk_scores", selectedCycle],
    enabled: !!selectedCycle,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("risk_scores")
        .select("*")
        .eq("cycle_id", selectedCycle)
        .order("risk_level", { ascending: false });
      if (error) throw error;
      return data as Score[];
    },
  });

  const compute = useMutation({
    mutationFn: async () => {
      // Onda 0 — motor de risco desabilitado (fail-closed). A fórmula automática
      // (WIDTH_BUCKET como probabilidade + severidade por substring) foi bloqueada
      // até a reconstrução do Risk Governance Engine. Ref.: PLANO §4.1 item 2 e §7.1.
      if (!flags.riskEngine) {
        throw new Error(
          "Motor de classificação de risco desabilitado nesta etapa (DEMO SINTÉTICA). " +
            "A classificação exige revisão humana contextual — ver PRODUCTION_READINESS.md.",
        );
      }
      const { data, error } = await supabase.rpc("compute_cycle_risk", {
        _cycle_id: selectedCycle,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["risk_scores"] }),
  });

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Engine NR-1
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Matriz AIHA 5×5
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Probabilidade × severidade por dimensão psicossocial. Apenas recortes com ≥ 5 respostas
            (k-anonimato preservado).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCycle}
            onChange={(e) => setSelectedCycle(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">Selecione o ciclo</option>
            {cycles?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.status}
              </option>
            ))}
          </select>
          <button
            onClick={() => compute.mutate()}
            disabled={!selectedCycle || compute.isPending}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-50"
          >
            {compute.isPending ? "Calculando…" : "Recalcular risco"}
          </button>
        </div>
      </header>

      {compute.isError && (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {(compute.error as Error).message}
        </p>
      )}

      <section className="mt-8">
        <Heatmap scores={scores ?? []} />
      </section>

      <section className="mt-10">
        <h2 className="font-display text-lg font-semibold text-foreground">Detalhe por dimensão</h2>
        {isLoading ? (
          <p className="mt-4 text-sm text-muted-foreground">Carregando…</p>
        ) : !scores || scores.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhum score ainda. Após coletar ≥ 5 respostas por recorte, clique em “Recalcular
            risco”.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {scores.map((s) => (
              <li key={s.id} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-foreground">
                    {prettyDimension(s.dimension)}
                  </h3>
                  <RiskChip level={s.risk_level} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <Stat label="Média" value={s.mean_score.toFixed(1)} />
                  <Stat label="Prob." value={String(s.probability)} />
                  <Stat label="Sev." value={String(s.severity)} />
                </dl>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  n = {s.n_responses} respondentes
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Heatmap({ scores }: { scores: Score[] }) {
  // 5x5 grid: rows = probability (5 top → 1 bottom), cols = severity (1 → 5)
  const cells = Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (_, c) => {
      const prob = 5 - r;
      const sev = c + 1;
      const items = scores.filter((s) => s.probability === prob && s.severity === sev);
      return { prob, sev, items };
    }),
  );
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px] rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="grid grid-cols-[auto_repeat(5,minmax(0,1fr))] gap-1.5 text-[11px]">
          <div />
          {[1, 2, 3, 4, 5].map((s) => (
            <div key={s} className="text-center font-semibold text-muted-foreground">
              Severidade {s}
            </div>
          ))}
          {cells.map((row, ri) => (
            <>
              <div
                key={`label-${ri}`}
                className="flex items-center justify-end pr-2 font-semibold text-muted-foreground"
              >
                Prob {5 - ri}
              </div>
              {row.map((cell) => {
                const lvl = cell.prob * cell.sev;
                return (
                  <div
                    key={`${cell.prob}-${cell.sev}`}
                    className="min-h-20 rounded-xl p-2 text-[10px]"
                    style={{
                      background: cellColor(lvl),
                      color: lvl >= 12 ? "white" : "var(--foreground)",
                    }}
                  >
                    <div className="text-right font-display text-sm font-semibold">{lvl}</div>
                    <ul className="mt-1 space-y-0.5">
                      {cell.items.slice(0, 3).map((s) => (
                        <li key={s.id} className="truncate">
                          • {prettyDimension(s.dimension)}
                        </li>
                      ))}
                      {cell.items.length > 3 && (
                        <li className="opacity-80">+{cell.items.length - 3}</li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <Legend color={cellColor(2)} label="Trivial 1–4" />
          <Legend color={cellColor(6)} label="Tolerável 5–8" />
          <Legend color={cellColor(10)} label="Moderado 9–12" />
          <Legend color={cellColor(15)} label="Substancial 13–16" />
          <Legend color={cellColor(20)} label="Intolerável 17–25" />
        </div>
      </div>
    </div>
  );
}

function cellColor(lvl: number) {
  if (lvl <= 4) return "color-mix(in oklab, var(--brand-green) 25%, white)";
  if (lvl <= 8) return "color-mix(in oklab, var(--brand-sun) 35%, white)";
  if (lvl <= 12) return "color-mix(in oklab, var(--brand-orange) 55%, white)";
  if (lvl <= 16) return "color-mix(in oklab, var(--brand-pink) 70%, white)";
  return "color-mix(in oklab, var(--destructive) 85%, black)";
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-5 rounded" style={{ background: color }} />
      {label}
    </span>
  );
}

function RiskChip({ level }: { level: number }) {
  const txt =
    level <= 4
      ? "Trivial"
      : level <= 8
        ? "Tolerável"
        : level <= 12
          ? "Moderado"
          : level <= 16
            ? "Substancial"
            : "Intolerável";
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
      style={{ background: cellColor(level) }}
    >
      {txt} · {level}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-2 py-1 text-center">
      <p className="text-[9px] uppercase tracking-widest">{label}</p>
      <p className="font-display text-sm text-foreground">{value}</p>
    </div>
  );
}

function prettyDimension(k: string) {
  return k.replace(/_/g, " ").replace(/\b\w/g, (s) => s.toUpperCase());
}
