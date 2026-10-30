import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  Clock3,
  FileCheck2,
  Fingerprint,
  Layers3,
  LockKeyhole,
  RouteIcon,
  ShieldCheck,
  Target,
  UsersRound,
} from "lucide-react";
import committeeImage from "@/assets/lp/comite.jpg";
import sstImage from "@/assets/lp/sst.jpg";
import rhImage from "@/assets/lp/rh.jpg";
import logo from "@/assets/ifpt-logo-full.png";
import { WaitlistForm } from "@/components/WaitlistForm";
import {
  CATALOG,
  formatCents,
  formatReferenceInvestment,
  getConditionalServices,
  getDefinedLayerAServices,
  getJourneyInvestmentSummary,
  toGatedServiceView,
  type AvailableCode,
  type AvailableService,
  type ConditionalService,
} from "@/lib/services-catalog";
import { CURRENT_AUTHORIZATION } from "@/lib/commercial-authorization";
import { resolvePublicAvailability } from "@/lib/commercial-availability";
import { absoluteUrl } from "@/lib/seo";

const CANONICAL_URL = absoluteUrl("/services");
const JOURNEY_TITLE = "Jornada de Prontidão e Governança NR-1";
const STAGE_LABELS = {
  compreender: "Compreender",
  preparar: "Preparar",
  comprovar: "Comprovar",
} as const;

const SERVICE_MEDIA: Record<
  AvailableCode,
  { icon: typeof Target; image: string; imageAlt: string }
> = {
  A1: {
    icon: Target,
    image: committeeImage,
    imageAlt: "Pessoas reunidas para definir prioridades organizacionais",
  },
  A2: {
    icon: RouteIcon,
    image: rhImage,
    imageAlt: "Liderança organizando responsabilidades e decisões",
  },
  A3: {
    icon: FileCheck2,
    image: sstImage,
    imageAlt: "Profissional revisando documentação de uma diligência",
  },
};

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: `${JOURNEY_TITLE} · Instituto Felicidade Para Todos` },
      {
        name: "description",
        content:
          "Jornada assistida e progressiva para compreender prontidão, preparar governança e organizar evidências, com escopo, limites e gates explícitos.",
      },
      {
        property: "og:title",
        content: `${JOURNEY_TITLE} · Instituto Felicidade Para Todos`,
      },
      {
        property: "og:description",
        content:
          "A1 é o ponto de entrada recomendado; A2 prepara a próxima decisão e A3 apoia diligência de compras, jurídico e compliance.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: CANONICAL_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: JOURNEY_TITLE },
      {
        name: "twitter:description",
        content: "Uma jornada assistida com investimento de referência e limites declarados.",
      },
    ],
    links: [{ rel: "canonical", href: CANONICAL_URL }],
  }),
  component: ServicesPage,
});

