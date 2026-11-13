import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, FileCheck2, LockKeyhole, ShieldCheck } from "lucide-react";
import heroImage from "@/assets/lp/hero-ceo.jpg";
import logoMark from "@/assets/ifpt-mark.png";
import { getDefinedLayerAServices } from "@/lib/services-catalog";
import { absoluteUrl } from "@/lib/seo";

const TITLE = "Jornada de Prontidão e Governança NR-1 · Instituto Felicidade Para Todos";
const DESCRIPTION =
  "Uma jornada assistida para compreender prontidão, preparar governança e organizar evidências, com dados sintéticos e limites explícitos.";
const CANONICAL_URL = absoluteUrl("/");

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: CANONICAL_URL },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: CANONICAL_URL }],
  }),
  component: LandingPage,
});

function LandingPage() {
  const services = getDefinedLayerAServices();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            to="/"
            className="flex items-center gap-3"
            aria-label="Instituto Felicidade Para Todos — início"
          >
            <img src={logoMark} alt="" width={40} height={40} className="size-9" />
            <span className="hidden text-sm font-semibold sm:inline">
              Instituto Felicidade Para Todos
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-sm" aria-label="Navegação principal">
            <Link
              to="/como-funciona"
              className="hidden text-muted-foreground hover:text-foreground sm:inline"
            >
              Como funciona
            </Link>
            <Link to="/services" className="text-muted-foreground hover:text-foreground">
              Serviços
            </Link>
            <Link to="/login" className="text-muted-foreground hover:text-foreground">
              Entrar
            </Link>
            <Link
              to="/services"
              hash="contato"
              className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground hover:opacity-90"
            >
              Conversar <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden bg-primary text-primary-foreground">
          <img
            src={heroImage}
            alt="Pessoas reunidas para uma decisão organizacional"
            width={1600}
            height={1000}
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-primary/75" aria-hidden="true" />
          <div className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary-foreground/75">
                <ShieldCheck className="size-4 text-gold" aria-hidden="true" /> Clareza antes da
                execução
              </p>
              <h1 className="mt-5 font-display text-4xl font-semibold leading-tight sm:text-6xl">
                Decisões de prontidão precisam de uma sequência confiável.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-primary-foreground/80 sm:text-lg">
                A Jornada de Prontidão e Governança NR-1 ajuda a organização a compreender o ponto
                de partida, preparar responsáveis e organizar evidências sem começar por uma fase
                que ainda depende de gates.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/services"
                  hash="contato"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-gold px-5 py-3 text-sm font-semibold text-gold-foreground hover:bg-gold/90"
                >
                  Conversar sobre o ponto de partida{" "}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/services"
                  className="inline-flex items-center justify-center rounded-md border border-primary-foreground/30 px-5 py-3 text-sm font-semibold hover:bg-primary-foreground/10"
                >
                  Conhecer a jornada
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-border bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-5 md:grid-cols-3">
              <Boundary
                icon={LockKeyhole}
                title="Demonstração sintética"
                text="A superfície pública não pede nem aceita dados reais de trabalhadores."
              />
              <Boundary
                icon={ShieldCheck}
                title="Gates visíveis"
                text="As fases futuras dependem de gates operacionais e científicos documentados."
              />
              <Boundary
                icon={FileCheck2}
                title="Escopo declarado"
                text="Entregáveis, prazo de referência, investimento e limites ficam claros antes da conversa."
              />
            </div>
          </div>
        </section>

        <section
          className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"
          aria-labelledby="journey-title"
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Uma oferta, três decisões
          </p>
          <h2
            id="journey-title"
            className="mt-3 max-w-3xl font-display text-3xl font-semibold sm:text-4xl"
          >
            Comece pelo que a organização precisa saber agora.
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {services.map((service) => (
              <article
                key={service.code}
                className="rounded-xl border border-border bg-card p-5 shadow-soft"
              >
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                  {service.code}
                </p>
                <h3 className="mt-2 text-xl font-semibold">{service.title}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  {service.description}
                </p>
                <p className="mt-4 flex items-start gap-2 text-sm font-medium">
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success"
                    aria-hidden="true"
                  />
                  {service.outcome}
                </p>
              </article>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to="/services"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Ver escopo e investimento <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <p className="text-sm text-muted-foreground">A1 é o ponto de entrada recomendado.</p>
          </div>
        </section>

        <section
          className="border-y border-border bg-secondary/50 py-16 sm:py-20"
          aria-labelledby="boundary-title"
        >
          <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 md:grid-cols-2 md:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Responsabilidade e limites
              </p>
              <h2 id="boundary-title" className="mt-3 font-display text-3xl font-semibold">
                Organizar evidências não substitui a responsabilidade da organização.
              </h2>
            </div>
            <ul className="space-y-3 text-sm leading-6 text-muted-foreground">
              <li>• A jornada não produz diagnóstico individual, laudo ou PGR.</li>
              <li>
                • Não há promessa de conformidade, resultado financeiro ou aceitação por autoridade.
              </li>
              <li>• O formulário é o único próximo passo comercial público nesta etapa.</li>
              <li>
                • Consulte a{" "}
                <Link to="/privacy" className="text-primary underline">
                  Política de Privacidade
                </Link>{" "}
                e os{" "}
                <Link to="/terms" className="text-primary underline">
                  Termos de Uso
                </Link>
                .
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>Instituto Felicidade Para Todos</span>
          <nav className="flex flex-wrap gap-4" aria-label="Links institucionais">
            <Link to="/como-funciona">Como funciona</Link>
            <Link to="/services">Jornada de serviços</Link>
            <Link to="/privacy">Privacidade</Link>
            <Link to="/terms">Termos</Link>
            <Link to="/login">Entrar</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Boundary({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof LockKeyhole;
  title: string;
  text: string;
}) {
  return (
    <article className="rounded-xl border border-border bg-background p-5">
      <Icon className="size-5 text-primary" aria-hidden="true" />
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}
