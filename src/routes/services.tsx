import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  Fingerprint,
  Layers3,
  LockKeyhole,
  RouteIcon,
  ShieldCheck,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import committeeImage from "@/assets/lp/comite.jpg";
import heroTeam from "@/assets/lp/services-hero-team.jpg";
import sstImage from "@/assets/lp/sst.jpg";
import rhImage from "@/assets/lp/rh.jpg";
import logo from "@/assets/ifpt-logo-full.png";
import darkLogo from "@/assets/ifpt-logo-services-dark.png.asset.json";
import { WaitlistForm } from "@/components/WaitlistForm";
import { Button } from "@/components/ui/button";
import { ServicePlans } from "@/components/landing/ServicePlans";
import { PLANS } from "@/lib/saas/plans";
import { formatBRL, simulatePlanPrice, type PricingPeriod, type ServicePlanCode } from "@/lib/saas/services-pricing";
import {
  getAvailableServices,
  type Service,
} from "@/lib/services-catalog";

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: "Serviços e planos NR-1 · Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Compare serviços de prontidão NR-1 e planos SaaS propostos. Entenda escopo, capacidade e investimento com transparência e orientação institucional.",
      },
      {
        property: "og:title",
        content: "Serviços e planos NR-1 · Instituto Felicidade Para Todos",
      },
      {
        property: "og:description",
        content:
          "Uma jornada de decisão para sua empresa: diagnóstico, governança, evidências e comparação transparente de planos SaaS.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Serviços de prontidão NR-1 · Instituto Felicidade Para Todos",
      },
      {
        name: "twitter:description",
        content:
          "Uma jornada assistida para preparar governança, decisões e evidências NR-1.",
      },
    ],
  }),
  component: ServicesPage,
});

const SERVICE_VISUALS: Record<
  string,
  { icon: typeof Target; outcome: string; cue: string; image: string; imageAlt: string }
> = {
  "diagnostico-prontidao": {
    icon: Target,
    outcome: "Sair da incerteza com prioridades executivas visíveis.",
    cue: "Escolha este ponto de partida quando a organização ainda precisa saber onde está.",
    image: committeeImage,
    imageAlt: "Comitê executivo analisando prioridades organizacionais",
  },
  "sprint-governanca": {
    icon: RouteIcon,
    outcome: "Transformar intenção em papéis, critérios e fluxo de implantação.",
    cue: "Avance para esta etapa quando já existe patrocínio e é hora de organizar a execução.",
    image: rhImage,
    imageAlt: "Liderança de pessoas conduzindo conversa de governança",
  },
  "buyer-trust": {
    icon: FileCheck2,
    outcome: "Responder à diligência com evidências organizadas e linguagem confiável.",
    cue: "Use esta entrega quando jurídico, compras ou compliance precisam avaliar a solução.",
    image: sstImage,
    imageAlt: "Profissional de segurança analisando evidências em uma tela",
  },
};

const DECISION_PATH = [
  {
    number: "01",
    title: "Compreender",
    text: "Torne visíveis maturidade, lacunas e dependências antes de investir energia na execução.",
    icon: Target,
  },
  {
    number: "02",
    title: "Preparar",
    text: "Organize responsáveis, privacidade, comunicação e critérios de abertura da campanha.",
    icon: Layers3,
  },
  {
    number: "03",
    title: "Comprovar",
    text: "Converta decisões em um conjunto rastreável de evidências para as áreas de controle.",
    icon: ClipboardCheck,
  },
];

