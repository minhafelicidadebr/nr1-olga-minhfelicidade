import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ShieldOff,
  Replace,
  Wrench,
  ClipboardList,
  HardHat,
  HeartHandshake,
  Sparkles,
  Plus,
  X,
  User,
  Calendar,
  FileText,
  Tag,
  CheckCircle2,
  Target,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/actions")({
  component: ActionsPage,
});

type Action = {
  id: string;
  cycle_id: string | null;
  dimension: string;
  control_level: string;
  title: string;
  description: string | null;
  owner_name: string | null;
  due_date: string | null;
  status: string;
};

// Hierarquia de Controles (ISO 45003 / NIOSH) — do mais efetivo ao menos efetivo
const CONTROL_LEVELS = [
  {
    v: "elimination",
    l: "Eliminação",
    desc: "Remover a fonte do risco",
    Icon: ShieldOff,
    tone: "from-emerald-500/20 to-emerald-500/5 border-emerald-500/40 text-emerald-600",
  },
  {
    v: "substitution",
    l: "Substituição",
    desc: "Trocar por algo menos nocivo",
    Icon: Replace,
    tone: "from-teal-500/20 to-teal-500/5 border-teal-500/40 text-teal-600",
  },
  {
    v: "engineering",
    l: "Eng./Organizacional",
    desc: "Mudar processo / estrutura",
    Icon: Wrench,
    tone: "from-sky-500/20 to-sky-500/5 border-sky-500/40 text-sky-600",
  },
  {
    v: "administrative",
    l: "Administrativo",
    desc: "Políticas, treinamentos",
    Icon: ClipboardList,
    tone: "from-amber-500/20 to-amber-500/5 border-amber-500/40 text-amber-600",
  },
  {
    v: "ppe",
    l: "EPI / Proteção",
    desc: "Equipamento de proteção",
    Icon: HardHat,
    tone: "from-orange-500/20 to-orange-500/5 border-orange-500/40 text-orange-600",
  },
  {
    v: "support",
    l: "Suporte / Cuidado",
    desc: "Apoio individual reativo",
    Icon: HeartHandshake,
    tone: "from-rose-500/20 to-rose-500/5 border-rose-500/40 text-rose-600",
  },
] as const;

const STATUS = [
  { v: "todo", l: "A fazer", c: "bg-secondary text-secondary-foreground" },
  { v: "in_progress", l: "Em andamento", c: "bg-primary/15 text-primary" },
  { v: "done", l: "Concluído", c: "bg-success/15 text-success" },
  { v: "blocked", l: "Bloqueado", c: "bg-destructive/15 text-destructive" },
];

// Dimensões COPSOQ mais frequentemente acionadas
const DIMENSIONS_PRESET = [
  "Demandas Quantitativas",
  "Ritmo de Trabalho",
  "Demandas Emocionais",
  "Influência no Trabalho",
  "Possibilidades de Desenvolvimento",
  "Significado do Trabalho",
  "Previsibilidade",
  "Reconhecimento",
  "Clareza de Papel",
  "Conflitos de Papel",
  "Qualidade da Liderança",
  "Apoio Social de Colegas",
  "Apoio Social do Superior",
  "Comunidade Social no Trabalho",
  "Insegurança no Trabalho",
  "Conflito Trabalho-Família",
  "Confiança Vertical",
  "Justiça e Respeito",
  "Assédio Moral",
  "Saúde Geral",
];

