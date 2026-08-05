import { createFileRoute, Link } from "@tanstack/react-router";
import { getAvailableServices, getConditionalServices } from "@/lib/services-catalog";
import { WaitlistForm } from "@/components/WaitlistForm";

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: "Serviços · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Serviços de prontidão e governança NR-1: diagnóstico executivo, sprint de governança, buyer trust. Demonstração segura sem dados reais.",
      },
    ],
  }),
  component: ServicesPage,
});

function ServicesPage() {
  const available = getAvailableServices();
  const conditional = getConditionalServices();

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Camada A · Serviços disponíveis agora
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Jornada assistida de prontidão NR-1
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Serviços que podem ser contratados imediatamente, sem dados reais de trabalhadores. Cada
        entrega tem escopo, prazo, responsáveis e limitações documentadas — alinhados ao modelo de
        SaaS Assistido com claims prudentes.
      </p>

      <div className="mt-10 space-y-6">
        {available.map((s) => (
          <ServiceCard key={s.id} service={s} />
        ))}
      </div>

      {/* Lead capture integrado */}
      <section
        id="lead-form"
        className="mt-12 rounded-2xl border border-primary/20 bg-primary/5 p-6"
      >
        <h2 className="font-display text-lg font-semibold text-foreground">
          Solicitar proposta ou conversar
        </h2>
        <p className="mb-5 mt-2 text-sm text-muted-foreground">
          Informe seus dados e entraremos em contato para alinhar escopo, cronograma e investimento.
        </p>
        <WaitlistForm source="services_page" serviceInterest="geral" />
      </section>

      {/* Camada B — condicionais */}
      <section className="mt-12">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Camada B · Avaliação psicossocial real (condicionada)
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Os serviços abaixo dependem do fechamento dos gates operacionais e científicos. Nenhum
          pode ser promovido como disponível até o gate{" "}
          <code className="text-xs">GO_FOR_COLLECTION</code> estar aprovado.
        </p>
        <div className="mt-6 space-y-4">
          {conditional.map((s) => (
            <article
              key={s.id}
              className="rounded-2xl border border-border/50 bg-muted/20 p-5 opacity-80"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="mr-2 text-xs font-bold text-muted-foreground">{s.code}</span>
                  <span className="font-display text-base font-semibold text-foreground">
                    {s.title}
                  </span>
                  <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                  Após gate
                </span>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-medium text-primary">
                  Pré-requisitos e entregáveis
                </summary>
                <div className="mt-2 grid gap-4 sm:grid-cols-2 text-xs text-muted-foreground">
                  <div>
                    <p className="font-semibold text-foreground">Entregáveis</p>
                    <ul className="mt-1 space-y-0.5">
                      {s.deliverables.map((d) => (
                        <li key={d}>✓ {d}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">Pré-requisitos</p>
                    <ul className="mt-1 space-y-0.5">
                      {s.prerequisites.map((p) => (
                        <li key={p}>• {p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </details>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-10 flex flex-wrap gap-4 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← Início
        </Link>
        <Link to="/pricing" className="text-muted-foreground hover:underline">
          Planos
        </Link>
        <Link to="/terms" className="text-muted-foreground hover:underline">
          Termos
        </Link>
        <Link to="/privacy" className="text-muted-foreground hover:underline">
          Privacidade
        </Link>
      </div>
    </main>
  );
}

function ServiceCard({ service: s }: { service: ReturnType<typeof getAvailableServices>[number] }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-6 shadow-soft transition hover:shadow-elegant">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
              {s.code}
            </span>
            <h2 className="font-display text-lg font-semibold text-foreground">{s.title}</h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{s.subtitle}</p>
          <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
        </div>
        <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          {s.duration}
        </span>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Entregáveis
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            {s.deliverables.map((d) => (
              <li key={d}>✓ {d}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pré-requisitos
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            {s.prerequisites.map((p) => (
              <li key={p}>• {p}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Limitações
          </p>
          <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
            {s.limitations.map((l) => (
              <li key={l}>✗ {l}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-4">
        <span className="text-sm font-semibold text-foreground">{s.investmentNote}</span>
        <a
          href="#lead-form"
          className="inline-flex rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
        >
          Solicitar proposta
        </a>
      </div>
    </article>
  );
}