function ServicesPage() {
  const available = getDefinedLayerAServices();
  const conditional = getConditionalServices();
  const availability = resolvePublicAvailability(
    CURRENT_AUTHORIZATION,
    new Date(),
    import.meta.env.VITE_BUILD_COMMIT || null,
  );
  const a1 = CATALOG.A1;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Link to="/" aria-label="Instituto Felicidade Para Todos — início">
            <img src={logo} alt="Instituto Felicidade Para Todos" className="h-9 w-auto" />
          </Link>
          <nav className="flex items-center gap-3" aria-label="Navegação principal">
            <Link
              to="/"
              className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline"
            >
              Início
            </Link>
            {/* Hidden below sm like "Início": at 390 px it would wrap the CTA to three lines
                and leave the first-fold contract 3 px of margin instead of 19. The footer
                link below is the way in on a phone. */}
            <Link
              to="/login"
              className="hidden text-sm text-muted-foreground hover:text-foreground sm:inline"
            >
              Entrar
            </Link>
            <a
              href="#contato"
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Conversar sobre o ponto de partida
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="border-b border-border bg-primary text-primary-foreground">
          {/* Below sm the hero is spaced tighter (block-level eyebrow, 24 px and 20 px leading):
              with an Arial-metric font the last #services-hero-* box ends 41 px above the 844 px
              fold of the first-viewport contract. From sm up each of these classes restores the
              previous value, so the tablet and desktop layouts are unchanged. */}
          <div className="mx-auto max-w-7xl px-5 pt-1 pb-0 sm:px-8 sm:py-8 lg:py-10">
            <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.72fr)] lg:items-start lg:gap-12">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground/80 sm:inline-flex">
                  <ShieldCheck className="size-4 text-gold" aria-hidden="true" />
                  Oferta assistida e progressiva
                </p>
                <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-tight sm:text-5xl">
                  {JOURNEY_TITLE}
                </h1>
                <p
                  id="services-hero-problem"
                  className="mt-3 max-w-2xl text-base leading-6 text-primary-foreground/85 sm:text-lg sm:leading-7"
                >
                  Quando a organização ainda não sabe se está pronta para avançar, a jornada
                  transforma incerteza em uma sequência de decisões, responsáveis e evidências.
                </p>
                <p className="mt-2 max-w-2xl text-sm leading-5 text-primary-foreground/70 sm:leading-6">
                  Sem checkout, cobrança ou promessa de contratação automática: o primeiro passo
                  comercial é uma conversa institucional.
                </p>
              </div>

              <div className="rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 p-3 shadow-soft sm:p-5">
                <div
                  id="services-hero-a1"
                  className="flex flex-wrap items-center gap-2 text-sm font-semibold"
                >
                  <span className="rounded-full bg-gold px-2.5 py-1 text-xs text-gold-foreground">
                    A1 · recomendado
                  </span>
                  <span>{a1.title}</span>
                </div>
                <p className="mt-1 text-xs leading-4 sm:text-sm sm:leading-6 text-primary-foreground/80">
                  {a1.description}
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:text-sm">
                  <div
                    id="services-hero-receipt"
                    className="rounded-lg bg-primary-foreground/10 p-2.5"
                  >
                    <dt className="text-xs text-primary-foreground/65">Primeiro recebimento</dt>
                    <dd className="mt-1 font-semibold">{a1.deliverables[0]}</dd>
                  </div>
                  <div className="rounded-lg bg-primary-foreground/10 p-2.5">
                    <dt className="text-xs text-primary-foreground/65">Prazo de referência</dt>
                    <dd className="mt-1 flex items-center gap-1 font-semibold">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      {a1.duration}
                    </dd>
                  </div>
                  <div
                    id="services-hero-reference"
                    className="rounded-lg bg-primary-foreground/10 p-2.5"
                  >
                    <dt className="text-xs text-primary-foreground/65">Investimento</dt>
                    <dd className="mt-1 font-semibold">
                      A partir de {formatReferenceInvestment(a1)}
                    </dd>
                  </div>
                  <div
                    id="services-hero-limit"
                    className="rounded-lg bg-primary-foreground/10 p-2.5"
                  >
                    <dt className="text-xs text-primary-foreground/65">Limite de referência</dt>
                    <dd className="mt-1 font-semibold">Até {a1.maxCollaborators} colaboradores</dd>
                  </div>
                </dl>
                <p
                  id="services-availability"
                  className="mt-2 text-xs leading-4 text-primary-foreground/80"
                >
                  {availability === "interest_only"
                    ? "Registre interesse; escopo e disponibilidade serão confirmados."
                    : "Conversa assistida disponível para confirmação de escopo."}
                </p>
                <p
                  id="services-gates-summary"
                  className="mt-1 text-[11px] leading-4 text-primary-foreground/70"
                >
                  B1–B4 continuam condicionados a gates operacionais e científicos; não há oferta
                  pública dessas fases antes de liberação documentada.
                </p>
                <p
                  id="services-hero-data-boundary"
                  className="mt-1 text-[11px] font-medium leading-4 text-gold"
                >
                  Demonstração somente com dados sintéticos; não inserir dados reais de
                  trabalhadores.
                </p>
                <a
                  id="services-hero-cta"
                  href="#contato"
                  className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-md bg-gold px-4 py-2 text-sm font-semibold text-gold-foreground transition hover:bg-gold/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  Conversar sobre o ponto de partida{" "}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        <section id="jornada" className="border-b border-border bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Mapa da jornada
            </p>
            <h2 className="mt-3 max-w-3xl font-display text-3xl font-semibold sm:text-4xl">
              Compreender, preparar e comprovar — na ordem certa.
            </h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {available.map((service, index) => {
                const Icon = SERVICE_MEDIA[service.code].icon;
                return (
                  <li
                    key={service.code}
                    className="rounded-xl border border-border bg-background p-5 shadow-soft"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-3xl text-primary/35">0{index + 1}</span>
                      <Icon className="size-6 text-primary" aria-hidden="true" />
                    </div>
                    <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-primary">
                      {service.code}
                    </p>
                    <h3 className="mt-1 text-xl font-semibold">{STAGE_LABELS[service.stage]}</h3>
                    <p className="mt-2 text-sm font-medium text-muted-foreground">
                      {service.subtitle}
                    </p>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      {service.selectionCue}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section className="py-16 sm:py-20" aria-labelledby="comparison-title">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Comparação rápida
            </p>
            <h2
              id="comparison-title"
              className="mt-3 font-display text-3xl font-semibold sm:text-4xl"
            >
              Uma visão para escolher sem ruído.
            </h2>
            <div className="mt-8 hidden overflow-x-auto rounded-xl border border-border md:block">
              <table className="w-full min-w-[850px] text-left text-sm">
                <caption className="sr-only">Comparação entre A1, A2 e A3</caption>
                <thead className="bg-primary text-primary-foreground">
                  <tr>
                    <th scope="col" className="p-4">
                      Etapa
                    </th>
                    <th scope="col" className="p-4">
                      Quando escolher
                    </th>
                    <th scope="col" className="p-4">
                      Você recebe
                    </th>
                    <th scope="col" className="p-4">
                      Prazo
                    </th>
                    <th scope="col" className="p-4">
                      Referência
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {available.map((service) => (
                    <ComparisonRow key={service.code} service={service} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-6 grid gap-4 md:hidden">
              {available.map((service) => (
                <ComparisonCard key={service.code} service={service} />
              ))}
            </div>
          </div>
        </section>

        <section
          className="border-y border-border bg-secondary/50 py-16 sm:py-20"
          aria-labelledby="details-title"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Escopo e limites
            </p>
            <h2
              id="details-title"
              className="mt-3 max-w-3xl font-display text-3xl font-semibold sm:text-4xl"
            >
              O que entra, o que precisa estar pronto e o que não entra.
            </h2>
            <div className="mt-8 grid gap-5 lg:grid-cols-3">
              {available.map((service) => (
                <ServiceDetail key={service.code} service={service} />
              ))}
            </div>
          </div>
        </section>

        <section id="investimento" className="py-16 sm:py-20" aria-labelledby="investment-title">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Investimento
            </p>
            <h2
              id="investment-title"
              className="mt-3 font-display text-3xl font-semibold sm:text-4xl"
            >
              Valores de referência da jornada.
            </h2>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              Os valores abaixo são “a partir de”, derivados do catálogo, e dependem da confirmação
              de escopo. Não são preço fechado, promoção, desconto, economia ou média de mercado.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {available.map((service) => (
                <article
                  key={service.code}
                  className="rounded-xl border border-border bg-card p-5 shadow-soft"
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                    {service.code} · {STAGE_LABELS[service.stage]}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold">{service.subtitle}</h3>
                  <p className="mt-4 text-2xl font-semibold">
                    A partir de {formatReferenceInvestment(service)}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Escopo e disponibilidade confirmados em conversa institucional.
                  </p>
                </article>
              ))}
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {getJourneyInvestmentSummary().map((summary) => (
                <div
                  key={summary.label}
                  className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-5"
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                    Referência estimada · {summary.label}
                  </p>
                  <p className="mt-2 text-xl font-semibold">
                    A partir de {formatCents(summary.totalCents)}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {summary.qualification}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          className="border-y border-border bg-card py-16 sm:py-20"
          aria-labelledby="fit-title"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Adequação
              </p>
              <h2 id="fit-title" className="mt-3 font-display text-3xl font-semibold sm:text-4xl">
                Para quem esta conversa faz sentido.
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                A jornada é indicada para organizações que precisam alinhar decisão executiva,
                responsáveis e diligência sem começar por uma fase condicionada.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {[
                "Há um sponsor ou interlocutor executivo para organizar a decisão.",
                "As áreas de pessoas, SST, jurídico ou compliance precisam de um mesmo mapa.",
                "A organização consegue compartilhar documentos e reservar tempo para entrevistas.",
                "O porte acima do limite de referência ainda pode registrar interesse, com escopo a confirmar.",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-lg border border-border p-4 text-sm leading-6"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="py-16 sm:py-20" aria-labelledby="security-title">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-5 md:grid-cols-3">
              <div className="md:col-span-1">
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                  Segurança e privacidade
                </p>
                <h2 id="security-title" className="mt-3 font-display text-3xl font-semibold">
                  Limites claros protegem a decisão.
                </h2>
              </div>
              <div className="grid gap-4 md:col-span-2 sm:grid-cols-2">
                <BoundaryCard
                  icon={LockKeyhole}
                  title="Demonstração sintética"
                  text="A jornada A1–A3 não coleta dados reais de trabalhadores. Não insira esse tipo de dado no formulário ou na demonstração."
                />
                <BoundaryCard
                  icon={Fingerprint}
                  title="Sem anonimato absoluto"
                  text="A proposta não promete anonimato absoluto. Controles e limitações precisam ser avaliados no escopo e na documentação aplicável."
                />
                <BoundaryCard
                  icon={Layers3}
                  title="Sem garantia de resultado"
                  text="A jornada organiza decisões e evidências; não garante conformidade, aprovação, resultado financeiro ou aceitação por uma autoridade."
                />
                <BoundaryCard
                  icon={FileCheck2}
                  title="Diligência responsável"
                  text="A3 organiza material para procurement, jurídico e compliance; não é certificação, auditoria independente ou parecer jurídico."
                />
              </div>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              Consulte também a{" "}
              <Link to="/privacy" className="text-primary underline">
                Política de Privacidade
              </Link>{" "}
              e os{" "}
              <Link to="/terms" className="text-primary underline">
                Termos de Uso
              </Link>
              .
            </p>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-muted-foreground">
              Para a referência normativa, consulte a{" "}
              <a
                href="https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes/nr-1"
                className="text-primary underline"
                rel="noreferrer"
              >
                página oficial vigente da NR-1 no Ministério do Trabalho e Emprego
              </a>
              . A referência não substitui revisão jurídica, profissional ou documental do escopo.
            </p>
          </div>
        </section>

        <section
          className="border-y border-border bg-secondary/50 py-16 sm:py-20"
          aria-labelledby="conditional-title"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-full bg-warning/15 px-3 py-1 text-xs font-semibold">
                <LockKeyhole className="size-3.5 text-warning" aria-hidden="true" /> Fases
                condicionadas
              </p>
              <h2
                id="conditional-title"
                className="mt-4 font-display text-3xl font-semibold sm:text-4xl"
              >
                B1–B4 só aparecem como continuidade possível.
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                Cada fase abaixo permanece visível para explicar a arquitetura, mas não tem preço,
                duração comercial, contrato ou CTA de contratação. Qualquer avanço depende de gates
                operacionais e científicos documentados.
              </p>
            </div>
            <div className="mt-8 grid gap-3 lg:grid-cols-2">
              {conditional.map((service, index) => (
                <ConditionalService key={service.code} service={service} index={index} />
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20" aria-labelledby="faq-title">
          <div className="mx-auto max-w-4xl px-5 sm:px-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Perguntas frequentes
            </p>
            <h2 id="faq-title" className="mt-3 font-display text-3xl font-semibold sm:text-4xl">
              O que costuma precisar de confirmação.
            </h2>
            <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-card">
              <FaqItem
                question="A1 é obrigatório?"
                answer="A1 é o ponto de entrada recomendado. A2 pode considerar evidência equivalente somente após validação em qualificação assistida; sem essa validação, o diagnóstico continua sendo o caminho indicado."
              />
              <FaqItem
                question="Como devo ler os valores?"
                answer="São valores de referência apresentados a partir do catálogo. As somas são apenas referências estimadas e ficam sujeitas à confirmação de escopo; não representam preço fechado, desconto ou economia."
              />
              <FaqItem
                question="A3 é uma auditoria ou certificação?"
                answer="Não. A3 é um complemento documental para diligência de procurement, jurídico e compliance. Não substitui auditoria independente, certificação ou parecer jurídico."
              />
              <FaqItem
                question="Por que B1–B4 não têm preço?"
                answer="Essas fases dependem de gates operacionais e científicos que ainda não estão liberados para contratação pública. A demonstração permanece sintética e não aceita dados reais de trabalhadores."
              />
              <FaqItem
                question="Qual é o próximo passo hoje?"
                answer="Registre interesse no formulário. O Instituto fará contato institucional para confirmar contexto, escopo e disponibilidade, sem promessa de prazo ou contratação automática."
              />
            </div>
          </div>
        </section>

        <section
          id="contato"
          className="bg-primary py-16 text-primary-foreground sm:py-20"
          aria-labelledby="contact-title"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gold">
                Próximo passo
              </p>
              <h2
                id="contact-title"
                className="mt-3 font-display text-3xl font-semibold sm:text-4xl"
              >
                Converse sobre o ponto de partida.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-6 text-primary-foreground/80">
                Conte apenas o contexto necessário para uma primeira qualificação. Não envie
                respostas, informações de saúde ou identificadores de trabalhadores.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "A1 recomendado quando ainda falta um mapa de prontidão.",
                  "A2 somente após A1 ou evidência equivalente validada.",
                  "A3 opcional para diligência de compras, jurídico e compliance.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-card p-5 text-card-foreground shadow-elegant sm:p-8">
              <div className="mb-6 flex items-start gap-3 border-b border-border pb-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <UsersRound className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold">Solicitar contato institucional</h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Revise as informações antes de enviar.
                  </p>
                </div>
              </div>
              <WaitlistForm
                source="services_page"
                serviceInterest="jornada-prontidao-nr1"
                contextNote="Interesse na Jornada de Prontidão e Governança NR-1."
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-9">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 sm:px-8 md:flex-row md:items-center md:justify-between">
          <img
            src={logo}
            alt="Instituto Felicidade Para Todos"
            className="h-10 w-auto self-start"
          />
          <nav
            className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"
            aria-label="Links institucionais"
          >
            <Link to="/" className="hover:text-foreground">
              Início
            </Link>
            <a href="#investimento" className="hover:text-foreground">
              Investimento da jornada
            </a>
            <Link to="/terms" className="hover:text-foreground">
              Termos
            </Link>
            <Link to="/privacy" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/login" className="hover:text-foreground">
              Entrar
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function ComparisonRow({ service }: { service: AvailableService }) {
  return (
    <tr>
      <th scope="row" className="p-4 align-top font-semibold">
        <span className="text-primary">{service.code}</span>
        <span className="mt-1 block">{service.subtitle}</span>
      </th>
      <td className="p-4 align-top text-muted-foreground">{service.selectionCue}</td>
      <td className="p-4 align-top text-muted-foreground">{service.outcome}</td>
      <td className="p-4 align-top text-muted-foreground">{service.duration}</td>
      <td className="p-4 align-top font-semibold">
        A partir de {formatReferenceInvestment(service)}
      </td>
    </tr>
  );
}

function ComparisonCard({ service }: { service: AvailableService }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        {service.code} · {service.subtitle}
      </p>
      <p className="mt-3 text-sm font-semibold">Quando escolher</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{service.selectionCue}</p>
      <p className="mt-3 text-sm font-semibold">Você recebe</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{service.outcome}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Prazo</dt>
          <dd className="font-semibold">{service.duration}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Referência</dt>
          <dd className="font-semibold">A partir de {formatReferenceInvestment(service)}</dd>
        </div>
      </dl>
    </article>
  );
}

function ServiceDetail({ service }: { service: AvailableService }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        {service.code} · {service.title}
      </p>
      <h3 className="mt-2 text-xl font-semibold">{service.subtitle}</h3>
      <div className="mt-5">
        <p className="text-xs font-semibold uppercase tracking-widest">Entregáveis</p>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          {service.deliverables.map((item) => (
            <li key={item} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <details className="mt-5 border-t border-border pt-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
          Pré-requisitos <ChevronDown className="size-4" aria-hidden="true" />
        </summary>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          {service.prerequisites.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      </details>
      <details className="mt-4 border-t border-border pt-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
          Limites explícitos <ChevronDown className="size-4" aria-hidden="true" />
        </summary>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          {service.limitations.map((item) => (
            <li key={item}>— {item}</li>
          ))}
        </ul>
      </details>
    </article>
  );
}

function BoundaryCard({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof LockKeyhole;
  title: string;
  text: string;
}) {
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <Icon className="size-5 text-primary" aria-hidden="true" />
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}

function ConditionalService({ service, index }: { service: ConditionalService; index: number }) {
  const view = toGatedServiceView(service);
  return (
    <details
      data-service-code={view.code}
      className="group rounded-xl border border-border bg-card p-5 open:shadow-soft sm:p-6"
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted font-display text-lg font-semibold text-muted-foreground">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {view.code}
          </span>
          <span className="mt-1 block text-lg font-semibold">{view.title}</span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="mt-5 border-t border-border pt-5">
        <p className="text-sm leading-6 text-muted-foreground">{view.description}</p>
        <p className="mt-4 rounded-lg bg-warning/10 p-3 text-sm font-medium leading-6">
          {view.gateNote}
        </p>
        <p className="mt-3 text-sm font-medium text-primary">{view.dataBoundary}</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest">Pré-requisitos</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {view.prerequisites.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest">Limites publicados</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {view.limitations.map((item) => (
                <li key={item}>— {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  return (
    <details className="group p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {question}
        <ChevronDown
          className="size-4 shrink-0 transition group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{answer}</p>
    </details>
  );
}
