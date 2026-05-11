import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { data: cycles } = useQuery({
    queryKey: ["cycles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, name, instrument, status, opens_at, closes_at")
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
  });

  const { data: units } = useQuery({
    queryKey: ["units"],
    queryFn: async () => {
      const { data, error } = await supabase.from("units").select("id, name, headcount");
      if (error) throw error;
      return data;
    },
  });

  const totalHeadcount = units?.reduce((s, u) => s + (u.headcount ?? 0), 0) ?? 0;
  const activeCycles = cycles?.filter((c) => c.status === "open").length ?? 0;

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Visão geral · NR-1
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Boas-vindas à execução completa.
          </h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Acompanhe seus ciclos COPSOQ, riscos psicossociais e o plano de ação da NR-1 em
            tempo real — auditável fim a fim.
          </p>
        </div>
        <Link
          to="/cycles"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
        >
          Iniciar ciclo COPSOQ
          <span aria-hidden>→</span>
        </Link>
      </header>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Ciclos ativos" value={String(activeCycles)} hint="status = aberto" tone="primary" />
        <Kpi label="Unidades cadastradas" value={String(units?.length ?? 0)} hint="recortes possíveis" tone="teal" />
        <Kpi label="Trabalhadores" value={totalHeadcount.toLocaleString("pt-BR")} hint="elegíveis ao COPSOQ" tone="gold" />
        <Kpi label="k-anonimato" value="≥ 5" hint="garantia de privacidade" tone="green" />
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Últimos ciclos" subtitle="Diagnóstico COPSOQ II">
          {!cycles || cycles.length === 0 ? (
            <EmptyState
              title="Nenhum ciclo ainda"
              body="Crie o primeiro ciclo de avaliação COPSOQ para começar o diagnóstico NR-1."
              cta={{ to: "/cycles", label: "Criar ciclo" }}
            />
          ) : (
            <ul className="divide-y divide-border">
              {cycles.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {labelInstrument(c.instrument)} ·{" "}
                      {c.opens_at ? new Date(c.opens_at).toLocaleDateString("pt-BR") : "data a definir"}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Próximos passos" subtitle="Roteiro sugerido">
          <ol className="space-y-4">
            {[
              { n: 1, t: "Cadastrar unidades", d: "Defina recortes (filial, função, turno) com headcount." },
              { n: 2, t: "Abrir ciclo COPSOQ II", d: "Escolha curto, médio ou longo conforme objetivo." },
              { n: 3, t: "Distribuir convites", d: "Token único com k-anonimato preservado." },
              { n: 4, t: "Computar matriz AIHA 5×5", d: "Risco automatizado por dimensão." },
              { n: 5, t: "Gerar PDFs auditáveis", d: "DRPS, PGR-NR1 e plano de ação assinados." },
            ].map((s) => (
              <li key={s.n} className="flex gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 font-display text-sm font-semibold text-primary">
                  {s.n}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{s.t}</p>
                  <p className="text-xs text-muted-foreground">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </section>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "primary" | "teal" | "gold" | "green";
}) {
  const color =
    tone === "primary"
      ? "var(--primary)"
      : tone === "teal"
        ? "var(--brand-teal)"
        : tone === "gold"
          ? "var(--brand-sun)"
          : "var(--brand-green)";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-soft">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </header>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function EmptyState({ title, body, cta }: { title: string; body: string; cta: { to: string; label: string } }) {
  return (
    <div className="rounded-xl border border-dashed border-border p-6 text-center">
      <p className="font-display text-base font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Link
        to={cta.to}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95"
      >
        {cta.label} →
      </Link>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    draft: { label: "Rascunho", cls: "bg-secondary text-secondary-foreground" },
    open: { label: "Aberto", cls: "bg-success/15 text-success" },
    closed: { label: "Fechado", cls: "bg-primary/15 text-primary" },
    archived: { label: "Arquivado", cls: "bg-muted text-muted-foreground" },
  };
  const s = map[status] ?? map.draft;
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>;
}

function labelInstrument(i: string) {
  return i === "copsoq_short" ? "COPSOQ II curto" : i === "copsoq_long" ? "COPSOQ II longo" : "COPSOQ II médio";
}