function ActionsPage() {
  const qc = useQueryClient();
  const { data: actions, isLoading } = useQuery({
    queryKey: ["action_items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("action_items")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Action[];
    },
  });

  const { data: cycles } = useQuery({
    queryKey: ["cycles", "for-actions"],
    queryFn: async () => {
      const { data } = await supabase.from("cycles").select("id, name");
      return data ?? [];
    },
  });

  const [open, setOpen] = useState(false);
  const initialForm = {
    cycle_id: "",
    dimension: "",
    control_level: "engineering",
    title: "",
    description: "",
    owner_name: "",
    due_date: "",
  };
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState<string | null>(null);

  // Progresso visual (5 campos essenciais: título, dimensão, nível, responsável, prazo)
  const progress = useMemo(() => {
    const filled = [
      form.title,
      form.dimension,
      form.control_level,
      form.owner_name,
      form.due_date,
    ].filter(Boolean).length;
    return Math.round((filled / 5) * 100);
  }, [form]);

  const create = useMutation({
    mutationFn: async () => {
      setError(null);
      const { data: u } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", u.user!.id)
        .maybeSingle();
      if (!profile?.organization_id) throw new Error("Sem organização.");
      const { error } = await supabase.from("action_items").insert({
        organization_id: profile.organization_id,
        cycle_id: form.cycle_id || null,
        dimension: form.dimension,
        control_level: form.control_level,
        title: form.title,
        description: form.description || null,
        owner_name: form.owner_name || null,
        due_date: form.due_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setOpen(false);
      setForm(initialForm);
      qc.invalidateQueries({ queryKey: ["action_items"] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("action_items").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["action_items"] }),
  });

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Plano de ação
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Hierarquia de controles
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            ISO 45003 + NR-1 + Guia MTE 2026 — eliminação primeiro, suporte por último.
          </p>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
        >
          {open ? (
            <>
              <X className="h-4 w-4" /> Cancelar
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Nova ação
            </>
          )}
        </button>
      </header>

      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="mt-6 overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-card via-card to-primary/5 shadow-elegant"
        >
          {/* Barra de progresso */}
          <div className="border-b border-border bg-background/40 px-6 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <Target className="h-3.5 w-3.5 text-primary" /> Nova ação corretiva
              </span>
              <span>{progress}% preenchido</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-primary transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="space-y-6 p-6">
            {/* STEP 1 — Nível de controle (segmented hierárquico) */}
            <div>
              <SectionLabel n={1} icon={<Sparkles className="h-3.5 w-3.5" />}>
                Escolha o nível de controle — quanto mais alto na hierarquia, mais eficaz
              </SectionLabel>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {CONTROL_LEVELS.map((cl, i) => {
                  const active = form.control_level === cl.v;
                  const Icon = cl.Icon;
                  return (
                    <button
                      key={cl.v}
                      type="button"
                      onClick={() => setForm({ ...form, control_level: cl.v })}
                      className={`group relative flex items-start gap-3 rounded-2xl border bg-gradient-to-br p-3 text-left transition ${
                        active
                          ? cl.tone + " shadow-soft scale-[1.02]"
                          : "border-border from-transparent to-transparent hover:border-primary/40"
                      }`}
                    >
                      <div
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${active ? "bg-background/60" : "bg-secondary"}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-widest opacity-70">
                            #{i + 1}
                          </span>
                          <p className="truncate text-sm font-semibold text-foreground">{cl.l}</p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{cl.desc}</p>
                      </div>
                      {active && <CheckCircle2 className="absolute right-2 top-2 h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2 — Dimensão COPSOQ */}
            <div>
              <SectionLabel n={2} icon={<Tag className="h-3.5 w-3.5" />}>
                Qual dimensão COPSOQ esta ação atende?
              </SectionLabel>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {DIMENSIONS_PRESET.map((d) => {
                  const active = form.dimension === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setForm({ ...form, dimension: d })}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-soft"
                          : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <input
                value={
                  form.dimension && !DIMENSIONS_PRESET.includes(form.dimension)
                    ? form.dimension
                    : ""
                }
                onChange={(e) => setForm({ ...form, dimension: e.target.value })}
                placeholder="…ou digite uma dimensão personalizada"
                className="mt-2 w-full rounded-xl border border-dashed border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
              />
            </div>

            {/* STEP 3 — Detalhes */}
            <div>
              <SectionLabel n={3} icon={<FileText className="h-3.5 w-3.5" />}>
                Descreva a ação
              </SectionLabel>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <FieldWrap
                  label="Título da ação *"
                  icon={<Target className="h-3.5 w-3.5" />}
                  hint="Use verbo de ação no infinitivo"
                >
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Ex: Implementar pausas obrigatórias a cada 2h"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                  />
                </FieldWrap>
                <FieldWrap
                  label="Ciclo vinculado"
                  icon={<Calendar className="h-3.5 w-3.5" />}
                  hint="Opcional — conecta à pesquisa"
                >
                  <select
                    value={form.cycle_id}
                    onChange={(e) => setForm({ ...form, cycle_id: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                  >
                    <option value="">— Sem vínculo —</option>
                    {(cycles ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </FieldWrap>
                <FieldWrap
                  label="Responsável"
                  icon={<User className="h-3.5 w-3.5" />}
                  hint="Quem responde pela execução"
                >
                  <input
                    value={form.owner_name}
                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                    placeholder="Ex: Ana Souza — RH"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                  />
                </FieldWrap>
                <FieldWrap
                  label="Prazo"
                  icon={<Calendar className="h-3.5 w-3.5" />}
                  hint="Quando deve estar concluída"
                >
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                  />
                </FieldWrap>
                <div className="sm:col-span-2">
                  <FieldWrap
                    label="Descrição"
                    icon={<FileText className="h-3.5 w-3.5" />}
                    hint="Detalhe contexto, escopo e indicadores de sucesso"
                  >
                    <textarea
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      rows={3}
                      placeholder="Ex: Definir alertas no sistema de gestão de jornada. Indicador: 100% adesão em 60 dias."
                      className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                    />
                  </FieldWrap>
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                {progress < 100
                  ? `Faltam ${5 - Math.round((progress / 100) * 5)} campo(s) recomendado(s).`
                  : "Tudo pronto para salvar."}
              </p>
              <button
                type="submit"
                disabled={create.isPending || !form.title || !form.dimension}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />{" "}
                {create.isPending ? "Salvando…" : "Salvar ação"}
              </button>
            </div>
          </div>
        </form>
      )}

      <ActionsBoard
        actions={actions ?? []}
        isLoading={isLoading}
        onStatusChange={(id, status) => updateStatus.mutate({ id, status })}
      />
    </div>
  );
}

// ─── Kanban-light board ──────────────────────────────────────────────────────

function ActionsBoard({
  actions,
  isLoading,
  onStatusChange,
}: {
  actions: Action[];
  isLoading: boolean;
  onStatusChange: (id: string, status: string) => void;
}) {
  const [dimFilter, setDimFilter] = useState<string>("");
  const [ownerFilter, setOwnerFilter] = useState<string>("");
  const [dragId, setDragId] = useState<string | null>(null);

  const dims = useMemo(
    () => Array.from(new Set(actions.map((a) => a.dimension).filter(Boolean))).sort(),
    [actions],
  );
  const owners = useMemo(
    () => Array.from(new Set(actions.map((a) => a.owner_name).filter(Boolean) as string[])).sort(),
    [actions],
  );

  const filtered = useMemo(
    () =>
      actions.filter(
        (a) =>
          (!dimFilter || a.dimension === dimFilter) &&
          (!ownerFilter || a.owner_name === ownerFilter),
      ),
    [actions, dimFilter, ownerFilter],
  );

  const columns = [
    { key: "todo", label: "A fazer", tone: "var(--muted-foreground)" },
    { key: "in_progress", label: "Em andamento", tone: "var(--primary)" },
    { key: "done", label: "Concluído", tone: "var(--brand-green)" },
  ] as const;

  const grouped = useMemo(() => {
    const m: Record<string, Action[]> = { todo: [], in_progress: [], done: [], blocked: [] };
    for (const a of filtered) (m[a.status] ??= []).push(a);
    m.todo = [...m.todo, ...(m.blocked ?? [])];
    return m;
  }, [filtered]);

  return (
    <section className="mt-8 animate-fade-in">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          Filtros
        </span>
        <select
          value={dimFilter}
          onChange={(e) => setDimFilter(e.target.value)}
          className="rounded-full border border-border bg-background px-3 py-1 text-xs focus-ring"
        >
          <option value="">Todas dimensões</option>
          {dims.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          className="rounded-full border border-border bg-background px-3 py-1 text-xs focus-ring"
        >
          <option value="">Todos responsáveis</option>
          {owners.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        {(dimFilter || ownerFilter) && (
          <button
            onClick={() => {
              setDimFilter("");
              setOwnerFilter("");
            }}
            className="text-xs text-primary underline focus-ring"
          >
            limpar
          </button>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} de {actions.length} ações
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : actions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Nenhuma ação cadastrada ainda.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {columns.map((col) => {
            const items = grouped[col.key] ?? [];
            return (
              <div
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId) {
                    const cur = actions.find((a) => a.id === dragId);
                    if (cur && cur.status !== col.key) onStatusChange(dragId, col.key);
                    setDragId(null);
                  }
                }}
                className="rounded-2xl border border-border bg-surface-1 p-3 transition"
              >
                <header className="mb-3 flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-foreground">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: col.tone }}
                      aria-hidden
                    />
                    {col.label}
                  </span>
                  <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {items.length}
                  </span>
                </header>
                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border/60 py-6 text-center text-[11px] text-muted-foreground">
                    Nenhuma ação
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((a) => (
                      <BoardCard
                        key={a.id}
                        action={a}
                        onStatusChange={onStatusChange}
                        onDragStart={() => setDragId(a.id)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function BoardCard({
  action: a,
  onStatusChange,
  onDragStart,
}: {
  action: Action;
  onStatusChange: (id: string, status: string) => void;
  onDragStart: () => void;
}) {
  const sla = slaState(a.due_date, a.status);
  const level = CONTROL_LEVELS.find((c) => c.v === a.control_level);
  return (
    <li
      draggable
      onDragStart={onDragStart}
      className="group cursor-grab rounded-xl border-l-4 border-border bg-card p-3 shadow-soft transition hover:-translate-y-0.5 hover:shadow-elegant active:cursor-grabbing"
      style={{ borderLeftColor: sla.color }}
      title={sla.title}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 text-sm font-semibold text-foreground">{a.title}</p>
        <select
          value={a.status}
          onChange={(e) => onStatusChange(a.id, e.target.value)}
          onClick={(e) => e.stopPropagation()}
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS.find((s) => s.v === a.status)?.c ?? ""}`}
        >
          {STATUS.map((s) => (
            <option key={s.v} value={s.v}>
              {s.l}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">
        {level?.l ?? a.control_level} · {a.dimension}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        {a.owner_name && (
          <span className="inline-flex items-center gap-1">
            <User className="h-3 w-3" />
            {a.owner_name}
          </span>
        )}
        {a.due_date && (
          <span className="inline-flex items-center gap-1 font-medium" style={{ color: sla.color }}>
            <Calendar className="h-3 w-3" />
            {new Date(a.due_date).toLocaleDateString("pt-BR")} · {sla.label}
          </span>
        )}
      </div>
    </li>
  );
}

function slaState(
  due: string | null,
  status: string,
): { color: string; label: string; title: string } {
  if (status === "done")
    return { color: "var(--brand-green)", label: "concluído", title: "Ação concluída" };
  if (!due) return { color: "var(--border)", label: "sem prazo", title: "Sem prazo definido" };
  const days = Math.round((new Date(due).getTime() - Date.now()) / (24 * 3600 * 1000));
  if (days < 0)
    return {
      color: "var(--destructive)",
      label: `atrasado ${-days}d`,
      title: "Fora do SLA — atrasado",
    };
  if (days <= 3)
    return { color: "var(--brand-orange)", label: `em ${days}d`, title: "Vence em ≤3 dias" };
  if (days <= 14)
    return { color: "var(--brand-sun)", label: `em ${days}d`, title: "Vence em ≤2 semanas" };
  return { color: "var(--brand-teal)", label: `em ${days}d`, title: "Dentro do SLA" };
}

function SectionLabel({
  n,
  icon,
  children,
}: {
  n: number;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/15 text-[11px] font-bold text-primary">
        {n}
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {icon} {children}
      </span>
    </div>
  );
}

function FieldWrap({
  label,
  icon,
  hint,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        {icon} {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground/80">{hint}</span>}
    </label>
  );
}
