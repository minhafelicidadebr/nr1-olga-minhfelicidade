import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  X,
  Download,
  Target,
  AlertTriangle,
  ExternalLink,
  GitCompare,
  TrendingDown,
  TrendingUp,
  Minus,
  Sparkles,
  ArrowRight,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/executive")({
  component: ExecutivePage,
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
  computed_at: string;
};
type Cycle = {
  id: string;
  name: string;
  status: string;
  closes_at: string | null;
  opens_at: string | null;
};
type Unit = { id: string; name: string; headcount: number };

// COPSOQ-PT benchmarks (mean score 0-100): green ≤33, yellow 34-66, red ≥67
const BENCH = {
  green: 33,
  red: 66,
};

function ExecutivePage() {
  const { data: cycles = [] } = useQuery({
    queryKey: ["exec-cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id,name,status,opens_at,closes_at")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Cycle[];
    },
  });

  const { data: units = [] } = useQuery({
    queryKey: ["exec-units"],
    queryFn: async () => {
      const { data, error } = await supabase.from("units").select("id,name,headcount");
      if (error) throw error;
      return (data ?? []) as Unit[];
    },
  });

  const { data: scores = [] } = useQuery({
    queryKey: ["exec-scores"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("risk_scores")
        .select("*")
        .order("computed_at", { ascending: true })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as Score[];
    },
  });

  const latestCycleId = cycles[cycles.length - 1]?.id ?? "";
  const [activeCycle, setActiveCycle] = useState<string>("");
  const cycleId = activeCycle || latestCycleId;
  const [drillDimension, setDrillDimension] = useState<string | null>(null);
  const [cellDrill, setCellDrill] = useState<{ unitId: string; dimension: string } | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareCycleId, setCompareCycleId] = useState<string>("");

  const dimensions = useMemo(
    () => Array.from(new Set(scores.map((s) => s.dimension))).sort(),
    [scores],
  );

  const scoresByCycle = useMemo(() => {
    const m = new Map<string, Score[]>();
    for (const s of scores) {
      const arr = m.get(s.cycle_id) ?? [];
      arr.push(s);
      m.set(s.cycle_id, arr);
    }
    return m;
  }, [scores]);

  const currentScores = scoresByCycle.get(cycleId) ?? [];

  // KPIs
  const kpis = useMemo(() => {
    const n = currentScores.length;
    const avgMean = n ? currentScores.reduce((a, s) => a + Number(s.mean_score), 0) / n : 0;
    const avgRisk = n ? currentScores.reduce((a, s) => a + s.risk_level, 0) / n : 0;
    const critical = currentScores.filter((s) => s.risk_level >= 13).length;
    const coverage = currentScores.reduce((a, s) => a + s.n_responses, 0);
    return { avgMean, avgRisk, critical, n, coverage };
  }, [currentScores]);

  // Previous cycle KPIs for delta comparison
  const prevKpis = useMemo(() => {
    const cycleIdx = cycles.findIndex((c) => c.id === cycleId);
    if (cycleIdx <= 0) return null;
    const prevCycleId = cycles[cycleIdx - 1].id;
    const prevScores = scoresByCycle.get(prevCycleId) ?? [];
    const n = prevScores.length;
    if (n === 0) return null;
    const avgMean = prevScores.reduce((a, s) => a + Number(s.mean_score), 0) / n;
    const avgRisk = prevScores.reduce((a, s) => a + s.risk_level, 0) / n;
    const critical = prevScores.filter((s) => s.risk_level >= 13).length;
    const coverage = prevScores.reduce((a, s) => a + s.n_responses, 0);
    return { avgMean, avgRisk, critical, n, coverage };
  }, [cycles, cycleId, scoresByCycle]);

  // Side-by-side comparison: dimension-level deltas between two cycles
  const comparison = useMemo(() => {
    if (!compareMode || !compareCycleId || compareCycleId === cycleId) return null;
    const scoresA = scoresByCycle.get(compareCycleId) ?? [];
    const scoresB = scoresByCycle.get(cycleId) ?? [];
    if (scoresA.length === 0 || scoresB.length === 0) return null;

    // Average per dimension (latest per unit+dim, then mean across units)
    function avgByDim(list: Score[]) {
      const byDim = new Map<string, number[]>();
      const latest = new Map<string, Score>();
      for (const s of list) {
        const k = `${s.unit_id ?? "_org"}::${s.dimension}`;
        const prev = latest.get(k);
        if (!prev || s.computed_at > prev.computed_at) latest.set(k, s);
      }
      for (const s of latest.values()) {
        const arr = byDim.get(s.dimension) ?? [];
        arr.push(Number(s.mean_score));
        byDim.set(s.dimension, arr);
      }
      const out = new Map<string, number>();
      for (const [d, vals] of byDim) {
        out.set(d, vals.reduce((a, v) => a + v, 0) / vals.length);
      }
      return out;
    }

    const mapA = avgByDim(scoresA);
    const mapB = avgByDim(scoresB);
    const allDims = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();

    const rows = allDims
      .map((d) => {
        const a = mapA.get(d);
        const b = mapB.get(d);
        if (a == null || b == null) return null;
        return { dimension: d, before: a, after: b, delta: b - a };
      })
      .filter(
        (r): r is { dimension: string; before: number; after: number; delta: number } => r !== null,
      );

    // Sort by biggest deterioration first (positive delta = score went up = worse for COPSOQ risk scale)
    rows.sort((x, y) => y.delta - x.delta);

    const improved = rows.filter((r) => r.delta < -1).length;
    const worsened = rows.filter((r) => r.delta > 1).length;
    const stable = rows.length - improved - worsened;

    const cycleAName = cycles.find((c) => c.id === compareCycleId)?.name ?? "Ciclo A";
    const cycleBName = cycles.find((c) => c.id === cycleId)?.name ?? "Ciclo B";

    return { rows, improved, worsened, stable, cycleAName, cycleBName };
  }, [compareMode, compareCycleId, cycleId, scoresByCycle, cycles]);

  // Heatmap data: unit × dimension → mean_score (latest in cycle)
  const heatmap = useMemo(() => {
    const cellMap = new Map<string, Score>();
    for (const s of currentScores) {
      const k = `${s.unit_id ?? "_org"}::${s.dimension}`;
      const prev = cellMap.get(k);
      if (!prev || s.computed_at > prev.computed_at) cellMap.set(k, s);
    }
    return cellMap;
  }, [currentScores]);

  const unitRows = useMemo(() => {
    const present = new Set(currentScores.map((s) => s.unit_id ?? "_org"));
    const rows: { id: string; name: string }[] = [];
    if (present.has("_org")) rows.push({ id: "_org", name: "Organização (geral)" });
    for (const u of units) if (present.has(u.id)) rows.push({ id: u.id, name: u.name });
    return rows;
  }, [units, currentScores]);

  // Time series: cycle index → dimension → mean
  const series = useMemo(() => {
    const dims = drillDimension ? [drillDimension] : dimensions.slice(0, 6);
    return dims.map((dim) => ({
      dimension: dim,
      points: cycles.map((c) => {
        const ss = (scoresByCycle.get(c.id) ?? []).filter((s) => s.dimension === dim);
        const mean = ss.length
          ? ss.reduce((a, s) => a + Number(s.mean_score), 0) / ss.length
          : null;
        return { cycle: c.name, value: mean };
      }),
    }));
  }, [cycles, scoresByCycle, dimensions, drillDimension]);

  return (
    <div className="px-6 py-10 sm:px-10">
      {/* Entitlement hint — Plano Profissional+ */}
      <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/5 to-transparent px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Dashboard Executivo 180°{" "}
              <span className="ml-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                Profissional
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              Heatmap detalhado, séries temporais, comparação entre ciclos e drill-down ISO 45003.
            </p>
          </div>
        </div>
        <Link
          to="/pricing"
          className="hidden shrink-0 items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 sm:inline-flex"
        >
          Ver planos <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Inteligência executiva
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Dashboard NR-1 · 180°
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Heatmap por unidade, séries temporais entre ciclos e drill-down COPSOQ — calibrado pelas
            faixas de referência ISO 45003 / COPSOQ-PT.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={cycleId}
            onChange={(e) => setActiveCycle(e.target.value)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
          >
            {cycles.length === 0 && <option value="">Sem ciclos</option>}
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.status}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setCompareMode((v) => !v);
              // Pre-select previous cycle when enabling
              if (!compareMode) {
                const idx = cycles.findIndex((c) => c.id === cycleId);
                if (idx > 0) setCompareCycleId(cycles[idx - 1].id);
              }
            }}
            disabled={cycles.length < 2}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
              compareMode
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-foreground hover:border-primary/40 hover:bg-surface-1"
            }`}
            title={cycles.length < 2 ? "Precisa de 2+ ciclos" : "Comparar dois ciclos"}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Comparar
          </button>
          <Link
            to="/cockpit"
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1"
          >
            ← Cockpit
          </Link>
        </div>
      </header>

      {/* KPIs */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Risco médio (PxS)"
          value={kpis.avgRisk.toFixed(1)}
          hint="0–25 · meta < 9"
          tone={kpis.avgRisk >= 13 ? "red" : kpis.avgRisk >= 9 ? "amber" : "green"}
          delta={
            prevKpis
              ? {
                  value: kpis.avgRisk - prevKpis.avgRisk,
                  label: `${Math.abs(kpis.avgRisk - prevKpis.avgRisk).toFixed(1)} vs anterior`,
                  inverted: true,
                }
              : null
          }
        />
        <Kpi
          label="Score COPSOQ médio"
          value={kpis.avgMean.toFixed(0)}
          hint="0–100 · verde < 33"
          tone={kpis.avgMean >= BENCH.red ? "red" : kpis.avgMean >= BENCH.green ? "amber" : "green"}
          delta={
            prevKpis
              ? {
                  value: kpis.avgMean - prevKpis.avgMean,
                  label: `${Math.abs(kpis.avgMean - prevKpis.avgMean).toFixed(0)} vs anterior`,
                  inverted: true,
                }
              : null
          }
        />
        <Kpi
          label="Dimensões críticas"
          value={String(kpis.critical)}
          hint={`de ${kpis.n} avaliadas`}
          tone={kpis.critical > 0 ? "red" : "green"}
          delta={
            prevKpis
              ? {
                  value: kpis.critical - prevKpis.critical,
                  label: `${Math.abs(kpis.critical - prevKpis.critical)} vs anterior`,
                  inverted: true,
                }
              : null
          }
        />
        <Kpi
          label="Respondentes (cobertura)"
          value={kpis.coverage.toLocaleString("pt-BR")}
          hint="k-anonimato ≥ 5"
          tone="primary"
          delta={
            prevKpis
              ? {
                  value: kpis.coverage - prevKpis.coverage,
                  label: `${Math.abs(kpis.coverage - prevKpis.coverage)} vs anterior`,
                  inverted: false,
                }
              : null
          }
        />
      </section>

      {/* Cycle comparison A vs B */}
      {compareMode && (
        <section className="mt-8 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 to-card p-6 shadow-soft">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">
                Comparação entre ciclos
              </h2>
              <p className="text-xs text-muted-foreground">
                Evolução do score COPSOQ por dimensão. Score menor = situação mais favorável.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <span className="font-semibold uppercase tracking-widest text-muted-foreground">
                Comparar com
              </span>
              <select
                value={compareCycleId}
                onChange={(e) => setCompareCycleId(e.target.value)}
                className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Selecione o ciclo base</option>
                {cycles
                  .filter((c) => c.id !== cycleId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </header>

          {!comparison ? (
            <p className="mt-5 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Selecione um ciclo base com dados de risco para comparar.
            </p>
          ) : (
            <>
              {/* Summary chips */}
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="h-4 w-4 text-emerald-600" />
                    <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                      Melhoraram
                    </p>
                  </div>
                  <p className="mt-1 font-display text-2xl font-bold text-foreground">
                    {comparison.improved}
                  </p>
                  <p className="text-[11px] text-muted-foreground">dimensões com queda &gt; 1pt</p>
                </div>
                <div className="rounded-xl border border-border bg-surface-1 p-3">
                  <div className="flex items-center gap-2">
                    <Minus className="h-4 w-4 text-muted-foreground" />
                    <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                      Estáveis
                    </p>
                  </div>
                  <p className="mt-1 font-display text-2xl font-bold text-foreground">
                    {comparison.stable}
                  </p>
                  <p className="text-[11px] text-muted-foreground">variação ≤ 1pt</p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-rose-600" />
                    <p className="text-xs font-semibold uppercase tracking-widest text-rose-700">
                      Pioraram
                    </p>
                  </div>
                  <p className="mt-1 font-display text-2xl font-bold text-foreground">
                    {comparison.worsened}
                  </p>
                  <p className="text-[11px] text-muted-foreground">dimensões com alta &gt; 1pt</p>
                </div>
              </div>

              {/* Comparison table */}
              <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3 font-semibold">Dimensão</th>
                      <th className="px-4 py-3 text-center font-semibold">
                        {comparison.cycleAName}
                      </th>
                      <th className="px-4 py-3 text-center font-semibold">
                        {comparison.cycleBName}
                      </th>
                      <th className="px-4 py-3 text-center font-semibold">Δ</th>
                      <th className="px-4 py-3 font-semibold">Tendência</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {comparison.rows.map((r) => {
                      const isBetter = r.delta < -1;
                      const isWorse = r.delta > 1;
                      return (
                        <tr key={r.dimension} className="transition hover:bg-surface-1">
                          <td className="px-4 py-2.5 font-medium text-foreground">
                            {prettyDim(r.dimension)}
                          </td>
                          <td className="px-4 py-2.5 text-center font-display text-muted-foreground">
                            {r.before.toFixed(0)}
                          </td>
                          <td className="px-4 py-2.5 text-center font-display font-semibold text-foreground">
                            {r.after.toFixed(0)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-center font-display font-semibold ${
                              isBetter
                                ? "text-emerald-600"
                                : isWorse
                                  ? "text-rose-600"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {r.delta > 0 ? "+" : ""}
                            {r.delta.toFixed(1)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-secondary">
                                <div
                                  className={`h-full ${isBetter ? "bg-emerald-500" : isWorse ? "bg-rose-500" : "bg-muted-foreground"}`}
                                  style={{ width: `${Math.min(100, Math.abs(r.delta) * 4)}%` }}
                                />
                              </div>
                              <span
                                className={`text-[11px] font-semibold ${
                                  isBetter
                                    ? "text-emerald-600"
                                    : isWorse
                                      ? "text-rose-600"
                                      : "text-muted-foreground"
                                }`}
                              >
                                {isBetter ? "Melhorou" : isWorse ? "Piorou" : "Estável"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={() => exportComparisonCsv(comparison)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:border-primary hover:text-primary"
              >
                <Download className="h-3.5 w-3.5" /> Exportar comparação (CSV)
              </button>
            </>
          )}
        </section>
      )}

      {/* Heatmap */}
      <section className="mt-10 rounded-2xl border border-border bg-card p-6 shadow-soft">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Heatmap setor/unidade × dimensão
            </h2>
            <p className="text-xs text-muted-foreground">
              Cor = score médio COPSOQ (0–100). Clique em uma <strong>célula</strong> para
              drill-down completo ou em uma <strong>dimensão</strong> para foco temporal.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <BenchLegend />
            <button
              type="button"
              onClick={() => exportCsv(currentScores, unitRows, dimensions)}
              disabled={currentScores.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-50"
              title="Exportar matriz como CSV"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </header>

        {currentScores.length === 0 ? (
          <EmptyHeatmap />
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-1 text-[11px]">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-card px-2 py-1 text-left font-semibold text-muted-foreground">
                    Setor / Unidade
                  </th>
                  {dimensions.map((d) => (
                    <th key={d} className="px-1 py-1 align-bottom">
                      <button
                        onClick={() => setDrillDimension(drillDimension === d ? null : d)}
                        className={`block w-full -rotate-45 origin-bottom-left whitespace-nowrap text-left text-[10px] font-medium transition hover:text-primary ${
                          drillDimension === d ? "text-primary" : "text-muted-foreground"
                        }`}
                      >
                        {prettyDim(d)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {unitRows.map((u) => (
                  <tr key={u.id}>
                    <th className="sticky left-0 z-10 bg-card px-2 py-1 text-left font-medium text-foreground">
                      {u.name}
                    </th>
                    {dimensions.map((d) => {
                      const cell = heatmap.get(`${u.id}::${d}`);
                      return (
                        <td key={d} className="p-0">
                          <HeatCell
                            cell={cell}
                            active={drillDimension === d}
                            onClick={() => cell && setCellDrill({ unitId: u.id, dimension: d })}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Time series */}
      <section className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
          <header className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground">
                Séries temporais entre ciclos
              </h2>
              <p className="text-xs text-muted-foreground">
                Evolução do score COPSOQ (média ponderada) por dimensão.
                {drillDimension && (
                  <>
                    {" "}
                    Foco:{" "}
                    <span className="font-semibold text-primary">
                      {prettyDim(drillDimension)}
                    </span>{" "}
                    <button onClick={() => setDrillDimension(null)} className="underline">
                      limpar
                    </button>
                  </>
                )}
              </p>
            </div>
          </header>
          <TimeSeriesChart series={series} cycles={cycles} />
        </div>

        <DrillPanel
          dimension={drillDimension}
          scores={drillDimension ? currentScores.filter((s) => s.dimension === drillDimension) : []}
          units={units}
        />
      </section>

      {cellDrill && (
        <CellModal
          cell={heatmap.get(`${cellDrill.unitId}::${cellDrill.dimension}`)}
          unitName={unitRows.find((r) => r.id === cellDrill.unitId)?.name ?? "—"}
          onClose={() => setCellDrill(null)}
        />
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
  delta,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "primary" | "green" | "amber" | "red";
  delta?: { value: number; label: string; inverted?: boolean } | null;
}) {
  const color =
    tone === "red"
      ? "var(--destructive)"
      : tone === "amber"
        ? "var(--brand-orange)"
        : tone === "green"
          ? "var(--brand-green)"
          : "var(--primary)";
  // For inverted metrics (like risk), improvement = going down
  const deltaIsGood = delta ? (delta.inverted ? delta.value < 0 : delta.value > 0) : false;
  const deltaColor = delta
    ? deltaIsGood
      ? "text-emerald-600"
      : delta.value === 0
        ? "text-muted-foreground"
        : "text-rose-600"
    : "";
  const deltaArrow = delta ? (delta.value > 0 ? "↑" : delta.value < 0 ? "↓" : "→") : "";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
        {value}
      </p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{hint}</p>
        {delta && delta.value !== 0 && (
          <span className={`text-xs font-semibold ${deltaColor}`}>
            {deltaArrow} {delta.label}
          </span>
        )}
      </div>
    </div>
  );
}

function HeatCell({
  cell,
  active,
  onClick,
}: {
  cell?: Score;
  active: boolean;
  onClick?: () => void;
}) {
  if (!cell) {
    return (
      <div
        className="grid h-10 w-14 place-items-center rounded text-[10px] text-muted-foreground"
        style={{ background: "color-mix(in oklab, var(--muted) 60%, transparent)" }}
        title="Sem dados (k<5)"
      >
        —
      </div>
    );
  }
  const v = Number(cell.mean_score);
  const bg = scoreColor(v);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid h-10 w-14 cursor-pointer place-items-center rounded text-[10px] font-semibold transition hover:scale-105 hover:ring-2 hover:ring-primary/40 ${
        active ? "ring-2 ring-primary ring-offset-1 ring-offset-card" : ""
      }`}
      style={{ background: bg, color: v >= 50 ? "white" : "var(--foreground)" }}
      title={`${prettyDim(cell.dimension)} · score ${v.toFixed(0)} · risco ${cell.risk_level} · n=${cell.n_responses} · Clique para drill-down`}
    >
      {v.toFixed(0)}
    </button>
  );
}

