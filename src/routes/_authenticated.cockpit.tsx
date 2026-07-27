import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
    AlertTriangle,
    ArrowRight,
    BarChart3,
    Download,
    FileText,
    Layers,
    Loader2,
    MapPin,
    ShieldAlert,
    TrendingDown,
    TrendingUp,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { SectionHeader, KpiCard, EmptyState, LoadingShimmer } from "@/components/ui/state";
import { generateDocumentDemo } from "@/lib/documents.functions";

export const Route = createFileRoute("/_authenticated/cockpit")({
    component: CockpitPage,
});

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type RiskScore = {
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

type Unit = {
    id: string;
    name: string;
    headcount: number;
};

type Cycle = {
    id: string;
    name: string;
    status: string;
};

// ─────────────────────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────────────────────

function CockpitPage() {
    const [selectedCycle, setSelectedCycle] = useState<string>("");
    const [generatingPdf, setGeneratingPdf] = useState(false);
    const demo = useServerFn(generateDocumentDemo);

    const { data: cycles } = useQuery({
        queryKey: ["cycles", "cockpit"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("cycles")
                .select("id, name, status")
                .order("created_at", { ascending: false });
            if (error) throw error;
            if (data?.length && !selectedCycle) setSelectedCycle(data[0].id);
            return data as Cycle[];
        },
    });

    const { data: units } = useQuery({
        queryKey: ["units", "cockpit"],
        queryFn: async () => {
            const { data, error } = await supabase.from("units").select("id, name, headcount");
            if (error) throw error;
            return (data ?? []) as Unit[];
        },
    });

    const { data: scores, isLoading } = useQuery({
        queryKey: ["risk_scores", "cockpit", selectedCycle],
        enabled: !!selectedCycle,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("risk_scores")
                .select("*")
                .eq("cycle_id", selectedCycle)
                .order("risk_level", { ascending: false });
            if (error) throw error;
            return (data ?? []) as RiskScore[];
        },
    });

    const { data: allScores } = useQuery({
        queryKey: ["risk_scores", "cockpit", "all"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("risk_scores")
                .select("*")
                .order("risk_level", { ascending: false });
            if (error) throw error;
            return (data ?? []) as RiskScore[];
        },
    });

    const { data: actionItems } = useQuery({
        queryKey: ["action_items", "cockpit"],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("action_items")
                .select("id, dimension, status, title")
                .order("dimension");
            if (error) throw error;
            return (data ?? []) as { id: string; dimension: string; status: string; title: string }[];
        },
    });

    // KPI derivations
    const kpis = useMemo(() => {
        const s = scores ?? [];
        const total = s.length;
        const intolerable = s.filter((r) => r.risk_level > 16).length;
        const substantial = s.filter((r) => r.risk_level > 12 && r.risk_level <= 16).length;
        const moderate = s.filter((r) => r.risk_level > 8 && r.risk_level <= 12).length;
        const avgScore = total > 0 ? s.reduce((sum, r) => sum + r.mean_score, 0) / total : 0;
        const unitsWithScores = new Set(s.filter((r) => r.unit_id).map((r) => r.unit_id)).size;
        const dimensionsAssessed = new Set(s.map((r) => r.dimension)).size;
        return { total, intolerable, substantial, moderate, avgScore, unitsWithScores, dimensionsAssessed };
    }, [scores]);

    // Build unit map
    const unitMap = useMemo(() => {
        const m = new Map<string, string>();
        (units ?? []).forEach((u) => m.set(u.id, u.name));
        return m;
    }, [units]);

    // Dimensions present in current scores
    const dimensions = useMemo(() => {
        const s = scores ?? [];
        return [...new Set(s.map((r) => r.dimension))].sort();
    }, [scores]);

    // Units present in current scores
    const scoredUnits = useMemo(() => {
        const s = scores ?? [];
        const ids = [...new Set(s.filter((r) => r.unit_id).map((r) => r.unit_id!))];
        return ids.map((id) => ({ id, name: unitMap.get(id) ?? id })).sort((a, b) => a.name.localeCompare(b.name));
    }, [scores, unitMap]);

    return (
        <div className="px-6 py-10 sm:px-10 animate-fade-in">
            <SectionHeader
                eyebrow="Cockpit NR-1"
                title="Painel de risco psicossocial"
                subtitle="Visão integrada do inventário de riscos, mapa de calor por unidade e dimensão, e indicadores consolidados."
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
                            onClick={() => exportCockpitCsv(scores ?? [], scoredUnits, dimensions, unitMap)}
                            disabled={!scores || scores.length === 0}
                            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1 disabled:opacity-40"
                        >
                            <Download className="h-3.5 w-3.5" aria-hidden />
                            Exportar CSV
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                setGeneratingPdf(true);
                                try {
                                    const r = await demo({ data: { kind: "drps" } });
                                    const bin = atob(r.base64);
                                    const buf = new Uint8Array(bin.length);
                                    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
                                    const blob = new Blob([buf], { type: "application/pdf" });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `DRPS-Cockpit-${new Date().toISOString().slice(0, 10)}.pdf`;
                                    a.click();
                                    window.open(url, "_blank", "noopener");
                                    setTimeout(() => URL.revokeObjectURL(url), 30000);
                                } catch {
                                    /* toast handled by user */
                                } finally {
                                    setGeneratingPdf(false);
                                }
                            }}
                            disabled={generatingPdf}
                            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
                        >
                            {generatingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                            {generatingPdf ? "Gerando…" : "Gerar DRPS"}
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                setGeneratingPdf(true);
                                try {
                                    const r = await demo({ data: { kind: "evolucao" } });
                                    const bin = atob(r.base64);
                                    const buf = new Uint8Array(bin.length);
                                    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
                                    const blob = new Blob([buf], { type: "application/pdf" });
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = `Evolucao-NR1-${new Date().toISOString().slice(0, 10)}.pdf`;
                                    a.click();
                                    window.open(url, "_blank", "noopener");
                                    setTimeout(() => URL.revokeObjectURL(url), 30000);
                                } catch {
                                    /* non-fatal */
                                } finally {
                                    setGeneratingPdf(false);
                                }
                            }}
                            disabled={generatingPdf}
                            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/5 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-60"
                        >
                            {generatingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                            Evolução
                        </button>
                        <Link
                            to="/risk"
                            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-surface-1"
                        >
                            Matriz 5×5
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                    </div>
                }
            />

            {/* KPI Cards */}
            <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Indicadores de risco">
                <KpiCard
                    label="Dimensões avaliadas"
                    value={kpis.dimensionsAssessed}
                    hint={`${kpis.total} registro(s) de risco`}
                    tone="primary"
                    icon={Layers}
                />
                <KpiCard
                    label="Unidades cobertas"
                    value={kpis.unitsWithScores}
                    hint={`de ${units?.length ?? 0} cadastradas`}
                    tone="teal"
                    icon={MapPin}
                />
                <KpiCard
                    label="Riscos intoleráveis"
                    value={kpis.intolerable}
                    hint={kpis.intolerable === 0 ? "nenhum identificado" : "requer ação imediata"}
                    tone={kpis.intolerable > 0 ? "danger" : "green"}
                    icon={kpis.intolerable > 0 ? ShieldAlert : ShieldAlert}
                    trend={
                        kpis.intolerable > 0
                            ? { dir: "down", label: "prioridade máxima" }
                            : { dir: "flat", label: "sob controle" }
                    }
                />
                <KpiCard
                    label="Score médio"
                    value={kpis.avgScore > 0 ? kpis.avgScore.toFixed(1) : "—"}
                    hint="0–100, maior = melhor"
                    tone={kpis.avgScore >= 67 ? "green" : kpis.avgScore >= 50 ? "gold" : "danger"}
                    icon={kpis.avgScore >= 50 ? TrendingUp : TrendingDown}
                />
            </section>

            {/* Risk distribution chips */}
            {scores && scores.length > 0 && (
                <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
                    <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                        Distribuição de riscos
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-3">
                        <DistributionChip color={cellColor(2)} label="Trivial" count={scores.filter(s => s.risk_level <= 4).length} total={scores.length} />
                        <DistributionChip color={cellColor(6)} label="Tolerável" count={scores.filter(s => s.risk_level > 4 && s.risk_level <= 8).length} total={scores.length} />
                        <DistributionChip color={cellColor(10)} label="Moderado" count={scores.filter(s => s.risk_level > 8 && s.risk_level <= 12).length} total={scores.length} />
                        <DistributionChip color={cellColor(15)} label="Substancial" count={scores.filter(s => s.risk_level > 12 && s.risk_level <= 16).length} total={scores.length} />
                        <DistributionChip color={cellColor(20)} label="Intolerável" count={scores.filter(s => s.risk_level > 16).length} total={scores.length} />
                    </div>
                </section>
            )}

            {/* Heatmap unidade × dimensão */}
            <section className="mt-10">
                <h2 className="font-display text-lg font-semibold text-foreground">
                    Mapa de calor — Unidade × Dimensão
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    Cores representam o nível de risco (P×S). Passe o mouse sobre uma célula para detalhes.
                </p>
                {isLoading ? (
                    <LoadingShimmer rows={6} className="mt-4" />
                ) : scoredUnits.length === 0 || dimensions.length === 0 ? (
                    <div className="mt-4">
                        <EmptyState
                            icon={BarChart3}
                            title="Sem dados de risco para o ciclo selecionado"
                            body="Após coletar ≥ 5 respostas por recorte e calcular o risco, o mapa de calor será exibido aqui."
                            cta={{ to: "/risk", label: "Ir para Matriz de risco" }}
                        />
                    </div>
                ) : (
                    <HeatmapGrid scores={scores ?? []} units={scoredUnits} dimensions={dimensions} />
                )}
            </section>

            {/* Risk inventory table */}
            <section className="mt-10">
                <h2 className="font-display text-lg font-semibold text-foreground">
                    Inventário de riscos
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    Todos os registros de risco do ciclo selecionado, ordenados por gravidade.
                </p>
                {isLoading ? (
                    <LoadingShimmer rows={5} className="mt-4" />
                ) : !scores || scores.length === 0 ? (
                    <div className="mt-4">
                        <EmptyState
                            icon={AlertTriangle}
                            title="Inventário vazio"
                            body="Calcule o risco na Matriz 5×5 para popular o inventário."
                            cta={{ to: "/risk", label: "Calcular risco" }}
                        />
                    </div>
                ) : (
                    <RiskInventoryTable scores={scores} unitMap={unitMap} />
                )}
            </section>

            {/* Dimension summary bars */}
            <section className="mt-10">
                <h2 className="font-display text-lg font-semibold text-foreground">
                    Resumo por dimensão
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    Média consolidada dos scores por dimensão (maior = situação mais favorável).
                </p>
                {isLoading ? (
                    <LoadingShimmer rows={4} className="mt-4" />
                ) : !scores || scores.length === 0 ? null : (
                    <DimensionBars scores={scores} />
                )}
            </section>

            {/* Action coverage — dimensions with/without action items */}
            {scores && scores.length > 0 && (
                <section className="mt-10">
                    <h2 className="font-display text-lg font-semibold text-foreground">
                        Cobertura do plano de ação
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Dimensões com risco ≥ Moderado que já possuem ação cadastrada vs. lacunas sem ação.
                    </p>
                    <ActionCoverage scores={scores} actionItems={actionItems ?? []} />
                </section>
            )}

            {/* Quick actions footer */}
            {scores && scores.length > 0 && (
                <section className="mt-10 rounded-2xl border border-border bg-gradient-to-br from-primary/5 to-card p-6 shadow-soft">
                    <h3 className="text-xs font-semibold uppercase tracking-widest text-primary">
                        Próximos passos
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Ações recomendadas com base nos dados do cockpit.
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <QuickAction to="/executive" label="Executivo 180°" hint="Heatmap detalhado + evolução temporal" />
                        <QuickAction to="/actions" label="Plano de ação" hint="Cadastrar controles por dimensão" />
                        <QuickAction to="/controls" label="Controles NR-1" hint="Marcar controles implantados" />
                        <QuickAction to="/documents" label="Documentos" hint="Gerar DRPS, PGR e relatórios" />
                    </div>
                </section>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// HeatmapGrid — unidade (rows) × dimensão (cols) com cor = nível de risco
// ─────────────────────────────────────────────────────────────────────────────

function HeatmapGrid({
    scores,
    units,
    dimensions,
}: {
    scores: RiskScore[];
    units: { id: string; name: string }[];
    dimensions: string[];
}) {
    // Lookup: unit_id+dimension → score
    const lookup = useMemo(() => {
        const m = new Map<string, RiskScore>();
        scores.forEach((s) => {
            if (s.unit_id) m.set(`${s.unit_id}::${s.dimension}`, s);
        });
        return m;
    }, [scores]);

    return (
        <div className="mt-4 overflow-x-auto">
            <div className="min-w-[800px] rounded-2xl border border-border bg-card p-5 shadow-soft">
                {/* Header row */}
                <div
                    className="grid gap-1 text-[10px]"
                    style={{ gridTemplateColumns: `180px repeat(${dimensions.length}, minmax(60px, 1fr))` }}
                >
                    <div className="font-semibold text-muted-foreground p-1">Unidade</div>
                    {dimensions.map((d) => (
                        <div key={d} className="text-center font-semibold text-muted-foreground p-1 truncate" title={prettyDimension(d)}>
                            {abbreviateDimension(d)}
                        </div>
                    ))}
                </div>

                {/* Data rows */}
                {units.map((unit) => (
                    <div
                        key={unit.id}
                        className="grid gap-1 mt-1"
                        style={{ gridTemplateColumns: `180px repeat(${dimensions.length}, minmax(60px, 1fr))` }}
                    >
                        <div className="flex items-center text-xs font-medium text-foreground p-1 truncate" title={unit.name}>
                            {unit.name}
                        </div>
                        {dimensions.map((dim) => {
                            const score = lookup.get(`${unit.id}::${dim}`);
                            if (!score) {
                                return (
                                    <div
                                        key={dim}
                                        className="rounded-lg bg-muted/30 p-1 text-center text-[10px] text-muted-foreground flex items-center justify-center min-h-[36px]"
                                        title="Sem dados"
                                    >
                                        —
                                    </div>
                                );
                            }
                            return (
                                <div
                                    key={dim}
                                    className="rounded-lg p-1 text-center min-h-[36px] flex flex-col items-center justify-center cursor-default transition hover:ring-2 hover:ring-foreground/20"
                                    style={{
                                        background: cellColor(score.risk_level),
                                        color: score.risk_level >= 12 ? "white" : "var(--foreground)",
                                    }}
                                    title={`${prettyDimension(dim)}\nNível: ${score.risk_level} (${riskLabel(score.risk_level)})\nP=${score.probability} × S=${score.severity}\nScore médio: ${score.mean_score.toFixed(1)}\nn=${score.n_responses}`}
                                >
                                    <span className="font-display text-xs font-bold">{score.risk_level}</span>
                                    <span className="text-[8px] opacity-80">{score.mean_score.toFixed(0)}</span>
                                </div>
                            );
                        })}
                    </div>
                ))}

                {/* Legend */}
                <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                    <LegendItem color={cellColor(2)} label="Trivial 1–4" />
                    <LegendItem color={cellColor(6)} label="Tolerável 5–8" />
                    <LegendItem color={cellColor(10)} label="Moderado 9–12" />
                    <LegendItem color={cellColor(15)} label="Substancial 13–16" />
                    <LegendItem color={cellColor(20)} label="Intolerável 17–25" />
                </div>
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// RiskInventoryTable
// ─────────────────────────────────────────────────────────────────────────────

function RiskInventoryTable({
    scores,
    unitMap,
}: {
    scores: RiskScore[];
    unitMap: Map<string, string>;
}) {
    const [sortBy, setSortBy] = useState<"risk" | "score" | "dimension">("risk");
    const sorted = useMemo(() => {
        const s = [...scores];
        if (sortBy === "risk") s.sort((a, b) => b.risk_level - a.risk_level);
        else if (sortBy === "score") s.sort((a, b) => a.mean_score - b.mean_score);
        else s.sort((a, b) => a.dimension.localeCompare(b.dimension));
        return s;
    }, [scores, sortBy]);

    return (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card shadow-soft">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="px-4 py-3 font-semibold">
                            <button onClick={() => setSortBy("dimension")} className="hover:text-foreground transition">
                                Dimensão {sortBy === "dimension" && "▲"}
                            </button>
                        </th>
                        <th className="px-4 py-3 font-semibold">Unidade</th>
                        <th className="px-4 py-3 font-semibold text-center">
                            <button onClick={() => setSortBy("score")} className="hover:text-foreground transition">
                                Score {sortBy === "score" && "▲"}
                            </button>
                        </th>
                        <th className="px-4 py-3 font-semibold text-center">P</th>
                        <th className="px-4 py-3 font-semibold text-center">S</th>
                        <th className="px-4 py-3 font-semibold text-center">
                            <button onClick={() => setSortBy("risk")} className="hover:text-foreground transition">
                                Nível {sortBy === "risk" && "▼"}
                            </button>
                        </th>
                        <th className="px-4 py-3 font-semibold text-center">n</th>
                        <th className="px-4 py-3 font-semibold">Classificação</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {sorted.slice(0, 50).map((s) => (
                        <tr key={s.id} className="hover:bg-surface-1 transition">
                            <td className="px-4 py-3 font-medium text-foreground">{prettyDimension(s.dimension)}</td>
                            <td className="px-4 py-3 text-muted-foreground">
                                {s.unit_id ? unitMap.get(s.unit_id) ?? "—" : "Global"}
                            </td>
                            <td className="px-4 py-3 text-center font-display">{s.mean_score.toFixed(1)}</td>
                            <td className="px-4 py-3 text-center">{s.probability}</td>
                            <td className="px-4 py-3 text-center">{s.severity}</td>
                            <td className="px-4 py-3 text-center">
                                <RiskChip level={s.risk_level} />
                            </td>
                            <td className="px-4 py-3 text-center text-muted-foreground">{s.n_responses}</td>
                            <td className="px-4 py-3">
                                <span
                                    className="text-xs font-semibold"
                                    style={{ color: riskTextColor(s.risk_level) }}
                                >
                                    {riskLabel(s.risk_level)}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {sorted.length > 50 && (
                <p className="px-4 py-3 text-xs text-muted-foreground border-t border-border">
                    Exibindo 50 de {sorted.length} registros.
                </p>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// DimensionBars — horizontal bar chart por dimensão
// ─────────────────────────────────────────────────────────────────────────────

function DimensionBars({ scores }: { scores: RiskScore[] }) {
    const dims = useMemo(() => {
        const grouped = new Map<string, number[]>();
        scores.forEach((s) => {
            const arr = grouped.get(s.dimension) ?? [];
            arr.push(s.mean_score);
            grouped.set(s.dimension, arr);
        });
        const result = [...grouped.entries()].map(([key, vals]) => ({
            key,
            avg: vals.reduce((sum, v) => sum + v, 0) / vals.length,
            count: vals.length,
        }));
        result.sort((a, b) => a.avg - b.avg); // pior primeiro
        return result;
    }, [scores]);

    return (
        <ul className="mt-4 space-y-2">
            {dims.map((d) => {
                const tone =
                    d.avg >= 67
                        ? "bg-success"
                        : d.avg >= 50
                            ? "bg-primary"
                            : d.avg >= 34
                                ? "bg-warning"
                                : "bg-destructive";
                return (
                    <li key={d.key} className="rounded-xl bg-surface-1 p-3">
                        <div className="flex items-baseline justify-between gap-3">
                            <p className="text-sm font-medium text-foreground">{prettyDimension(d.key)}</p>
                            <span className="font-display text-sm font-semibold text-foreground">
                                {d.avg.toFixed(1)}
                            </span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary">
                            <div
                                className={`h-full ${tone} transition-all`}
                                style={{ width: `${Math.max(2, d.avg)}%` }}
                            />
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            {d.count} registro(s) · {d.avg >= 67 ? "Favorável" : d.avg >= 50 ? "Intermediário" : d.avg >= 34 ? "Atenção" : "Crítico"}
                        </p>
                    </li>
                );
            })}
        </ul>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// QuickAction — card de atalho para próximos passos
// ─────────────────────────────────────────────────────────────────────────────

function QuickAction({ to, label, hint }: { to: string; label: string; hint: string }) {
    return (
        <Link
            to={to}
            className="group flex items-start gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:shadow-soft"
        >
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary/20">
                <ArrowRight className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-[11px] text-muted-foreground">{hint}</p>
            </div>
        </Link>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// ActionCoverage — mostra quais dimensões de risco têm ação e quais não
// ─────────────────────────────────────────────────────────────────────────────

function ActionCoverage({
    scores,
    actionItems,
}: {
    scores: RiskScore[];
    actionItems: { id: string; dimension: string; status: string; title: string }[];
}) {
    const coverage = useMemo(() => {
        // Dimensions with risk >= Moderate (level > 8)
        const riskyDims = new Map<string, number>();
        scores.forEach((s) => {
            if (s.risk_level > 8) {
                const curr = riskyDims.get(s.dimension) ?? 0;
                riskyDims.set(s.dimension, Math.max(curr, s.risk_level));
            }
        });

        // Dimensions that have at least one action item
        const coveredDims = new Set(actionItems.map((a) => a.dimension));

        const covered: { dim: string; maxRisk: number; actions: number }[] = [];
        const gaps: { dim: string; maxRisk: number }[] = [];

        for (const [dim, maxRisk] of riskyDims) {
            const dimActions = actionItems.filter((a) => a.dimension === dim);
            if (dimActions.length > 0) {
                covered.push({ dim, maxRisk, actions: dimActions.length });
            } else {
                gaps.push({ dim, maxRisk });
            }
        }
        covered.sort((a, b) => b.maxRisk - a.maxRisk);
        gaps.sort((a, b) => b.maxRisk - a.maxRisk);

        return { covered, gaps, total: riskyDims.size };
    }, [scores, actionItems]);

    if (coverage.total === 0) {
        return (
            <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhuma dimensão com risco ≥ Moderado neste ciclo.
            </p>
        );
    }

    const pct = coverage.total > 0 ? Math.round((coverage.covered.length / coverage.total) * 100) : 0;

    return (
        <div className="mt-4 space-y-4">
            {/* Summary bar */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-foreground">
                            {coverage.covered.length}/{coverage.total} dimensões cobertas
                        </p>
                        <p className="text-xs text-muted-foreground">
                            {coverage.gaps.length > 0
                                ? `${coverage.gaps.length} dimensão(ões) sem ação cadastrada`
                                : "Todas as dimensões críticas têm ações"}
                        </p>
                    </div>
                    <div className="text-right">
                        <span className={`font-display text-2xl font-bold ${pct >= 80 ? "text-success" : pct >= 50 ? "text-warning" : "text-destructive"}`}>
                            {pct}%
                        </span>
                    </div>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                    <div
                        className={`h-full transition-all ${pct >= 80 ? "bg-success" : pct >= 50 ? "bg-warning" : "bg-destructive"}`}
                        style={{ width: `${pct}%` }}
                    />
                </div>
            </div>

            {/* Gaps — dimensions without actions */}
            {coverage.gaps.length > 0 && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
                    <p className="text-xs font-semibold uppercase tracking-widest text-destructive">
                        Lacunas — sem ação cadastrada
                    </p>
                    <ul className="mt-2 space-y-1.5">
                        {coverage.gaps.map((g) => (
                            <li key={g.dim} className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-foreground">
                                    {prettyDimension(g.dim)}
                                </span>
                                <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                                    style={{ background: cellColor(g.maxRisk) }}
                                >
                                    Risco {g.maxRisk}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <Link
                        to="/actions"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground transition hover:opacity-90"
                    >
                        Criar ações <ArrowRight className="h-3 w-3" />
                    </Link>
                </div>
            )}

            {/* Covered — dimensions with actions */}
            {coverage.covered.length > 0 && (
                <div className="rounded-xl border border-success/30 bg-success/5 p-4">
                    <p className="text-xs font-semibold uppercase tracking-widest text-success">
                        Cobertas
                    </p>
                    <ul className="mt-2 space-y-1.5">
                        {coverage.covered.map((c) => (
                            <li key={c.dim} className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-foreground">
                                    {prettyDimension(c.dim)}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {c.actions} ação(ões)
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function cellColor(lvl: number) {
    if (lvl <= 4) return "color-mix(in oklab, var(--brand-green) 25%, white)";
    if (lvl <= 8) return "color-mix(in oklab, var(--brand-sun) 35%, white)";
    if (lvl <= 12) return "color-mix(in oklab, var(--brand-orange) 55%, white)";
    if (lvl <= 16) return "color-mix(in oklab, var(--brand-pink) 70%, white)";
    return "color-mix(in oklab, var(--destructive) 85%, black)";
}

function riskTextColor(lvl: number) {
    if (lvl <= 4) return "var(--brand-green)";
    if (lvl <= 8) return "var(--brand-sun)";
    if (lvl <= 12) return "var(--brand-orange)";
    if (lvl <= 16) return "var(--brand-pink)";
    return "var(--destructive)";
}

function riskLabel(level: number) {
    if (level <= 4) return "Trivial";
    if (level <= 8) return "Tolerável";
    if (level <= 12) return "Moderado";
    if (level <= 16) return "Substancial";
    return "Intolerável";
}

function RiskChip({ level }: { level: number }) {
    return (
        <span
            className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
            style={{ background: cellColor(level) }}
        >
            {level}
        </span>
    );
}

function LegendItem({ color, label }: { color: string; label: string }) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-5 rounded" style={{ background: color }} />
            {label}
        </span>
    );
}

function prettyDimension(k: string) {
    return k.replace(/_/g, " ").replace(/\b\w/g, (s) => s.toUpperCase());
}

function abbreviateDimension(k: string) {
    const parts = k.split("_");
    if (parts.length <= 2) return prettyDimension(k);
    // Take first 2 words abbreviated
    return parts
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1, 4))
        .join(" ");
}

// ─────────────────────────────────────────────────────────────────────────────
// DistributionChip — visual de proporção por faixa
// ─────────────────────────────────────────────────────────────────────────────

function DistributionChip({
    color,
    label,
    count,
    total,
}: {
    color: string;
    label: string;
    count: number;
    total: number;
}) {
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 min-w-[140px]">
            <span className="h-8 w-2 rounded-full" style={{ background: color }} />
            <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground">{label}</p>
                <p className="text-[11px] text-muted-foreground">
                    {count} ({pct}%)
                </p>
            </div>
            <div
                className="h-6 w-6 rounded-full grid place-items-center text-[9px] font-bold text-white"
                style={{ background: color }}
            >
                {count}
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV Export
// ─────────────────────────────────────────────────────────────────────────────

function exportCockpitCsv(
    scores: RiskScore[],
    units: { id: string; name: string }[],
    dimensions: string[],
    unitMap: Map<string, string>,
) {
    if (!scores.length) return;
    const header = [
        "Dimensão",
        "Unidade",
        "Score Médio",
        "Probabilidade",
        "Severidade",
        "Nível de Risco",
        "Classificação",
        "n Respostas",
    ].join(",");

    const lines = scores.map((s) => {
        const unitName = s.unit_id ? (unitMap.get(s.unit_id) ?? "—") : "Global";
        return [
            JSON.stringify(prettyDimension(s.dimension)),
            JSON.stringify(unitName),
            s.mean_score.toFixed(1),
            String(s.probability),
            String(s.severity),
            String(s.risk_level),
            JSON.stringify(riskLabel(s.risk_level)),
            String(s.n_responses),
        ].join(",");
    });

    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cockpit-nr1-inventario-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}
