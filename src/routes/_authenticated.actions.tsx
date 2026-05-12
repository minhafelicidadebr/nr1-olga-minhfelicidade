import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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

const CONTROL_LEVELS = [
  { v: "elimination", l: "Eliminação" },
  { v: "substitution", l: "Substituição" },
  { v: "engineering", l: "Eng./Organizacional" },
  { v: "administrative", l: "Administrativo" },
  { v: "ppe", l: "EPI/Proteção" },
  { v: "support", l: "Suporte/Cuidado" },
];

const STATUS = [
  { v: "todo", l: "A fazer", c: "bg-secondary text-secondary-foreground" },
  { v: "in_progress", l: "Em andamento", c: "bg-primary/15 text-primary" },
  { v: "done", l: "Concluído", c: "bg-success/15 text-success" },
  { v: "blocked", l: "Bloqueado", c: "bg-destructive/15 text-destructive" },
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
  const [form, setForm] = useState({
    cycle_id: "",
    dimension: "",
    control_level: "engineering",
    title: "",
    description: "",
    owner_name: "",
    due_date: "",
  });
  const [error, setError] = useState<string | null>(null);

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
      setForm({ ...form, title: "", description: "", dimension: "" });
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
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Plano de ação</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Hierarquia de controles
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            ISO 45003 + NR-1 + Guia MTE 2026 — eliminação primeiro, suporte por último.
          </p>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant"
        >
          {open ? "Cancelar" : "+ Nova ação"}
        </button>
      </header>

      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-5 shadow-soft sm:grid-cols-2"
        >
          <Input label="Título" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required />
          <Input label="Dimensão" value={form.dimension} onChange={(v) => setForm({ ...form, dimension: v })} required />
          <Select
            label="Nível de controle"
            value={form.control_level}
            onChange={(v) => setForm({ ...form, control_level: v })}
            options={CONTROL_LEVELS}
          />
          <Select
            label="Ciclo"
            value={form.cycle_id}
            onChange={(v) => setForm({ ...form, cycle_id: v })}
            options={[{ v: "", l: "—" }, ...(cycles ?? []).map((c) => ({ v: c.id, l: c.name }))]}
          />
          <Input label="Responsável" value={form.owner_name} onChange={(v) => setForm({ ...form, owner_name: v })} />
          <Input label="Prazo" type="date" value={form.due_date} onChange={(v) => setForm({ ...form, due_date: v })} />
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Descrição
            </span>
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
          </label>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={create.isPending}
            className="sm:col-span-2 inline-flex items-center justify-center rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-50"
          >
            {create.isPending ? "Salvando…" : "Salvar ação"}
          </button>
        </form>
      )}

      <section className="mt-8">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : !actions || actions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            Nenhuma ação cadastrada ainda.
          </p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {actions.map((a) => (
              <li key={a.id} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                      {CONTROL_LEVELS.find((c) => c.v === a.control_level)?.l ?? a.control_level} · {a.dimension}
                    </p>
                    <h3 className="mt-1 font-display text-base font-semibold text-foreground">{a.title}</h3>
                  </div>
                  <select
                    value={a.status}
                    onChange={(e) => updateStatus.mutate({ id: a.id, status: e.target.value })}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS.find((s) => s.v === a.status)?.c ?? ""
                    }`}
                  >
                    {STATUS.map((s) => (
                      <option key={s.v} value={s.v}>
                        {s.l}
                      </option>
                    ))}
                  </select>
                </div>
                {a.description && <p className="mt-2 text-sm text-muted-foreground">{a.description}</p>}
                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                  {a.owner_name && <span>👤 {a.owner_name}</span>}
                  {a.due_date && <span>📅 {new Date(a.due_date).toLocaleDateString("pt-BR")}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <input
        type={type}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; l: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.l}
          </option>
        ))}
      </select>
    </label>
  );
}