function scoreColor(v: number) {
  if (v <= BENCH.green) return "color-mix(in oklab, var(--brand-green) 55%, white)";
  if (v <= BENCH.red) return "color-mix(in oklab, var(--brand-orange) 60%, white)";
  return "color-mix(in oklab, var(--destructive) 80%, black)";
}

function BenchLegend() {
  return (
    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
      <Swatch c={scoreColor(20)} l="Verde ≤33" />
      <Swatch c={scoreColor(50)} l="Amarelo 34–66" />
      <Swatch c={scoreColor(80)} l="Vermelho ≥67" />
    </div>
  );
}

function Swatch({ c, l }: { c: string; l: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-5 rounded" style={{ background: c }} />
      {l}
    </span>
  );
}

function EmptyHeatmap() {
  return (
    <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
      Nenhum score calculado neste ciclo. Execute o motor de risco em{" "}
      <span className="font-semibold">Matriz de risco</span>.
    </div>
  );
}

function TimeSeriesChart({
  series,
  cycles,
}: {
  series: { dimension: string; points: { cycle: string; value: number | null }[] }[];
  cycles: Cycle[];
}) {
  const W = 720;
  const H = 280;
  const PAD = { l: 36, r: 16, t: 18, b: 36 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const palette = [
    "var(--primary)",
    "var(--brand-teal)",
    "var(--brand-green)",
    "var(--brand-orange)",
    "var(--brand-pink)",
    "var(--brand-sun)",
  ];
  const N = Math.max(cycles.length, 2);
  const x = (i: number) => PAD.l + (innerW * i) / (N - 1);
  const y = (v: number) => PAD.t + innerH * (1 - v / 100);

  const hasData = series.some((s) => s.points.some((p) => p.value !== null));

  return (
    <div className="mt-5">
      {!hasData ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Necessário ≥ 2 ciclos com scores para traçar a evolução.
        </div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          {/* Y grid */}
          {[0, 33, 66, 100].map((g) => (
            <g key={g}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y(g)}
                y2={y(g)}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text x={4} y={y(g) + 3} fontSize={10} fill="var(--muted-foreground)">
                {g}
              </text>
            </g>
          ))}
          {/* X labels */}
          {cycles.map((c, i) => (
            <text
              key={c.id}
              x={x(i)}
              y={H - 12}
              fontSize={10}
              textAnchor="middle"
              fill="var(--muted-foreground)"
            >
              {c.name.length > 14 ? c.name.slice(0, 12) + "…" : c.name}
            </text>
          ))}
          {/* Lines */}
          {series.map((s, idx) => {
            const color = palette[idx % palette.length];
            const pts = s.points
              .map((p, i) => (p.value === null ? null : `${x(i)},${y(p.value)}`))
              .filter(Boolean) as string[];
            return (
              <g key={s.dimension}>
                <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={2} />
                {s.points.map((p, i) =>
                  p.value === null ? null : (
                    <circle key={i} cx={x(i)} cy={y(p.value)} r={3} fill={color}>
                      <title>{`${prettyDim(s.dimension)} · ${p.cycle} · ${p.value.toFixed(0)}`}</title>
                    </circle>
                  ),
                )}
              </g>
            );
          })}
        </svg>
      )}
      {/* Legend */}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {series.map((s, idx) => (
          <li key={s.dimension} className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded"
              style={{ background: palette[idx % palette.length] }}
            />
            {prettyDim(s.dimension)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DrillPanel({
  dimension,
  scores,
  units,
}: {
  dimension: string | null;
  scores: Score[];
  units: Unit[];
}) {
  if (!dimension) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground shadow-soft">
        <h2 className="font-display text-lg font-semibold text-foreground">Drill-down COPSOQ</h2>
        <p className="mt-2">
          Clique em uma dimensão no heatmap para ver interpretação ISO 45003, faixa de risco e
          ranking por unidade.
        </p>
      </div>
    );
  }
  const meta = COPSOQ_META[dimension] ?? {
    family: "Geral",
    interpret: "Score elevado indica maior exposição ao risco psicossocial nesta dimensão.",
    iso: "ISO 45003 — gestão de riscos psicossociais.",
  };
  const sorted = [...scores].sort((a, b) => Number(b.mean_score) - Number(a.mean_score));
  const max = Math.max(...sorted.map((s) => Number(s.mean_score)), 1);

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
        {meta.family}
      </p>
      <h2 className="mt-1 font-display text-lg font-semibold text-foreground">
        {prettyDim(dimension)}
      </h2>
      <p className="mt-2 text-xs text-muted-foreground">{meta.interpret}</p>
      <p className="mt-1 text-[11px] italic text-muted-foreground">{meta.iso}</p>

      <ul className="mt-4 space-y-2">
        {sorted.map((s) => {
          const unit = units.find((u) => u.id === s.unit_id);
          const v = Number(s.mean_score);
          return (
            <li key={s.id} className="rounded-lg border border-border bg-background p-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {unit?.name ?? "Organização (geral)"}
                </span>
                <span
                  className="font-display text-sm"
                  style={{
                    color:
                      v >= 67
                        ? "var(--destructive)"
                        : v >= 34
                          ? "var(--brand-orange)"
                          : "var(--brand-green)",
                  }}
                >
                  {v.toFixed(0)}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full"
                  style={{ width: `${(v / max) * 100}%`, background: scoreColor(v) }}
                />
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Risco {s.risk_level} · n={s.n_responses}
              </p>
            </li>
          );
        })}
        {sorted.length === 0 && (
          <li className="text-xs text-muted-foreground">
            Sem dados para esta dimensão neste ciclo.
          </li>
        )}
      </ul>
    </div>
  );
}

function prettyDim(k: string) {
  return k.replace(/_/g, " ").replace(/\b\w/g, (s) => s.toUpperCase());
}

const COPSOQ_META: Record<string, { family: string; interpret: string; iso: string }> = {
  demandas_quantitativas: {
    family: "Exigências do trabalho",
    interpret: "Volume e ritmo de trabalho. Score alto sugere sobrecarga e risco de burnout.",
    iso: "ISO 45003 §6.1.2 — Cargas e ritmos.",
  },
  demandas_emocionais: {
    family: "Exigências do trabalho",
    interpret:
      "Trabalho que exige envolvimento emocional. Risco de exaustão e fadiga por compaixão.",
    iso: "ISO 45003 §6.1.4 — Demandas emocionais.",
  },
  influencia_no_trabalho: {
    family: "Organização e conteúdo",
    interpret: "Autonomia decisória. Score baixo é fator protetor; alto indica falta de controle.",
    iso: "ISO 45003 §6.2.1 — Controle e autonomia.",
  },
  apoio_social: {
    family: "Relações sociais e liderança",
    interpret: "Suporte de colegas e chefias. Score alto = baixo apoio percebido.",
    iso: "ISO 45003 §6.3.2 — Suporte social.",
  },
  reconhecimento: {
    family: "Relações sociais e liderança",
    interpret:
      "Justiça organizacional e reconhecimento. Alto = sentimento de injustiça/invisibilidade.",
    iso: "ISO 45003 §6.3.4 — Reconhecimento.",
  },
  insegurança_no_trabalho: {
    family: "Interface trabalho-indivíduo",
    interpret: "Percepção de instabilidade do vínculo. Alto = risco de ansiedade crônica.",
    iso: "ISO 45003 §6.4.1 — Segurança do emprego.",
  },
  conflito_trabalho_familia: {
    family: "Interface trabalho-indivíduo",
    interpret: "Interferência do trabalho na vida pessoal. Alto = exaustão e prejuízo de saúde.",
    iso: "ISO 45003 §6.4.2 — Equilíbrio vida-trabalho.",
  },
  assedio: {
    family: "Comportamentos ofensivos",
    interpret: "Exposição a assédio moral/sexual. Qualquer indício > 0 exige ação imediata (NR-1).",
    iso: "ISO 45003 §6.5 — Comportamentos ofensivos / NR-1 item 1.5.3.",
  },
};

function exportComparisonCsv(cmp: {
  rows: { dimension: string; before: number; after: number; delta: number }[];
  cycleAName: string;
  cycleBName: string;
}) {
  const header = [
    "Dimensão",
    JSON.stringify(cmp.cycleAName),
    JSON.stringify(cmp.cycleBName),
    "Delta",
    "Tendência",
  ].join(",");
  const lines = cmp.rows.map((r) => {
    const trend = r.delta < -1 ? "Melhorou" : r.delta > 1 ? "Piorou" : "Estável";
    return [
      JSON.stringify(prettyDim(r.dimension)),
      r.before.toFixed(1),
      r.after.toFixed(1),
      r.delta.toFixed(1),
      trend,
    ].join(",");
  });
  const csv = [header, ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `comparacao-ciclos-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv(scores: Score[], rows: { id: string; name: string }[], dims: string[]) {
  const header = ["Setor/Unidade", ...dims.map(prettyDim)].join(",");
  const map = new Map<string, Score>();
  for (const s of scores) {
    const k = `${s.unit_id ?? "_org"}::${s.dimension}`;
    const prev = map.get(k);
    if (!prev || s.computed_at > prev.computed_at) map.set(k, s);
  }
  const lines = rows.map((r) => {
    const cells = dims.map((d) => {
      const c = map.get(`${r.id}::${d}`);
      return c ? Number(c.mean_score).toFixed(0) : "";
    });
    return [JSON.stringify(r.name), ...cells].join(",");
  });
  const csv = [header, ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `heatmap-copsoq-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function CellModal({
  cell,
  unitName,
  onClose,
}: {
  cell?: Score;
  unitName: string;
  onClose: () => void;
}) {
  if (!cell) return null;
  const v = Number(cell.mean_score);
  const meta = COPSOQ_META[cell.dimension] ?? {
    family: "Geral",
    interpret: "Score elevado indica maior exposição ao risco psicossocial nesta dimensão.",
    iso: "ISO 45003 — gestão de riscos psicossociais.",
  };
  const band =
    v >= 67
      ? { label: "Crítico (vermelho)", tone: "var(--destructive)" }
      : v >= 34
        ? { label: "Atenção (amarelo)", tone: "var(--brand-orange)" }
        : { label: "Saudável (verde)", tone: "var(--brand-green)" };
  const action =
    cell.risk_level >= 13
      ? "Ação corretiva urgente — registrar no Plano de Ação com prazo ≤ 30 dias e controle de eliminação/substituição (ISO 45003 hierarquia)."
      : cell.risk_level >= 9
        ? "Planejar mitigação no próximo ciclo. Recomenda-se controles de engenharia ou administrativos."
        : "Monitorar tendência ao longo dos próximos ciclos e manter controles de suporte.";

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-elegant"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
          {meta.family}
        </p>
        <h3 className="mt-1 font-display text-xl font-semibold text-foreground">
          {prettyDim(cell.dimension)}
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Setor / Unidade: <span className="font-medium text-foreground">{unitName}</span>
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <Stat label="Score" value={v.toFixed(0)} hint="0–100" tone={band.tone} />
          <Stat label="Risco PxS" value={String(cell.risk_level)} hint="1–25" tone={band.tone} />
          <Stat
            label="Respondentes"
            value={String(cell.n_responses)}
            hint="k ≥ 5"
            tone="var(--primary)"
          />
        </div>

        <div
          className="mt-4 rounded-xl border p-3 text-xs"
          style={{
            borderColor: band.tone,
            background: `color-mix(in oklab, ${band.tone} 10%, transparent)`,
          }}
        >
          <p className="flex items-center gap-1.5 font-semibold" style={{ color: band.tone }}>
            <AlertTriangle className="h-3.5 w-3.5" /> Faixa: {band.label}
          </p>
          <p className="mt-1 text-muted-foreground">{meta.interpret}</p>
          <p className="mt-1.5 text-[11px] italic text-muted-foreground">{meta.iso}</p>
        </div>

        <div className="mt-3 rounded-xl border border-border bg-background p-3 text-xs text-foreground">
          <p className="flex items-center gap-1.5 font-semibold text-primary">
            <Target className="h-3.5 w-3.5" /> Recomendação
          </p>
          <p className="mt-1 text-muted-foreground">{action}</p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-secondary"
          >
            Fechar
          </button>
          <Link
            to="/actions"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant"
          >
            Criar ação no plano <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-semibold" style={{ color: tone }}>
        {value}
      </p>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}
