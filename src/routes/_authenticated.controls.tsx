import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { recordAuditEvent } from "@/lib/audit.functions";

import {
  CONTROL_CATEGORIES,
  type CatalogControl,
  type OrgControl,
  type Divergence,
  type ControlCategoryKey,
} from "@/lib/controls";
import {
  ERGO_BLOCKS,
  ERGO_ITEMS,
  ergoLevelLabel,
  parseErgoLabel,
  scoreErgonomics,
  toErgoLabel,
  type ErgoItem,
} from "@/lib/ergonomics";
import {
  Check,
  Plus,
  ShieldCheck,
  AlertTriangle,
  X,
  ChevronDown,
  Info,
  Loader2,
  ArrowRight,
  Trash2,
  Activity,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/controls")({
  head: () => ({ meta: [{ title: "Controles NR-1 · Implantados" }] }),
  component: ControlsPage,
});

const TONE: Record<string, { ring: string; dot: string; text: string }> = {
  primary: { ring: "ring-primary/30", dot: "bg-primary", text: "text-primary" },
  info: { ring: "ring-info/30", dot: "bg-info", text: "text-info" },
  success: { ring: "ring-success/30", dot: "bg-success", text: "text-success" },
  warning: { ring: "ring-warning/30", dot: "bg-warning", text: "text-warning" },
  secondary: { ring: "ring-secondary", dot: "bg-foreground/60", text: "text-foreground" },
  muted: { ring: "ring-border", dot: "bg-muted-foreground", text: "text-muted-foreground" },
};

