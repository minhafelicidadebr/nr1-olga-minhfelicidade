import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CONTROL_CATEGORIES, type CatalogControl, type OrgControl, type Divergence, type ControlCategoryKey } from "@/lib/controls";
import { Check, Plus, ShieldCheck, AlertTriangle, X, Layers } from "lucide-react";

export const Route = createFileRoute("/_authenticated/controls")({
  head: () => ({ meta: [{ title: "Controles Implantados · NR-1" }] }),
  component: ControlsPage,
});

function ControlsPage() {
  const qc = useQueryClient();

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
      const { data, error } = await supabase.rpc("compute_control_divergences", { _org: undefined as unknown as string });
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

  const toggle = useMutation({
    mutationFn: async (control: CatalogControl) => {
      const { orgId, userId } = await getOrg();
      const existing = (adopted.data ?? []).find((c) => c.control_key === control.key);
      if (existing) {
        const { error } = await supabase.from("org_controls").delete().eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("org_controls").insert({
          organization_id: orgId,
          control_key: control.key,
          custom_dimensions: control.dimensions,
          created_by: userId,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org_controls"] });
      qc.invalidateQueries({ queryKey: ["control_divergences"] });
    },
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org_controls"] });
      qc.invalidateQueries({ queryKey: ["control_divergences"] });
    },
  });

  const removeOne = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("org_controls").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org_controls"] });
      qc.invalidateQueries({ queryKey: ["control_divergences"] });
    },
  });

  const grouped = useMemo(() => {
    const map = new Map<ControlCategoryKey, CatalogControl[]>();
    (catalog.data ?? []).forEach((c) => {
      const arr = map.get(c.category as ControlCategoryKey) ?? [];
      arr.push(c);
      map.set(c.category as ControlCategoryKey, arr);
    });
    return map;
  }, [catalog.data]);

  const customAdopted = (adopted.data ?? []).filter((c) => !c.control_key);
  const totalAdopted = (adopted.data ?? []).length;

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">NR-1 · Risco bruto → controles → residual</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Controles Implantados
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Declare quais controles psicossociais já existem na organização. O sistema cruza com o último
            ciclo fechado e sinaliza divergências — controle declarado + risco vermelho persistente = revisar eficácia.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-soft">
          <Layers className="h-5 w-5 text-primary" />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Controles ativos</p>
            <p className="font-display text-2xl font-semibold text-foreground">{totalAdopted}</p>
          </div>
        </div>
      </header>

      <DivergencePanel divergences={divergences.data ?? []} loading={divergences.isLoading} />

      {catalog.isLoading ? (
        <p className="mt-10 text-sm text-muted-foreground">Carregando catálogo…</p>
      ) : (
        <div className="mt-10 space-y-8">
          {CONTROL_CATEGORIES.map((cat) => {
            const items = grouped.get(cat.key) ?? [];
            if (!items.length) return null;
            return (
              <section key={cat.key} className="rounded-3xl border border-border bg-card p-6 shadow-soft">
                <header className="mb-4 flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-foreground">{cat.label}</h2>
                    <p className="text-xs text-muted-foreground">{cat.hint}</p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {items.filter((i) => adoptedKeys.has(i.key)).length}/{items.length} adotados
                  </span>
                </header>
                <div className="grid gap-3 sm:grid-cols-2">
                  {items.map((c) => {
                    const active = adoptedKeys.has(c.key);
                    return (
                      <button
                        key={c.id}
                        onClick={() => toggle.mutate(c)}
                        disabled={toggle.isPending}
                        className={`group flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                          active
                            ? "border-primary bg-primary/5 shadow-soft"
                            : "border-border bg-background hover:border-primary/40"
                        }`}
                      >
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
                          <p className="font-display text-sm font-semibold text-foreground">{c.title}</p>
                          {c.description && (
                            <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>
                          )}
                          {c.dimensions.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {c.dimensions.slice(0, 4).map((d) => (
                                <span key={d} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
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

          <CustomControlsSection
            items={customAdopted}
            onAdd={(p) => addCustom.mutate(p)}
            onRemove={(id) => removeOne.mutate(id)}
            busy={addCustom.isPending}
          />
        </div>
      )}
    </div>
  );
}

function DivergencePanel({ divergences, loading }: { divergences: Divergence[]; loading: boolean }) {
  if (loading) {
    return <p className="mt-6 text-sm text-muted-foreground">Calculando alertas de eficácia…</p>;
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

  // Agrupa por controle
  const grouped = new Map<string, Divergence[]>();
  divergences.forEach((d) => {
    const arr = grouped.get(d.control_label) ?? [];
    arr.push(d);
    grouped.set(d.control_label, arr);
  });

  return (
    <section className="mt-6 rounded-3xl border border-destructive/40 bg-destructive/5 p-5">
      <header className="flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 text-destructive" />
        <h2 className="font-display text-base font-semibold text-destructive">
          Alertas de Eficácia ({divergences.length})
        </h2>
      </header>
      <p className="mt-1 text-xs text-muted-foreground">
        Controles declarados mas dimensões correlatas em risco crítico no último ciclo. Revisar implementação, comunicação e adesão.
      </p>
      <ul className="mt-4 space-y-2">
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
  items, onAdd, onRemove, busy,
}: {
  items: OrgControl[];
  onAdd: (p: { label: string; dimensions: string[] }) => void;
  onRemove: (id: string) => void;
  busy: boolean;
}) {
  const [label, setLabel] = useState("");
  const [dimsText, setDimsText] = useState("");
  return (
    <section className="rounded-3xl border border-dashed border-border bg-card p-6 shadow-soft">
      <header>
        <h2 className="font-display text-lg font-semibold text-foreground">Controles personalizados</h2>
        <p className="text-xs text-muted-foreground">
          Adicione iniciativas específicas da sua organização que não estão no catálogo padrão.
        </p>
      </header>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1.4fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          const dims = dimsText.split(",").map((s) => s.trim().toLowerCase().replace(/\s+/g, "_")).filter(Boolean);
          onAdd({ label: label.trim(), dimensions: dims });
          setLabel(""); setDimsText("");
        }}
      >
        <input
          value={label} onChange={(e) => setLabel(e.target.value)} required
          placeholder="Ex.: Programa Cuidar — voluntariado interno"
          className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <input
          value={dimsText} onChange={(e) => setDimsText(e.target.value)}
          placeholder="Dimensões cobertas (vírgula): apoio_social_colegas, significado"
          className="rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit" disabled={busy || !label.trim()}
          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-60"
        >
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </form>

      {items.length > 0 && (
        <ul className="mt-4 divide-y divide-border">
          {items.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-3">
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
                className="rounded-full border border-border p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                aria-label="Remover"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
