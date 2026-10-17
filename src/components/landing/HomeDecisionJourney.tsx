import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Building2, ChartNoAxesColumn, CheckCircle2, FileCheck2, HeartPulse, Layers3, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/landing/Reveal";
import { AskEstrategiaInline } from "@/components/landing/ConversionKit";
import { PLANS } from "@/lib/saas/plans";
import { formatBRL, SERVICE_PLAN_STORIES } from "@/lib/saas/services-pricing";

const WHO_SOURCE = "https://www.who.int/news/item/28-09-2022-who-and-ilo-call-for-new-measures-to-tackle-mental-health-issues-at-work";
const GALLUP_SOURCE = "https://www.gallup.com/workplace/321725/gallup-q12-meta-analysis-report.aspx";

export function ImpactEvidence() {
  return (
    <section id="risco" className="scroll-mt-28 border-b border-border bg-background">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Pessoas no centro · decisões com evidência</p>
          <h2 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-tight sm:text-5xl">O custo de não cuidar.<br /><span className="text-primary">A oportunidade de agir.</span></h2>
          <p className="mt-5 max-w-2xl leading-7 text-muted-foreground">Por trás dos indicadores estão pessoas, equipes e escolhas de gestão. Entender o cenário é o primeiro passo para transformar preocupação em uma agenda de cuidado.</p>
        </Reveal>
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <article className="group relative overflow-hidden rounded-lg border border-primary bg-primary p-7 text-primary-foreground shadow-elegant transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-gold motion-reduce:transform-none motion-reduce:transition-none sm:p-9">
            <div className="absolute inset-x-0 top-0 h-1 bg-gold" aria-hidden />
            <div className="flex items-center gap-3 text-sm font-semibold"><span className="flex size-9 items-center justify-center rounded-md bg-primary-foreground/10"><HeartPulse className="size-5 text-gold" /></span> O desafio global</div>
            <dl className="mt-8 grid gap-7 sm:grid-cols-2 sm:gap-0">
              <div className="sm:border-r sm:border-primary-foreground/20 sm:pr-7"><dt className="text-sm leading-5 text-primary-foreground/70">Produtividade perdida por ano</dt><dd className="mt-3 font-display text-4xl font-semibold text-primary-foreground">US$ 1 tri</dd><p className="mt-3 text-sm leading-6 text-primary-foreground/70">Estimativa mundial associada à depressão e à ansiedade.</p></div>
              <div className="sm:pl-7"><dt className="text-sm leading-5 text-primary-foreground/70">Dias de trabalho perdidos por ano</dt><dd className="mt-3 font-display text-4xl font-semibold text-primary-foreground">12 bilhões</dd><p className="mt-3 text-sm leading-6 text-primary-foreground/70">Impacto humano e econômico; não uma estimativa da sua empresa.</p></div>
            </dl>
            <a href={WHO_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex items-center gap-2 border-b border-primary-foreground/30 pb-1 text-xs font-semibold text-primary-foreground transition-colors hover:border-gold hover:text-gold">Fonte: OMS / OIT · 2022 <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none" /></a>
          </article>
          <article className="group relative overflow-hidden rounded-lg border border-border bg-card p-7 shadow-soft transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-elegant motion-reduce:transform-none motion-reduce:transition-none sm:p-9">
            <div className="absolute inset-x-0 top-0 h-1 bg-brand-green" aria-hidden />
            <div className="flex items-center gap-3 text-sm font-semibold"><span className="flex size-9 items-center justify-center rounded-md bg-accent"><ChartNoAxesColumn className="size-5 text-brand-green" /></span> Sinais de uma organização que floresce</div>
            <dl className="mt-8 grid grid-cols-2 gap-0"><div className="border-r border-border pr-5"><dt className="text-sm leading-5 text-muted-foreground">Produtividade em vendas</dt><dd className="mt-3 font-display text-4xl font-semibold text-primary">+18%</dd></div><div className="pl-5"><dt className="text-sm leading-5 text-muted-foreground">Lucratividade</dt><dd className="mt-3 font-display text-4xl font-semibold text-primary">+23%</dd></div></dl>
            <p className="mt-7 text-sm leading-6 text-muted-foreground">Diferenças observadas entre unidades no quartil superior e inferior de engajamento, na meta-análise Gallup de 2024. Associação não significa causalidade nem resultado garantido pelo app.</p>
            <a href={GALLUP_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 border-b border-primary/25 pb-1 text-xs font-semibold text-primary transition-colors hover:border-primary">Fonte e metodologia: Gallup Q12 · 2024 <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none" /></a>
          </article>
        </div>
        <div className="mt-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><p className="max-w-xl text-sm leading-6 text-muted-foreground"><strong className="text-foreground">Bem-estar é investimento em pessoas.</strong> A gestão de riscos psicossociais ajuda a organizar prioridades, responsabilidades e acompanhamento — sem prometer um retorno automático.</p><AskEstrategiaInline prompt="Como transformar esses indicadores globais em prioridades responsáveis para minha organização, sem presumir retorno financeiro?" /></div>
      </div>
    </section>
  );
}

const STEPS = [
  { icon: Users, title: "Entender o trabalho", question: "Onde precisamos de atenção?", body: "Escuta, contexto e diagnóstico para reconhecer fatores psicossociais sem reduzir pessoas a números.", output: "Entrega: leitura inicial e prioridades", href: "#prontidao", cta: "Avaliar minha prontidão" },
  { icon: ShieldCheck, title: "Organizar a resposta", question: "O que fazer, com quem e quando?", body: "Análise técnica e ações com responsáveis e prazos. A IA apoia; a decisão exige revisão humana.", output: "Entrega: plano de ação acompanhado", href: "#metodo", cta: "Conhecer o método" },
  { icon: FileCheck2, title: "Sustentar a evolução", question: "Como acompanhar e demonstrar?", body: "Indicadores e documentos de apoio conectam execução, aprendizado e evidências ao longo dos ciclos.", output: "Entrega: histórico e evidências revisáveis", href: "#evidencia", cta: "Explorar as evidências" },
];

export function DecisionJourney() {
  return (
    <section className="border-b border-border bg-surface-1">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <Reveal><p className="text-xs font-semibold uppercase tracking-widest text-primary">Uma jornada. Três decisões.</p><h2 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-tight">Da escuta ao cuidado.<br />Do cuidado à evidência.</h2><p className="mt-5 max-w-2xl leading-7 text-muted-foreground">Você não precisa resolver tudo de uma vez. Precisa enxergar o próximo passo e saber o que ele entrega.</p></Reveal>
        <ol className="mt-10 grid gap-6 lg:grid-cols-3">{STEPS.map((step, i) => { const bar = ["bg-primary", "bg-brand-green", "bg-gold"][i]; const tone = ["text-primary", "text-brand-green", "text-gold"][i]; return <li key={step.title} className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card p-7 shadow-soft transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-elegant motion-reduce:transform-none motion-reduce:transition-none"><div className={`absolute inset-x-0 top-0 h-1 ${bar}`} aria-hidden /><div className="flex items-center justify-between"><span className="flex size-12 items-center justify-center rounded-full border border-border bg-accent"><step.icon className={`size-6 ${tone}`} /></span><span className="font-display text-5xl font-semibold text-foreground/10 transition-colors group-hover:text-primary/25">0{i + 1}</span></div><p className={`mt-6 border-l-2 border-current pl-3 text-sm font-semibold italic ${tone}`}>{step.question}</p><h3 className="mt-3 font-display text-2xl font-semibold">{step.title}</h3><p className="mt-3 text-sm leading-7 text-muted-foreground">{step.body}</p><p className="mb-6 mt-6 flex items-start gap-2 rounded-lg border border-border bg-surface-1 p-3 text-sm font-medium"><CheckCircle2 className={`mt-0.5 size-4 shrink-0 ${tone}`} />{step.output}</p><Button asChild variant="outline" className="mt-auto w-full whitespace-normal group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"><a href={step.href}>{step.cta}<ArrowRight className="transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></a></Button></li>; })}</ol>
      </div>
    </section>
  );
}

export function SaasAccess() {
  return (
    <section id="solucoes" className="scroll-mt-28 border-y border-border bg-secondary/40">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <Reveal><p className="text-xs font-semibold uppercase tracking-widest text-primary">Serviços + plataforma SaaS</p><h2 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-tight sm:text-5xl">Apoio para começar.<br />Estrutura para continuar.</h2><p className="mt-5 max-w-2xl leading-7 text-muted-foreground">O serviço profissional ajuda a orientar a implantação. A assinatura proposta oferece acesso ao software dentro dos limites do plano. São escopos distintos, para uma decisão sem surpresas.</p></Reveal>
        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-y border-border py-5 text-sm"><span className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Serviços: escopo e revisão profissional</span><span className="flex items-center gap-2"><Layers3 className="size-4 text-primary" /> SaaS: recursos e capacidade de uso</span></div>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">{SERVICE_PLAN_STORIES.map(story => { const plan = PLANS[story.code]; const emphasized = story.code === "profissional"; return <article key={story.code} className={`group relative flex flex-col overflow-hidden rounded-lg border p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none sm:p-7 ${emphasized ? "border-primary bg-primary text-primary-foreground shadow-elegant hover:shadow-gold" : "border-border bg-card shadow-soft hover:border-primary/40 hover:shadow-elegant"}`}><div className={`absolute inset-x-0 top-0 h-1 ${story.code === "enterprise" ? "bg-gold" : "bg-brand-green"}`} aria-hidden /><div className="flex items-start justify-between gap-4"><p className={`min-h-10 text-xs font-semibold leading-5 ${emphasized ? "text-primary-foreground/70" : "text-primary"}`}>{story.cue}</p><Building2 className={`mt-0.5 size-5 shrink-0 ${emphasized ? "text-gold" : "text-primary/55"}`} /></div><h3 className={`mt-3 font-display text-3xl font-semibold ${emphasized ? "text-primary-foreground" : "text-foreground"}`}>{plan.name}</h3><p className={`mt-5 text-2xl font-semibold tabular-nums ${emphasized ? "text-primary-foreground" : "text-foreground"}`}>{story.code === "enterprise" ? "Sob proposta" : formatBRL(plan.monthlyPriceCents)}{story.code !== "enterprise" && <span className={`text-sm font-normal ${emphasized ? "text-primary-foreground/60" : "text-muted-foreground"}`}> /mês*</span>}</p><p className={`mt-4 min-h-16 text-sm leading-6 ${emphasized ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{story.description}</p><p className={`my-6 border-y py-4 text-sm font-medium ${emphasized ? "border-primary-foreground/15 text-primary-foreground" : "border-border text-foreground"}`}>{story.code === "enterprise" ? "Capacidade e escopo definidos em contrato" : `Até ${plan.limits.maxHeadcount.toLocaleString("pt-BR")} colaboradores · ${plan.limits.maxEstablishments} unidades`}</p><Button asChild variant={emphasized ? "secondary" : "outline"} className={`mt-auto w-full ${emphasized ? "border-primary-foreground bg-primary-foreground text-primary hover:bg-gold hover:text-gold-foreground" : "group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"}`}><Link to="/services" hash="planos">Explorar {plan.name}<ArrowRight className="transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></Link></Button></article>; })}</div>
        <p className="mt-5 max-w-3xl text-xs leading-6 text-muted-foreground">*Preços ilustrativos. Contratação automática ainda indisponível. Consultoria e responsabilidade técnica não incluídas. Operação real condicionada às aprovações científicas, operacionais e de privacidade.</p>
        <div className="mt-8 flex flex-col gap-4 sm:flex-row"><Button asChild size="lg"><Link to="/services">Comparar serviços e condições<ArrowRight /></Link></Button><Button asChild size="lg" variant="outline"><a href="#conselho">Solicitar conversa institucional<ArrowRight /></a></Button></div>
      </div>
    </section>
  );
}