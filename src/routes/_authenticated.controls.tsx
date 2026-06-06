import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  CONTROL_CATEGORIES,
  type CatalogControl,
  type OrgControl,
  type Divergence,
  type ControlCategoryKey,
} from "@/lib/controls";
import {
  Check,
  Plus,
  ShieldCheck,
  AlertTriangle,
  X,
  Layers,
  Search,
  Sparkles,
  TrendingUp,
  ArrowRight,
  CheckCheck,
  Eraser,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/controls")({
  head: () => ({ meta: [{ title: "Controles NR-1 · Implantados" }] }),
  component: ControlsPage,
});

// Tonal classes per category for visual rhythm (still using design tokens).
const TONE: Record<string, { ring: string; chip: string; dot: string }> = {
  primary:   { ring: "ring-primary/30",     chip: "bg-primary/10 text-primary",         dot: "bg-primary" },
  info:      { ring: "ring-info/30",        chip: "bg-info/10 text-info",               dot: "bg-info" },
  success:   { ring: "ring-success/30",     chip: "bg-success/10 text-success",         dot: "bg-success" },
  warning:   { ring: "ring-warning/30",     chip: "bg-warning/15 text-warning",         dot: "bg-warning" },
  secondary: { ring: "ring-secondary",      chip: "bg-secondary text-foreground",       dot: "bg-foreground/60" },
  muted:     { ring: "ring-border",         chip: "bg-muted text-muted-foreground",     dot: "bg-muted-foreground" },
};

function ControlsPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<ControlCategoryKey | "all">("all");

  const catalog = useQuery({
    queryKey: ["control_catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("control_catalog")
        .select("*")
        .order("sort_order");
      if (error) throw error;
      return data as CatalogControl[];
    },
  });

  const adopted = useQuery({
    queryKey: ["org_controls"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("org_controls")
        .select("id, control_key, custom_label, custom_dimensions, notes, adopted_at")
        .order("adopted_at", { ascending: false });
      if (error) throw error;
      return data as OrgControl[];
    },
  });

  const divergences = useQuery({
    queryKey: ["control_divergences"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("compute_control_divergences", {
        _org: undefined as unknown as string,
      });
      if (error) throw error;
      return (data ?? []) as Divergence[];
    },
  });

  const adoptedKeys = useMemo(
    () => new Set((adopted.data ?? []).filter((c) => c.control_key).map((c) => c.control_key as string)),
    [adopted.data],
  );

  async function getOrg() {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: profile } = await supabase
      .from("profiles").select("organization_id").eq("id", user!.id).maybeSingle();
    if (!profile?.organization_id) throw new Error("Sua conta não está vinculada a uma organização.");
    return { orgId: profile.organization_id as string, userId: user!.id };
  }

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["org_controls"] });
    qc.invalidateQueries({ queryKey: ["control_divergences"] });
  };

  const toggle = useMutation({
    mutationFn: async (control: CatalogControl) => {
      const { orgId, userId } = await getOrg();
      const existing = (adopted.data ?? []).find((c) => c.control_key === control.key);
      if (existing) {
        const { error } = await supabase.from("org_controls").delete().eq("id", existing.id);
        if (error) throw error;
        return { added: false, title: control.title };
      }
      const { error } = await supabase.from("org_controls").insert({
        organization_id: orgId,
        control_key: control.key,
        custom_dimensions: control.dimensions,
        created_by: userId,
      });
      if (error) throw error;
      return { added: true, title: control.title };
    },
    onSuccess: (r) => {
      invalidateAll();
      toast.success(r.added ? `Controle adotado: ${r.title}` : `Controle removido: ${r.title}`);
    },
    onError: (e: Error) => toast.error(e.message ?? "Falha ao atualizar controle"),
  });

  const bulkSet = useMutation({
    mutationFn: async ({ controls, adopt }: { controls: CatalogControl[]; adopt: boolean }) => {
      const { orgId, userId } = await getOrg();
      if (adopt) {
        const missing = controls.filter((c) => !adoptedKeys.has(c.key));
        if (!missing.length) return { count: 0, adopt };
        const { error } = await supabase.from("org_controls").insert(
          missing.map((c) => ({
            organization_id: orgId,
            control_key: c.key,
            custom_dimensions: c.dimensions,
            created_by: userId,
          })),
        );
        if (error) throw error;
        return { count: missing.length, adopt };
      }
      const keys = controls.map((c) => c.key);
      const { error } = await supabase.from("org_controls").delete().in("control_key", keys);
      if (error) throw error;
      return { count: keys.length, adopt };
    },
    onSuccess: (r) => {
      invalidateAll();
      toast.success(r.adopt ? `${r.count} controle(s) adotado(s)` : `${r.count} controle(s) removido(s)`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addCustom = useMutation({
    mutationFn: async (payload: { label: string; dimensions: string[] }) => {
      const { orgId, userId } = await getOrg();
      const { error } = await supabase.from("org_controls").insert({
        organization_id: orgId,
        custom_label: payload.label,
        custom_dimensions: payload.dimensions,
        created_by: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => { invalidateAll(); toast.success("Controle personalizado adicionado"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeOne = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("org_controls").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidateAll(); toast.success("Removido"); },
  });

  // Group + filter
  const grouped = useMemo(() => {
    const map = new Map<ControlCategoryKey, CatalogControl[]>();
    (catalog.data ?? []).forEach((c) => {
      const arr = map.get(c.category as ControlCategoryKey) ?? [];
      arr.push(c);
      map.set(c.category as ControlCategoryKey, arr);
    });
    return map;
  }, [catalog.data]);

  const q = query.trim().toLowerCase();
  const matches = (c: CatalogControl) =>
    !q ||
    c.title.toLowerCase().includes(q) ||
    (c.description ?? "").toLowerCase().includes(q) ||
    c.dimensions.some((d) => d.toLowerCase().includes(q));

  // Coverage: distinct dimensions protected
  const coverage = useMemo(() => {
    const total = new Set<string>();
    const covered = new Set<string>();
    (catalog.data ?? []).forEach((c) => c.dimensions.forEach((d) => total.add(d)));
    (adopted.data ?? []).forEach((oc) => {
      const dims = oc.control_key
        ? (catalog.data ?? []).find((c) => c.key === oc.control_key)?.dimensions ?? []
        : oc.custom_dimensions ?? [];
      dims.forEach((d) => covered.add(d));
    });
    return { total: total.size, covered: covered.size };
  }, [catalog.data, adopted.data]);

  const customAdopted = (adopted.data ?? []).filter((c) => !c.control_key);
  const totalAdopted = (adopted.data ?? []).length;
  const totalCatalog = (catalog.data ?? []).length;
  const adoptionPct = totalCatalog ? Math.round((adoptedKeys.size / totalCatalog) * 100) : 0;
  const coveragePct = coverage.total ? Math.round((coverage.covered / coverage.total) * 100) : 0;

  return (
    <div className="px-6 py-10 sm:px-10">
      {/* HERO */}
      <header className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-card via-card to-primary/5 p-6 shadow-soft sm:p-8">
        <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
              <Sparkles className="h-3 w-3" /> NR-1 · Risco bruto → controles → residual
            </p>
            <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Controles Implantados
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Mapeie os controles psicossociais já existentes. A plataforma cruza com o último ciclo fechado e
              destaca <span className="font-semibold text-foreground">divergências de eficácia</span> — sinal
              objetivo para auditoria e revisão de processos.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <KPI icon={<Layers className="h-4 w-4" />} label="Adotados" value={totalAdopted} hint={`${adoptionPct}% do catálogo`} />
            <KPI icon={<TrendingUp className="h-4 w-4" />} label="Cobertura" value={`${coveragePct}%`} hint={`${coverage.covered}/${coverage.total} dimensões`} />
            <KPI icon={<AlertTriangle className="h-4 w-4" />} label="Alertas" value={divergences.data?.length ?? 0} hint="eficácia" tone={divergences.data?.length ? "destructive" : "success"} />
          </div>
        </div>

        {/* Search + chips */}
        <div className="relative mt-6 flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar controle, descrição ou dimensão…"
              className="w-full rounded-full border border-border bg-background py-2.5 pl-10 pr-10 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <CatChip active={activeCat === "all"} onClick={() => setActiveCat("all")} label="Todas" count={totalCatalog} />
            {CONTROL_CATEGORIES.map((cat) => (
              <CatChip
                key={cat.key}
                active={activeCat === cat.key}
                onClick={() => setActiveCat(cat.key)}
                label={cat.label}
                count={(grouped.get(cat.key) ?? []).length}
                tone={cat.tone}
              />
            ))}
          </div>
        </div>
      </header>

      <DivergencePanel divergences={divergences.data ?? []} loading={divergences.isLoading} />

      {catalog.isLoading ? (
        <SkeletonGrid />
      ) : (
        <div className="mt-8 space-y-6">
          {CONTROL_CATEGORIES.map((cat) => {
            if (activeCat !== "all" && activeCat !== cat.key) return null;
            const all = grouped.get(cat.key) ?? [];
            const items = all.filter(matches);
            if (!items.length) return null;
            const adoptedCount = all.filter((i) => adoptedKeys.has(i.key)).length;
            const pct = all.length ? Math.round((adoptedCount / all.length) * 100) : 0;
            const tone = TONE[cat.tone] ?? TONE.muted;

            return (
              <section
                key={cat.key}
                className={`rounded-3xl border border-border bg-card p-6 shadow-soft ring-1 ${tone.ring}`}
              >
                <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${tone.dot}`} aria-hidden />
                    <div>
                      <h2 className="font-display text-lg font-semibold text-foreground">{cat.label}</h2>
                      <p className="text-xs text-muted-foreground">{cat.hint}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="hidden min-w-40 sm:block">
                      <div className="mb-1 flex items-baseline justify-between text-[10px] uppercase tracking-widest text-muted-foreground">
                        <span>Adoção</span>
                        <span className="font-semibold text-foreground">{adoptedCount}/{all.length}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className={`h-full ${tone.dot} transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => bulkSet.mutate({ controls: all, adopt: true })}
                        disabled={bulkSet.isPending || adoptedCount === all.length}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-foreground transition hover:bg-secondary disabled:opacity-40"
                        title="Adotar todos desta categoria"
                      >
                        <CheckCheck className="h-3 w-3" /> Tudo
                      </button>
                      <button
                        onClick={() => bulkSet.mutate({ controls: all, adopt: false })}
                        disabled={bulkSet.isPending || adoptedCount === 0}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:bg-secondary disabled:opacity-40"
                        title="Remover todos desta categoria"
                      >
                        <Eraser className="h-3 w-3" /> Limpar
                      </button>
                    </div>
                  </div>
                </header>

                <div className="grid gap-3 sm:grid-cols-2">
                  {items.map((c) => {
                    const active = adoptedKeys.has(c.key);
                    return (
                      <button
                        key={c.id}
                        onClick={() => toggle.mutate(c)}
                        disabled={toggle.isPending}
                        aria-pressed={active}
                        className={`group relative flex items-start gap-3 overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200 ${
                          active
                            ? "border-primary bg-primary/5 shadow-soft"
                            : "border-border bg-background hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-soft"
                        }`}
                      >
                        {active && (
                          <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-primary to-primary/40" aria-hidden />
                        )}
                        <span
                          className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-transparent group-hover:border-primary/40"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-sm font-semibold leading-snug text-foreground">
                            {highlight(c.title, q)}
                          </p>
                          {c.description && (
                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                              {highlight(c.description, q)}
                            </p>
                          )}
                          {c.dimensions.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {c.dimensions.slice(0, 4).map((d) => (
                                <span
                                  key={d}
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tone.chip}`}
                                >
                                  {d.replace(/_/g, " ")}
                                </span>
                              ))}
                              {c.dimensions.length > 4 && (
                                <span className="text-[10px] text-muted-foreground">+{c.dimensions.length - 4}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Empty state when no search results */}
          {q && CONTROL_CATEGORIES.every((cat) => !(grouped.get(cat.key) ?? []).some(matches)) && (
            <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
              <Search className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 font-display text-base font-semibold text-foreground">Nada encontrado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tente outro termo ou crie um controle personalizado abaixo.
              </p>
            </div>
          )}

          <CustomControlsSection
            items={customAdopted}
            onAdd={(p) => addCustom.mutate(p)}
            onRemove={(id) => removeOne.mutate(id)}
            busy={addCustom.isPending}
            dimensionPool={Array.from(
              new Set((catalog.data ?? []).flatMap((c) => c.dimensions)),
            ).sort()}
          />
        </div>
      )}
    </div>
  );
}

/* ---------- Pieces ---------- */

function KPI({
  icon, label, value, hint, tone,
}: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string; tone?: "destructive" | "success" }) {
  const toneCls =
    tone === "destructive" ? "text-destructive" :
    tone === "success" ? "text-success" : "text-foreground";
  return (
    <div className="rounded-2xl border border-border bg-card/80 px-3 py-2.5 shadow-soft backdrop-blur">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </div>
      <p className={`mt-1 font-display text-xl font-semibold ${toneCls}`}>{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function CatChip({
  active, onClick, label, count, tone,
}: { active: boolean; onClick: () => void; label: string; count: number; tone?: string }) {
  const t = tone ? TONE[tone] : null;
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
        active
          ? "border-primary bg-primary text-primary-foreground shadow-soft"
          : "border-border bg-card text-foreground hover:border-primary/40"
      }`}
    >
      {t && !active && <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} aria-hidden />}
      {label}
      <span className={`ml-0.5 rounded-full px-1.5 text-[10px] ${active ? "bg-primary-foreground/20" : "bg-secondary text-muted-foreground"}`}>
        {count}
      </span>
    </button>
  );
}

function highlight(text: string, q: string) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-primary/20 px-0.5 text-foreground">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

function SkeletonGrid() {
  return (
    <div className="mt-8 space-y-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-40 animate-pulse rounded-3xl border border-border bg-card/60" />
      ))}
    </div>
  );
}

function DivergencePanel({ divergences, loading }: { divergences: Divergence[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="mt-6 h-20 animate-pulse rounded-2xl border border-border bg-card/60" />
    );
  }
  if (divergences.length === 0) {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-success/30 bg-success/5 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-success" />
        <div className="text-sm">
          <p className="font-semibold text-success">Sem divergências detectadas</p>
          <p className="text-muted-foreground">
            Nenhum controle declarado conflita com risco crítico no último ciclo fechado.
          </p>
        </div>
      </div>
    );
  }

  const grouped = new Map<string, Divergence[]>();
  divergences.forEach((d) => {
    const arr = grouped.get(d.control_label) ?? [];
    arr.push(d);
    grouped.set(d.control_label, arr);
  });

  return (
    <section className="mt-6 overflow-hidden rounded-3xl border border-destructive/40 bg-gradient-to-br from-destructive/5 to-destructive/0 p-5 shadow-soft">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-destructive/15 text-destructive">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold text-destructive">
              Alertas de Eficácia ({divergences.length})
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Controle declarado + dimensão correlata em risco crítico ⇒ revisar implementação, comunicação e adesão.
            </p>
          </div>
        </div>
        <Link
          to="/actions"
          className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-[11px] font-semibold text-destructive-foreground shadow-soft transition hover:opacity-90"
        >
          Abrir Plano de Ação <ArrowRight className="h-3 w-3" />
        </Link>
      </header>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {Array.from(grouped.entries()).map(([label, list]) => (
          <li key={label} className="rounded-xl border border-border bg-background p-3">
            <p className="font-display text-sm font-semibold text-foreground">{label}</p>
            <p className="text-[11px] text-muted-foreground">Ciclo: {list[0].cycle_name}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {list.map((d, i) => (
                <span key={i} className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                  {d.dimension.replace(/_/g, " ")} · escore {Number(d.mean_score).toFixed(0)}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CustomControlsSection({
  items, onAdd, onRemove, busy, dimensionPool,
}: {
  items: OrgControl[];
  onAdd: (p: { label: string; dimensions: string[] }) => void;
  onRemove: (id: string) => void;
  busy: boolean;
  dimensionPool: string[];
}) {
  const [label, setLabel] = useState("");
  const [dims, setDims] = useState<string[]>([]);

  const toggle = (d: string) =>
    setDims((curr) => (curr.includes(d) ? curr.filter((x) => x !== d) : [...curr, d]));

  return (
    <section className="rounded-3xl border border-dashed border-primary/30 bg-gradient-to-br from-primary/5 to-card p-6 shadow-soft">
      <header className="flex items-start gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Plus className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">Controle personalizado</h2>
          <p className="text-xs text-muted-foreground">
            Iniciativa específica da sua organização fora do catálogo padrão. Selecione as dimensões COPSOQ mitigadas.
          </p>
        </div>
      </header>

      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          onAdd({ label: label.trim(), dimensions: dims });
          setLabel(""); setDims([]);
        }}
      >
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          required
          placeholder="Ex.: Programa Cuidar — voluntariado interno"
          className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
        />

        {dimensionPool.length > 0 && (
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
              Dimensões mitigadas {dims.length > 0 && <span className="text-primary">· {dims.length} selecionada(s)</span>}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {dimensionPool.map((d) => {
                const on = dims.includes(d);
                return (
                  <button
                    type="button"
                    key={d}
                    onClick={() => toggle(d)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {d.replace(/_/g, " ")}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || !label.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" /> Adicionar controle
          </button>
        </div>
      </form>

      {items.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-[10px] uppercase tracking-widest text-muted-foreground">
            Personalizados ativos · {items.length}
          </p>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
            {items.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-foreground">{c.custom_label}</p>
                  {c.custom_dimensions.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {c.custom_dimensions.map((d) => (
                        <span key={d} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                          {d.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => onRemove(c.id)}
                  className="rounded-full border border-border p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                  aria-label="Remover"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
