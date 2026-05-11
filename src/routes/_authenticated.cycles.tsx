import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/cycles")({
  component: CyclesPage,
});

type Instrument = "copsoq_short" | "copsoq_medium" | "copsoq_long";

function CyclesPage() {
  const qc = useQueryClient();
  const { data: cycles, isLoading } = useQuery({
    queryKey: ["cycles", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, name, instrument, status, opens_at, closes_at, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const [name, setName] = useState("");
  const [instrument, setInstrument] = useState<Instrument>("copsoq_medium");
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: async () => {
      setError(null);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user!.id)
        .maybeSingle();
      if (!profile?.organization_id) {
        throw new Error("Sua conta ainda não tem organização vinculada.");
      }
      const { error: insErr } = await supabase.from("cycles").insert({
        organization_id: profile.organization_id,
        name,
        instrument,
        opens_at: opensAt || null,
        closes_at: closesAt || null,
        created_by: user!.id,
      });
      if (insErr) throw insErr;
    },
    onSuccess: () => {
      setName("");
      setOpensAt("");
      setClosesAt("");
      qc.invalidateQueries({ queryKey: ["cycles"] });
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Avaliações</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Ciclos COPSOQ II
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Cada ciclo é uma rodada de diagnóstico psicossocial com k-anonimato ≥5 e trilha auditável.
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-2xl border border-border bg-card p-6 shadow-soft">
          <h2 className="font-display text-lg font-semibold text-foreground">Ciclos cadastrados</h2>
          {isLoading ? (
            <p className="mt-6 text-sm text-muted-foreground">Carregando…</p>
          ) : !cycles || cycles.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nenhum ciclo ainda. Crie o primeiro à direita.
            </p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                  <th className="py-2">Nome</th>
                  <th className="py-2">Instrumento</th>
                  <th className="py-2">Janela</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {cycles.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 font-medium text-foreground">{c.name}</td>
                    <td className="py-3 text-muted-foreground">{labelInstrument(c.instrument)}</td>
                    <td className="py-3 text-muted-foreground">
                      {c.opens_at ? new Date(c.opens_at).toLocaleDateString("pt-BR") : "—"}
                      {" → "}
                      {c.closes_at ? new Date(c.closes_at).toLocaleDateString("pt-BR") : "—"}
                    </td>
                    <td className="py-3 text-right">
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-soft">
          <h2 className="font-display text-lg font-semibold text-foreground">Novo ciclo</h2>
          <p className="text-xs text-muted-foreground">Defina o instrumento e a janela de coleta.</p>
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <Field label="Nome do ciclo">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Ciclo NR-1 · Q1 2026"
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
              />
            </Field>
            <Field label="Instrumento COPSOQ II">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { v: "copsoq_short", l: "Curto" },
                    { v: "copsoq_medium", l: "Médio" },
                    { v: "copsoq_long", l: "Longo" },
                  ] as { v: Instrument; l: string }[]
                ).map((opt) => (
                  <button
                    type="button"
                    key={opt.v}
                    onClick={() => setInstrument(opt.v)}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                      instrument === opt.v
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Abre em">
                <input
                  type="date"
                  value={opensAt}
                  onChange={(e) => setOpensAt(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                />
              </Field>
              <Field label="Fecha em">
                <input
                  type="date"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
                />
              </Field>
            </div>

            {error && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
            )}

            <button
              type="submit"
              disabled={create.isPending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
            >
              {create.isPending ? "Criando…" : "Criar ciclo"} →
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

function labelInstrument(i: string) {
  return i === "copsoq_short" ? "COPSOQ II curto" : i === "copsoq_long" ? "COPSOQ II longo" : "COPSOQ II médio";
}
