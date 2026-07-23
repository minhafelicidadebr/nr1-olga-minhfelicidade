import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: "Serviços · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Serviços de prontidão e governança NR-1: diagnóstico executivo, sprint de governança, design partner sintético. Sem dados reais — demonstração segura.",
      },
    ],
  }),
  component: ServicesPage,
});

const CONTACT_EMAIL = "contato@felicidadeparatodos.org";

const services = [
  {
    id: "diagnostico",
    title: "Diagnóstico Executivo de Prontidão",
    duration: "2-4 semanas",
    description:
      "Mapa de maturidade NR-1, gaps, riscos de implantação e plano 30/60/90 dias. Sem coleta de trabalhadores.",
    deliverables: [
      "Mapa de maturidade (6 eixos)",
      "Análise de gaps vs. ISO 45003",
      "Mapa de stakeholders",
      "Plano 30/60/90 dias",
      "Workshop executivo",
    ],
  },
  {
    id: "governanca",
    title: "Sprint de Governança e Implantação",
    duration: "4-6 semanas",
    description:
      "RACI, políticas, arquitetura de dados, privacy readiness e blueprint de implantação. Dados documentais e sintéticos.",
    deliverables: [
      "Matriz RACI customizada",
      "Política de governança",
      "Arquitetura de dados",
      "Privacy readiness (LGPD)",
      "Blueprint de implantação",
    ],
  },
  {
    id: "procurement",
    title: "Buyer Trust & Procurement Pack",
    duration: "1-2 semanas",
    description:
      "Pacote de evidências para procurement e due diligence técnica: segurança, fluxo de dados, compliance.",
    deliverables: [
      "Matriz de segurança",
      "Fluxo de dados documentado",
      "Checklist jurídico",
      "FAQ de segurança",
      "Plano de evidências",
    ],
  },
  {
    id: "design-partner",
    title: "Design Partner Sintético",
    duration: "6-8 semanas",
    description:
      "Codesign em ambiente demo: teste de UX, jornada de onboarding, Cockpit e feedback loop. Sem dados reais.",
    deliverables: [
      "Testes de UX com usuários",
      "Jornada de onboarding validada",
      "Feedback estruturado",
      "Roadmap compartilhado",
      "Relatório de codesign",
    ],
  },
  {
    id: "piloto-prep",
    title: "Preparação de Piloto Controlado",
    duration: "2-3 semanas",
    description:
      "Escopo, critérios de sucesso, stakeholders, readiness e arquitetura do piloto. Não inclui campanha real.",
    deliverables: [
      "Escopo e critérios de sucesso",
      "Mapa de stakeholders do piloto",
      "Plano de contingência",
      "Arquitetura do piloto",
      "Documentação de readiness",
    ],
  },
];

function ServicesPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Serviços de prontidão · disponíveis agora
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
        Jornada assistida de prontidão NR-1
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Serviços que podem ser contratados imediatamente, sem dados reais de trabalhadores. Cada
        entrega tem escopo, prazo, responsáveis e limitações claras — alinhados ao modelo de SaaS
        Assistido com claims prudentes.
      </p>

      <div className="mt-10 space-y-6">
        {services.map((s) => (
          <article
            key={s.id}
            className="rounded-2xl border border-border bg-card p-6 shadow-soft transition hover:shadow-elegant"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground">{s.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
              </div>
              <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                {s.duration}
              </span>
            </div>
            <ul className="mt-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {s.deliverables.map((d) => (
                <li key={d} className="text-sm text-muted-foreground">
                  ✓ {d}
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
                  `Interesse: ${s.title}`,
                )}&body=${encodeURIComponent(
                  `Olá! Tenho interesse no serviço "${s.title}". Minha organização é: `,
                )}`}
                className="inline-flex rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
              >
                Solicitar proposta
              </a>
            </div>
          </article>
        ))}
      </div>

      <section className="mt-12 rounded-2xl border border-border bg-muted/30 p-6">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Serviços condicionados (futuros)
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Piloto Controlado, SaaS Assistido e Self-service amplo dependem do fechamento dos gates
          operacionais (instrumento licenciado, staging comprovado, continuidade, billing live). O
          release check deve estar verde antes da liberação.
        </p>
      </section>

      <div className="mt-10 flex gap-4 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← Voltar ao início
        </Link>
        <Link to="/pricing" className="text-muted-foreground hover:underline">
          Planos
        </Link>
        <Link to="/terms" className="text-muted-foreground hover:underline">
          Termos
        </Link>
      </div>
    </main>
  );
}