function ServicesPage() {
  const available = getAvailableServices().filter((s) => s.layer === "A");
  const conditional = getAvailableServices().filter((s) => s.layer === "B");
  const [selection, setSelection] = useState<{ code: ServicePlanCode; period: PricingPeriod } | null>(null);
  const [serviceInterest, setServiceInterest] = useState("jornada-prontidao-nr1");
  const selectedPrice = selection ? simulatePlanPrice(selection.code, selection.period) : null;
  const selectionNote = selection && selectedPrice
    ? `Interesse no plano ${PLANS[selection.code].name}; simulação ${selection.period === "annual" ? "anual com hipótese de 15% de desconto" : "mensal"}; ${selection.code === "enterprise" ? "sob proposta" : `${formatBRL(selectedPrice.monthlyEquivalentCents)}/mês${selection.period === "annual" ? `; total anual ${formatBRL(selectedPrice.annualTotalCents)}` : ""}`}. Preços ilustrativos; disponibilidade e contratação sujeitas à proposta formal.`
    : `Visitante solicitou orientação sobre ${serviceInterest} na página de serviços.`;

  return (
    <main className="overflow-hidden bg-background">
      <header className="relative z-20 border-b border-primary-foreground/15 bg-primary">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="Instituto Felicidade Para Todos — início" className="min-w-0 shrink rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            <img src={darkLogo.url} width={248} height={91} alt="Instituto Felicidade Para Todos" className="h-auto w-44 max-w-full object-contain sm:w-52" />
          </Link>
          <nav className="flex items-center gap-2" aria-label="Navegação principal">
            <Button asChild variant="ghost" className="hidden text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground sm:inline-flex">
              <Link to="/">Início</Link>
            </Button>
            <Button asChild variant="outline" className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground hover:text-primary">
              <a href="#contato"><span className="sm:hidden">Conversar</span><span className="hidden sm:inline">Conversar com especialista</span><ArrowRight /></a>
            </Button>
          </nav>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-primary text-primary-foreground">
        <img
          src={heroTeam}
          alt="Equipe executiva liderada por uma mulher decidindo os próximos passos da gestão NR-1"
          fetchPriority="high"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_center]"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-primary via-primary/85 to-primary/10" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-primary/80 to-transparent" aria-hidden />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" aria-hidden />
        <div className="relative mx-auto flex max-w-7xl items-center px-5 py-14 sm:px-8 sm:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 border-l-2 border-gold pl-3 text-xs font-semibold uppercase tracking-widest text-primary-foreground/85">
              <ShieldCheck className="size-4 text-gold" />
              Prontidão e governança NR-1
            </div>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold leading-[1.08] sm:text-6xl lg:text-7xl">
              Serviços e planos<br />para gestão <span className="whitespace-nowrap">NR-1.</span>
            </h1>
            <p className="mt-5 max-w-2xl font-display text-2xl leading-snug text-primary-foreground sm:text-3xl">Da complexidade à clareza. Da decisão à evidência.</p>
            <p className="mt-4 max-w-xl text-base leading-7 text-primary-foreground/80">
              Prepare sua empresa com apoio especializado. Compare planos para sustentar a rotina, com escopo claro e responsabilidade técnica preservada.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 bg-gold px-6 text-gold-foreground shadow-gold hover:bg-gold/90">
                <a href="#planos">
                  Comparar planos <ArrowDown />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground hover:text-primary">
                <a href="#jornada">Encontrar meu ponto de partida</a>
              </Button>
            </div>
            <div className="mt-7 grid max-w-2xl grid-cols-3 border-y border-primary-foreground/20">
              {[
                ["Sem coleta real", "Comece com segurança"],
                ["Escopo explícito", "Saiba o que entra e o que não entra"],
                ["Evidência rastreável", "Prepare decisões auditáveis"],
              ].map(([title, text]) => (
                <div key={title} className="border-r border-primary-foreground/20 px-2 py-4 first:pl-0 last:border-r-0 sm:px-4">
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-1 hidden text-xs leading-5 text-primary-foreground/65 sm:block">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <nav aria-label="Explorar serviços e planos" className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-8">
          <span className="hidden text-xs font-semibold uppercase tracking-widest text-muted-foreground sm:block">Sua próxima decisão</span>
          <div className="flex flex-wrap gap-1">
            {[["#jornada", "01 · Jornada"], ["#servicos", "02 · Serviços"], ["#planos", "03 · Planos"], ["#contato", "04 · Contato"]].map(([href, label]) => <Button key={href} asChild variant="ghost" size="sm"><a href={href}>{label}</a></Button>)}
          </div>
        </div>
      </nav>

      <section id="jornada" className="border-b border-border bg-card py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Mapa de decisão</p>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
                Você não precisa resolver tudo de uma vez.
              </h2>
              <p className="mt-5 max-w-lg leading-7 text-muted-foreground">
                Primeiro, entenda o cenário. Depois, prepare a execução. Por fim, organize as evidências. Cada etapa tem uma pergunta clara e uma entrega que apoia a próxima decisão.
              </p>
            </div>
            <ol className="grid gap-4 md:grid-cols-3">
              {DECISION_PATH.map((step) => {
                const Icon = step.icon;
                return (
                  <li key={step.number} className="group relative overflow-hidden rounded-2xl border border-border bg-background p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-soft motion-reduce:transition-none sm:p-7">
                    <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold to-primary opacity-0 transition-opacity group-hover:opacity-100" />
                    <div className="flex items-center justify-between">
                      <span className="font-display text-4xl text-gold">{step.number}</span>
                      <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground shadow-soft"><Icon className="size-5" /></span>
                    </div>
                    <h3 className="mt-8 text-lg font-semibold text-foreground">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section id="servicos" className="scroll-mt-8 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Disponíveis agora · Camada A</p>
            <h2 className="mt-3 font-display text-4xl font-semibold text-foreground sm:text-5xl">
              Apoio especializado para destravar o próximo passo.
            </h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">
              Você não precisa contratar tudo de uma vez. Comece pela dúvida que mais bloqueia a
              organização e avance somente quando houver clareza para o próximo passo.
            </p>
          </div>

          <div className="mt-12 space-y-8">
            {available.map((service, index) => (
              <ServiceStory key={service.id} service={service} index={index} onSelect={() => { setSelection(null); setServiceInterest(service.id); }} />
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-secondary/60 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div className="lg:sticky lg:top-8">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">Escolha orientada</p>
              <h2 className="mt-3 font-display text-4xl font-semibold text-foreground">
                Qual conversa sua organização precisa ter agora?
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                Reconheça o cenário mais próximo. O ponto de partida certo reduz retrabalho,
                sobrecarga de informação e decisões prematuras.
              </p>
            </div>
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="hidden grid-cols-[1fr_0.8fr_0.7fr] border-b border-border bg-primary px-6 py-4 text-xs font-semibold uppercase tracking-widest text-primary-foreground md:grid">
                <span>Sinal percebido</span><span>Comece por</span><span>Você recebe</span>
              </div>
              {[
                ["“Não sabemos nosso nível de prontidão.”", "A1 · Diagnóstico", "Prioridades 30/60/90"],
                ["“Cada área entende seu papel de um jeito.”", "A2 · Governança", "RACI + readiness gate"],
                ["“Compras e jurídico pediram evidências.”", "A3 · Buyer Trust", "Evidence Pack"],
              ].map((row, index) => (
                <div key={row[0]} className="grid gap-3 border-b border-border px-6 py-5 last:border-b-0 md:grid-cols-[1fr_0.8fr_0.7fr] md:items-center">
                  <p className="font-display text-lg font-medium text-foreground">{row[0]}</p>
                  <p className="text-sm font-semibold text-primary"><span className="mr-2 md:hidden">Comece por:</span>{row[1]}</p>
                  <p className="text-sm text-muted-foreground"><span className="mr-2 font-semibold text-foreground md:hidden">Você recebe:</span>{row[2]}</p>
                  {index < 2 && <ArrowDown className="hidden" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-warning/15 px-3 py-1 text-xs font-semibold text-foreground">
                <LockKeyhole className="size-3.5 text-warning" /> Ciclo completo · disponível
              </div>
              <h2 className="mt-5 font-display text-4xl font-semibold text-foreground">
                Avaliação, plano e acompanhamento com o COPSOQ II-Br.
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                Os serviços da Camada B dão continuidade ao ciclo, com instrumento licenciado e revisado
                cientificamente. Cada ciclo abre com comunicado, consentimento e proteção de anonimato.
              </p>
              <div className="mt-7 border-l-2 border-warning pl-4">
                <p className="text-sm font-semibold text-foreground">Princípio de segurança</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Resultados só aparecem por grupos com 5 ou mais respostas, sempre com revisão humana.
                </p>
              </div>
            </div>
            <div className="space-y-3">
              {conditional.map((service, index) => (
                <ConditionalService key={service.id} service={service} index={index} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <ServicePlans onSelect={(code, period) => { setSelection({ code, period }); setServiceInterest("plataforma-saas"); }} />

      <section id="contato" className="scroll-mt-8 bg-primary py-20 text-primary-foreground sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold">Próximo passo seguro</p>
            <h2 className="mt-3 font-display text-4xl font-semibold sm:text-5xl">
              Uma escolha bem orientada começa com o seu contexto.
            </h2>
            <p className="mt-5 max-w-xl leading-7 text-primary-foreground/75">
              Conte o porte, o momento e o que mais precisa avançar. Nosso próximo passo é alinhar escopo e condições — não empurrar uma contratação antes da hora.
            </p>
            <ul className="mt-8 space-y-4 text-sm">
              {[
                "Leitura inicial do contexto da organização",
                "Recomendação do primeiro passo mais coerente",
                "Escopo, prazo e limitações apresentados com transparência",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-gold" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-card p-5 text-card-foreground shadow-elegant sm:p-8">
            <div className="mb-6 flex items-start gap-3 border-b border-border pb-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <UsersRound className="size-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Solicitar contato institucional</h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Leva menos de dois minutos. Você revisa tudo antes de enviar.
                </p>
              </div>
            </div>
            {(selection || serviceInterest !== "jornada-prontidao-nr1") && <div className="mb-5 border-l-2 border-primary bg-secondary/50 p-4" role="status"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Interesse selecionado</p><p className="mt-2 text-sm font-semibold">{selection ? `${PLANS[selection.code].name} · ${selection.period === "annual" ? "Simulação anual" : "Referência mensal"}` : available.find((service) => service.id === serviceInterest)?.title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Sua escolha acompanha a solicitação. Condições finais dependem da proposta formal.</p></div>}
            <WaitlistForm
              source="services_page"
              planInterest={selection?.code}
              serviceInterest={serviceInterest}
              contextNote={selectionNote}
            />
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-card py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 sm:px-8 md:flex-row md:items-center md:justify-between">
          <img src={logo} alt="Instituto Felicidade Para Todos" className="h-12 w-auto self-start" />
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <Link to="/" className="transition hover:text-foreground">Início</Link>
            <Link to="/pricing" className="transition hover:text-foreground">Planos</Link>
            <Link to="/terms" className="transition hover:text-foreground">Termos</Link>
            <Link to="/privacy" className="transition hover:text-foreground">Privacidade</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

function ServiceStory({ service, index, onSelect }: { service: Service; index: number; onSelect: () => void }) {
  const visual = SERVICE_VISUALS[service.id];
  if (!visual) return null;
  const Icon = visual.icon;
  const reversed = index % 2 === 1;

  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card shadow-soft">
      <div className="grid lg:grid-cols-12">
        <div className={`relative min-h-72 lg:col-span-5 lg:min-h-full ${reversed ? "lg:order-2" : ""}`}>
          <img src={visual.image} alt={visual.imageAlt} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-transparent to-transparent" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 p-6 text-primary-foreground">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest">
              <Sparkles className="size-4 text-gold" /> Resultado esperado
            </div>
            <p className="mt-2 font-display text-2xl font-medium leading-tight">{visual.outcome}</p>
          </div>
        </div>
        <div className={`p-6 sm:p-8 lg:col-span-7 lg:p-10 ${reversed ? "lg:order-1" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Icon className="size-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">{service.code} · {service.subtitle}</p>
                <h3 className="mt-2 font-display text-3xl font-semibold text-foreground">{service.title}</h3>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">
              <Clock3 className="size-3.5" /> {service.duration}
            </span>
          </div>

          <p className="mt-6 max-w-3xl leading-7 text-muted-foreground">{service.description}</p>
          <div className="mt-6 flex items-start gap-3 rounded-md bg-accent p-4 text-accent-foreground">
            <Fingerprint className="mt-0.5 size-5 shrink-0 text-primary" />
            <p className="text-sm font-medium leading-6">{visual.cue}</p>
          </div>

          <div className="mt-8 grid gap-7 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-foreground">O que você leva</p>
              <ul className="mt-4 space-y-3">
                {service.deliverables.slice(0, 4).map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
                    <Check className="mt-1 size-4 shrink-0 text-success" /> {item}
                  </li>
                ))}
              </ul>
              {service.deliverables.length > 4 && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-primary">Ver todos os {service.deliverables.length} entregáveis</summary>
                  <ul className="mt-3 space-y-2 pl-1 text-muted-foreground">
                    {service.deliverables.slice(4).map((item) => <li key={item}>• {item}</li>)}
                  </ul>
                </details>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-foreground">Para começar com clareza</p>
              <ul className="mt-4 space-y-3">
                {service.prerequisites.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
                    <CircleCheck className="mt-1 size-4 shrink-0 text-primary" /> {item}
                  </li>
                ))}
              </ul>
              <details className="mt-4 border-t border-border pt-4 text-sm">
                <summary className="cursor-pointer font-semibold text-muted-foreground">Limites explícitos do escopo</summary>
                <ul className="mt-3 space-y-2 text-muted-foreground">
                  {service.limitations.map((item) => <li key={item}>— {item}</li>)}
                </ul>
              </details>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Investimento de referência</p>
              <p className="mt-1 text-base font-semibold text-foreground">{service.investmentNote}</p>
            </div>
            <Button asChild>
              <a href="#contato" onClick={onSelect}>Avaliar este escopo <ArrowRight /></a>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ConditionalService({ service, index }: { service: Service; index: number }) {
  return (
    <details className="group rounded-lg border border-border bg-card p-5 open:shadow-soft sm:p-6">
      <summary className="flex cursor-pointer list-none items-center gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted font-display text-lg font-semibold text-muted-foreground">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-widest text-muted-foreground">{service.code} · {service.duration}</span>
          <span className="mt-1 block text-lg font-semibold text-foreground">{service.title}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180" />
      </summary>
      <div className="mt-5 border-t border-border pt-5">
        <p className="text-sm leading-6 text-muted-foreground">{service.description}</p>
        <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-foreground">Entregáveis futuros</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {service.deliverables.map((item) => <li key={item}>• {item}</li>)}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-foreground">Gates necessários</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {service.prerequisites.map((item) => <li key={item}>• {item}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </details>
  );
}