import { createFileRoute, Link } from "@tanstack/react-router";
import { PLANS, type Plan } from "@/lib/saas/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Planos · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Planos da camada de apoio à gestão de fatores psicossociais. Demonstração com dados sintéticos; avaliação real depende de instrumento licenciado e revisão humana.",
      },
    ],
  }),
  component: PricingPage,
});

const WAITLIST_EMAIL = "contato@felicidadeparatodos.org";

function formatPrice(cents: number): string {
  if (cents === 0) return "Sob consulta";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

const FEATURE_LABELS: { key: keyof Plan["features"]; label: string }[] = [
  { key: "documents", label: "Documentos de apoio (rascunho)" },
  { key: "ai", label: "Assistente Sra. EstratégIA" },
  { key: "benchmark", label: "Benchmark setorial" },
  { key: "executiveDashboard", label: "Dashboard executivo 180°" },
  { key: "apiAccess", label: "Acesso à API" },
];

const PLAN_ORDER: Plan["code"][] = ["trial", "essencial", "profissional", "enterprise"];

function PricingPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Demonstração com dados sintéticos · billing não ativo nesta etapa
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">Planos</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        A plataforma é uma camada de apoio à gestão de fatores psicossociais: organiza o
        diagnóstico, apoia o plano de ação e a documentação, sempre com revisão humana. Os preços
        abaixo são ilustrativos. A avaliação com dados reais de trabalhadores depende de instrumento
        licenciado e revisão científica — enquanto isso, oferecemos acesso à demonstração e ao
        codesign.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {PLAN_ORDER.map((code) => {
          const plan = PLANS[code];
          const highlighted = code === "profissional";
          return (
            <div
              key={plan.code}
              className={`flex flex-col rounded-2xl border p-6 ${
                highlighted ? "border-primary shadow-lg ring-1 ring-primary/20" : "border-border"
              }`}
            >
              {highlighted && (
                <span className="mb-2 inline-block w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  Mais escolhido
                </span>
              )}
              <h2 className="font-display text-lg font-semibold text-foreground">{plan.name}</h2>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {formatPrice(plan.monthlyPriceCents)}
                {plan.monthlyPriceCents > 0 && (
                  <span className="text-sm font-normal text-muted-foreground">/mês</span>
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{plan.note}</p>

              <ul className="mt-4 space-y-2 text-sm">
                <li className="text-muted-foreground">
                  Até <strong>{plan.limits.maxHeadcount.toLocaleString("pt-BR")}</strong>{" "}
                  colaboradores
                </li>
                <li className="text-muted-foreground">
                  <strong>{plan.limits.maxActiveCycles}</strong> ciclo(s) ativo(s)
                </li>
                <li className="text-muted-foreground">
                  <strong>{plan.limits.maxEstablishments}</strong> estabelecimento(s)
                </li>
                {FEATURE_LABELS.map(({ key, label }) => (
                  <li
                    key={key}
                    className={
                      plan.features[key]
                        ? "text-foreground"
                        : "text-muted-foreground/40 line-through"
                    }
                  >
                    {plan.features[key] ? "✓" : "—"} {label}
                  </li>
                ))}
              </ul>

              <a
                href={`mailto:${WAITLIST_EMAIL}?subject=${encodeURIComponent(
                  `Interesse no plano ${plan.name}`,
                )}&body=${encodeURIComponent(
                  `Olá! Tenho interesse no plano ${plan.name}. Minha organização é: `,
                )}`}
                className={`mt-6 rounded-lg px-4 py-2 text-center text-sm font-semibold transition ${
                  highlighted
                    ? "bg-primary text-primary-foreground hover:opacity-90"
                    : "border border-border text-foreground hover:bg-muted"
                }`}
              >
                {code === "trial" ? "Testar demonstração" : "Solicitar acesso"}
              </a>
            </div>
          );
        })}
      </div>

      <section className="mt-12 rounded-2xl border border-border bg-muted/30 p-6">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Entrar na lista de espera
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          O self-service de assinatura será liberado após a conclusão dos requisitos de prontidão
          (instrumento licenciado, revisão científica e integração de cobrança). Deixe seu interesse
          e avisamos assim que abrir.
        </p>
        <a
          href={`mailto:${WAITLIST_EMAIL}?subject=${encodeURIComponent(
            "Lista de espera — NR-1 psicossocial",
          )}&body=${encodeURIComponent(
            "Olá! Quero entrar na lista de espera.\n\nOrganização:\nNº de colaboradores:\nSetor:\n",
          )}`}
          className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          Entrar na lista de espera
        </a>
      </section>

      <div className="mt-10 flex gap-4 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← Voltar ao início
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