function ControlsPage() {
  const qc = useQueryClient();
  const audit = useServerFn(recordAuditEvent);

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

  // Currently adopted (server truth)
  const serverAdoptedKeys = useMemo(
    () =>
      new Set(
        (adopted.data ?? []).filter((c) => c.control_key).map((c) => c.control_key as string),
      ),
    [adopted.data],
  );

  // Staged selection state (mirrors server initially, user edits pending)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set(serverAdoptedKeys)), [serverAdoptedKeys]);

  // Staged custom controls (label only)
  const [pendingCustom, setPendingCustom] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState("");

  // Collapsed sections
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleCollapse = (k: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  // Group catalog
  const grouped = useMemo(() => {
    const map = new Map<ControlCategoryKey, CatalogControl[]>();
    (catalog.data ?? []).forEach((c) => {
      const arr = map.get(c.category as ControlCategoryKey) ?? [];
      arr.push(c);
      map.set(c.category as ControlCategoryKey, arr);
    });
    return map;
  }, [catalog.data]);

  // Controles personalizados de verdade — os itens do checklist NR-17 usam a
  // mesma tabela com prefixo reservado e são geridos na própria seção (Onda 15).
  const customAdopted = (adopted.data ?? []).filter(
    (c) => !c.control_key && parseErgoLabel(c.custom_label) === null,
  );

  // Pending diff vs server
  const toAdd = useMemo(
    () => [...selected].filter((k) => !serverAdoptedKeys.has(k)),
    [selected, serverAdoptedKeys],
  );
  const toRemove = useMemo(
    () => [...serverAdoptedKeys].filter((k) => !selected.has(k)),
    [selected, serverAdoptedKeys],
  );
  const pendingCount = toAdd.length + toRemove.length + pendingCustom.length;

  async function getOrg() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user!.id)
      .maybeSingle();
    if (!profile?.organization_id)
      throw new Error("Sua conta não está vinculada a uma organização.");
    return { orgId: profile.organization_id as string, userId: user!.id };
  }

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["org_controls"] });
    qc.invalidateQueries({ queryKey: ["control_divergences"] });
  };

  const save = useMutation({
    mutationFn: async () => {
      const { orgId, userId } = await getOrg();
      const catalogItems = catalog.data ?? [];

      if (toAdd.length) {
        const rows = toAdd.map((key) => {
          const c = catalogItems.find((x) => x.key === key);
          return {
            organization_id: orgId,
            control_key: key,
            custom_dimensions: c?.dimensions ?? [],
            created_by: userId,
          };
        });
        const { error } = await supabase.from("org_controls").insert(rows);
        if (error) throw error;
      }
      if (toRemove.length) {
        const ids = (adopted.data ?? [])
          .filter((c) => c.control_key && toRemove.includes(c.control_key))
          .map((c) => c.id);
        if (ids.length) {
          const { error } = await supabase.from("org_controls").delete().in("id", ids);
          if (error) throw error;
        }
      }
      if (pendingCustom.length) {
        const rows = pendingCustom.map((label) => ({
          organization_id: orgId,
          custom_label: label,
          custom_dimensions: [],
          created_by: userId,
        }));
        const { error } = await supabase.from("org_controls").insert(rows);
        if (error) throw error;
      }
    },

    onSuccess: async () => {
      invalidateAll();
      try {
        await audit({
          data: {
            event_type: "controls.updated",
            entity: "org_controls",
            payload: { added: toAdd, removed: toRemove, custom_added: pendingCustom },
          },
        });
      } catch {
        /* audit non-fatal */
      }
      setPendingCustom([]);
      toast.success("Controles atualizados · registrado na trilha forense");
    },
    onError: (e: Error) => toast.error(e.message ?? "Falha ao salvar"),
  });

  const removeCustom = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("org_controls").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateAll();
      toast.success("Removido");
    },
  });

  const resetChanges = () => {
    setSelected(new Set(serverAdoptedKeys));
    setPendingCustom([]);
    setCustomInput("");
  };

  const toggleKey = (k: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const addPendingCustom = () => {
    const v = customInput.trim();
    if (!v) return;
    if (pendingCustom.includes(v)) return;
    setPendingCustom((p) => [...p, v]);
    setCustomInput("");
  };

  const totalAdopted = (adopted.data ?? []).length;
  const totalCatalog = (catalog.data ?? []).length;

  return (
    <div className="px-6 py-10 pb-32 sm:px-10">
      {/* Header */}
      <header className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Controles Implantados
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Marque os controles psicossociais já adotados pela sua organização. As alterações só
              são gravadas ao clicar em{" "}
              <span className="font-semibold text-foreground">Salvar</span>.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2 shadow-soft">
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Adotados
              </p>
              <p className="font-display text-2xl font-semibold text-foreground">
                {totalAdopted}
                <span className="text-sm text-muted-foreground">
                  /{totalCatalog + customAdopted.length}
                </span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Green "Como funciona" banner */}
      <section className="mb-6 flex items-start gap-3 rounded-2xl border border-success/40 bg-success/5 p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-success/15 text-success">
          <Info className="h-4 w-4" />
        </span>
        <div className="text-sm">
          <p className="font-display font-semibold text-success">Como funciona</p>
          <ul className="mt-1 space-y-0.5 text-muted-foreground">
            <li>
              • Selecione todos os controles psicossociais que já estão implementados na sua
              organização.
            </li>
            <li>• Adicione controles personalizados que não estão listados no catálogo padrão.</li>
            <li>
              • As mudanças alimentam o cálculo de risco residual e o índice de maturidade NR-1.
            </li>
          </ul>
        </div>
      </section>

      {/* Divergences */}
      <DivergencePanel divergences={divergences.data ?? []} loading={divergences.isLoading} />

      {/* Categories */}
      {catalog.isLoading ? (
        <SkeletonGrid />
      ) : (
        <div className="mt-6 space-y-4">
          {CONTROL_CATEGORIES.map((cat) => {
            const items = grouped.get(cat.key) ?? [];
            if (!items.length) return null;
            const tone = TONE[cat.tone] ?? TONE.muted;
            const adoptedInCat = items.filter((i) => selected.has(i.key)).length;
            const isCollapsed = collapsed.has(cat.key);

            return (
              <section
                key={cat.key}
                className={`overflow-hidden rounded-2xl border border-border bg-card shadow-soft ring-1 ${tone.ring}`}
              >
                <button
                  onClick={() => toggleCollapse(cat.key)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-muted/40"
                >
                  <div className="flex items-center gap-3">
                    <span className={`h-2.5 w-2.5 rounded-full ${tone.dot}`} aria-hidden />
                    <div>
                      <h2 className="font-display text-base font-semibold text-foreground">
                        {cat.label}
                      </h2>
                      <p className="text-xs text-muted-foreground">{cat.hint}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold ${tone.text}`}
                    >
                      {adoptedInCat}/{items.length}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-muted-foreground transition-transform ${isCollapsed ? "" : "rotate-180"}`}
                    />
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-border border-t border-border">
                    {items.map((c) => {
                      const active = selected.has(c.key);
                      const changed = active !== serverAdoptedKeys.has(c.key);
                      return (
                        <label
                          key={c.id}
                          className={`flex cursor-pointer items-start gap-4 px-5 py-4 transition hover:bg-muted/30 ${
                            active ? "bg-primary/[0.03]" : ""
                          }`}
                        >
                          <span
                            className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background"
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                          </span>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={active}
                            onChange={() => toggleKey(c.key)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-sm font-semibold text-foreground">
                              {c.title}
                              {changed && (
                                <span className="ml-2 rounded-full bg-warning/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning">
                                  {active ? "novo" : "remover"}
                                </span>
                              )}
                            </p>
                            {c.description && (
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {c.description}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {/* Ergonomia NR-17 (Onda 15) */}
          <ErgonomicsSection adopted={adopted.data ?? []} onSaved={invalidateAll} />

          {/* Custom controls */}
          <section className="overflow-hidden rounded-2xl border border-dashed border-primary/40 bg-gradient-to-br from-primary/5 to-card shadow-soft">
            <header className="border-b border-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-foreground">
                Controles Personalizados
              </h2>
              <p className="text-xs text-muted-foreground">
                Adicione controles específicos da sua organização que não estão listados acima.
              </p>
            </header>

            <div className="space-y-3 px-5 py-4">
              <div className="flex gap-2">
                <input
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addPendingCustom();
                    }
                  }}
                  placeholder="Ex.: Programa Cuidar — voluntariado interno"
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
                />
                <button
                  type="button"
                  onClick={addPendingCustom}
                  disabled={!customInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" /> Adicionar
                </button>
              </div>

              {pendingCustom.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] uppercase tracking-widest text-warning">
                    Pendentes de salvar · {pendingCustom.length}
                  </p>
                  <ul className="space-y-1.5">
                    {pendingCustom.map((label, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm"
                      >
                        <span className="font-medium text-foreground">{label}</span>
                        <button
                          onClick={() => setPendingCustom((p) => p.filter((_, idx) => idx !== i))}
                          className="rounded-full p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label="Remover"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {customAdopted.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                    Ativos · {customAdopted.length}
                  </p>
                  <ul className="divide-y divide-border rounded-xl border border-border bg-background">
                    {customAdopted.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <span className="font-display text-sm font-medium text-foreground">
                          {c.custom_label}
                        </span>
                        <button
                          onClick={() => removeCustom.mutate(c.id)}
                          className="rounded-full border border-border p-1.5 text-muted-foreground transition hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                          aria-label="Remover"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Sticky footer */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur shadow-elegant">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-6 py-3 sm:px-10">
          <p className="text-xs text-muted-foreground">
            {pendingCount === 0 ? (
              <>Nenhuma alteração pendente.</>
            ) : (
              <>
                <span className="font-semibold text-foreground">{pendingCount}</span> alteração(ões)
                pendente(s)
                {toAdd.length > 0 && (
                  <>
                    {" "}
                    · <span className="text-success">+{toAdd.length}</span>
                  </>
                )}
                {toRemove.length > 0 && (
                  <>
                    {" "}
                    · <span className="text-destructive">−{toRemove.length}</span>
                  </>
                )}
                {pendingCustom.length > 0 && (
                  <>
                    {" "}
                    · <span className="text-warning">✱{pendingCustom.length}</span>
                  </>
                )}
              </>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={resetChanges}
              disabled={pendingCount === 0 || save.isPending}
              className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-secondary disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              onClick={() => save.mutate()}
              disabled={pendingCount === 0 || save.isPending}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-6 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-50"
            >
              {save.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Salvar ({pendingCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Pieces ---------- */

function SkeletonGrid() {
  return (
    <div className="mt-6 space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl border border-border bg-card/60" />
      ))}
    </div>
  );
}

function DivergencePanel({
  divergences,
  loading,
}: {
  divergences: Divergence[];
  loading: boolean;
}) {
  if (loading)
    return <div className="h-16 animate-pulse rounded-2xl border border-border bg-card/60" />;
  if (divergences.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/5 p-4">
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
    <section className="overflow-hidden rounded-2xl border border-destructive/40 bg-gradient-to-br from-destructive/5 to-destructive/0 p-5 shadow-soft">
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
              Controle declarado + dimensão correlata em risco crítico ⇒ revisar implementação.
            </p>
          </div>
        </div>
        <Link
          to="/actions"
          className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-[11px] font-semibold text-destructive-foreground shadow-soft transition hover:opacity-90"
        >
          Plano de Ação <ArrowRight className="h-3 w-3" />
        </Link>
      </header>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {Array.from(grouped.entries()).map(([label, list]) => (
          <li key={label} className="rounded-xl border border-border bg-background p-3">
            <p className="font-display text-sm font-semibold text-foreground">{label}</p>
            <p className="text-[11px] text-muted-foreground">Ciclo: {list[0].cycle_name}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {list.map((d, i) => (
                <span
                  key={i}
                  className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive"
                >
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

/* -------------------------------------------------------------------------- */
/*  ErgonomicsSection — checklist NR-17 que alimenta o eixo Ergonomia (Onda 15) */
/* -------------------------------------------------------------------------- */

function ErgonomicsSection({ adopted, onSaved }: { adopted: OrgControl[]; onSaved: () => void }) {
  const audit = useServerFn(recordAuditEvent);

  // Chaves já persistidas no servidor (linhas org_controls com prefixo NR17:).
  const serverKeys = useMemo(() => {
    const s = new Set<string>();
    for (const row of adopted) {
      const key = parseErgoLabel(row.custom_label);
      if (key) s.add(key);
    }
    return s;
  }, [adopted]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set(serverKeys)), [serverKeys]);

  const [open, setOpen] = useState(false);

  const toAdd = useMemo(
    () => [...selected].filter((k) => !serverKeys.has(k)),
    [selected, serverKeys],
  );
  const toRemove = useMemo(
    () => [...serverKeys].filter((k) => !selected.has(k)),
    [selected, serverKeys],
  );
  const dirty = toAdd.length + toRemove.length;

  // Score projetado com a seleção atual (feedback imediato antes de salvar).
  const preview = useMemo(() => scoreErgonomics(selected), [selected]);
  const saved = useMemo(() => scoreErgonomics(serverKeys), [serverKeys]);

  const save = useMutation({
    mutationFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user!.id)
        .maybeSingle();
      if (!profile?.organization_id)
        throw new Error("Sua conta não está vinculada a uma organização.");
      const orgId = profile.organization_id as string;

      if (toAdd.length) {
        const rows = toAdd.map((key) => ({
          organization_id: orgId,
          custom_label: toErgoLabel(key),
          custom_dimensions: [] as string[],
          created_by: user!.id,
        }));
        const { error } = await supabase.from("org_controls").insert(rows);
        if (error) throw error;
      }
      if (toRemove.length) {
        const labels = toRemove.map(toErgoLabel);
        const ids = adopted
          .filter((r) => r.custom_label && labels.includes(r.custom_label))
          .map((r) => r.id);
        if (ids.length) {
          const { error } = await supabase.from("org_controls").delete().in("id", ids);
          if (error) throw error;
        }
      }
    },
    onSuccess: async () => {
      onSaved();
      try {
        await audit({
          data: {
            event_type: "ergonomics.assessment_updated",
            entity: "org_controls",
            payload: { added: toAdd, removed: toRemove, score: preview.score },
          },
        });
      } catch {
        /* audit non-fatal */
      }
      toast.success(`Autoavaliação NR-17 salva · eixo Ergonomia em ${preview.score}%`);
    },
    onError: (e: Error) => toast.error(e.message ?? "Falha ao salvar"),
  });

  const toggle = (k: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const blocks = Object.keys(ERGO_BLOCKS) as ErgoItem["block"][];

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-muted/40"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Activity className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Ergonomia AEP/AET — autoavaliação NR-17
            </h2>
            <p className="text-xs text-muted-foreground">
              Alimenta o eixo Ergonomia do Índice de Maturidade NR-1
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="font-display text-lg font-semibold text-foreground">{saved.score}%</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
              {ergoLevelLabel(saved.score)}
            </p>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-border">
          {/* Aviso de escopo — evita overclaim */}
          <div className="flex items-start gap-3 border-b border-border bg-warning/5 px-5 py-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <p className="text-xs text-muted-foreground">
              Esta é uma <strong className="text-foreground">autoavaliação de prontidão</strong>,
              não uma AEP ou AET. A Avaliação Ergonômica Preliminar e a Análise Ergonômica do
              Trabalho exigem profissional habilitado e observação direta do posto de trabalho
              (NR-17 itens 17.3.2 e 17.3.3).
            </p>
          </div>

          {/* Progresso + lacunas estruturantes */}
          <div className="border-b border-border px-5 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {preview.checkedCount}/{preview.totalCount} itens · peso {preview.checkedWeight}/
                {preview.maxWeight}
              </p>
              <p className="font-display text-sm font-semibold text-foreground">
                {preview.score}%
                {dirty > 0 && (
                  <span className="ml-2 text-[11px] font-normal text-warning">(não salvo)</span>
                )}
              </p>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className={`h-full transition-all ${
                  preview.score >= 68
                    ? "bg-success"
                    : preview.score >= 50
                      ? "bg-primary"
                      : preview.score >= 30
                        ? "bg-warning"
                        : "bg-destructive"
                }`}
                style={{ width: `${preview.score}%` }}
              />
            </div>
            {preview.criticalGaps.length > 0 && (
              <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-destructive">
                  Lacunas estruturantes ({preview.criticalGaps.length})
                </p>
                <ul className="mt-1.5 space-y-0.5">
                  {preview.criticalGaps.map((g) => (
                    <li key={g.key} className="text-xs text-muted-foreground">
                      • {g.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Itens por bloco */}
          <div className="divide-y divide-border">
            {blocks.map((block) => {
              const items = ERGO_ITEMS.filter((i) => i.block === block);
              const blockScore = preview.byBlock.find((b) => b.block === block);
              return (
                <div key={block} className="px-5 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-foreground">
                        {ERGO_BLOCKS[block].label}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">{ERGO_BLOCKS[block].hint}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {blockScore?.checked ?? 0}/{blockScore?.total ?? 0}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {items.map((item) => {
                      const active = selected.has(item.key);
                      const changed = active !== serverKeys.has(item.key);
                      return (
                        <li key={item.key}>
                          <label
                            className={`flex cursor-pointer items-start gap-3 rounded-xl p-2.5 transition hover:bg-muted/30 ${
                              active ? "bg-primary/[0.03]" : ""
                            }`}
                          >
                            <span
                              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              {active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                            </span>
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={active}
                              onChange={() => toggle(item.key)}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-foreground">
                                {item.label}
                                {item.weight === 3 && (
                                  <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                                    estruturante
                                  </span>
                                )}
                                {changed && (
                                  <span className="ml-2 rounded-full bg-warning/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning">
                                    {active ? "novo" : "remover"}
                                  </span>
                                )}
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                {item.help}
                              </p>
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Ações da seção */}
          <div className="flex items-center justify-between gap-3 border-t border-border bg-surface-1 px-5 py-3">
            <p className="text-xs text-muted-foreground">
              {dirty === 0
                ? "Nenhuma alteração pendente nesta seção."
                : `${dirty} alteração(ões) pendente(s)`}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelected(new Set(serverKeys))}
                disabled={dirty === 0 || save.isPending}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                onClick={() => save.mutate()}
                disabled={dirty === 0 || save.isPending}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-50"
              >
                {save.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Salvar ergonomia ({dirty})
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
