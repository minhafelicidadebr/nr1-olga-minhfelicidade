import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, ChartNoAxesColumn, CheckCircle2, FileCheck2, HeartPulse, Layers3, ShieldCheck, Users } from "lucide-react";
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
        <div className="mt-10 grid border-y border-border lg:grid-cols-2">
          <div className="py-8 lg:pr-10">
            <div className="flex items-center gap-2 text-sm font-semibold"><HeartPulse className="size-5 text-primary" /> O desafio global</div>
            <dl className="mt-7 grid gap-6 sm:grid-cols-2">
              <div><dt className="text-sm text-muted-foreground">Produtividade perdida por ano</dt><dd className="mt-2 font-display text-4xl font-semibold">US$ 1 tri</dd><p className="mt-3 text-sm leading-6 text-muted-foreground">Estimativa mundial associada à depressão e à ansiedade.</p></div>
              <div><dt className="text-sm text-muted-foreground">Dias de trabalho perdidos por ano</dt><dd className="mt-2 font-display text-4xl font-semibold">12 bilhões</dd><p className="mt-3 text-sm leading-6 text-muted-foreground">Impacto humano e econômico; não uma estimativa da sua empresa.</p></div>
            </dl>
            <a href={WHO_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-primary underline underline-offset-4">Fonte: OMS / OIT · 2022 <ArrowUpRight className="size-3.5" /></a>
          </div>
          <div className="border-t border-border py-8 lg:border-l lg:border-t-0 lg:pl-10">
            <div className="flex items-center gap-2 text-sm font-semibold"><ChartNoAxesColumn className="size-5 text-brand-green" /> Sinais de uma organização que floresce</div>
            <dl className="mt-7 grid grid-cols-2 gap-6"><div><dt className="text-sm text-muted-foreground">Produtividade em vendas</dt><dd className="mt-2 font-display text-4xl font-semibold text-primary">+18%</dd></div><div><dt className="text-sm text-muted-foreground">Lucratividade</dt><dd className="mt-2 font-display text-4xl font-semibold text-primary">+23%</dd></div></dl>
            <p className="mt-5 text-sm leading-6 text-muted-foreground">Diferenças observadas entre unidades no quartil superior e inferior de engajamento, na meta-análise Gallup de 2024. Associação não significa causalidade nem resultado garantido pelo app.</p>
            <a href={GALLUP_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-primary underline underline-offset-4">Fonte e metodologia: Gallup Q12 · 2024 <ArrowUpRight className="size-3.5" /></a>
          </div>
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
        <ol className="mt-10 grid gap-8 lg:grid-cols-3">{STEPS.map((step, i) => <li key={step.title} className="border-t-2 border-primary/30 pt-6"><div className="flex items-center justify-between"><step.icon className="size-6 text-primary" /><span className="font-display text-3xl text-primary/60">0{i + 1}</span></div><p className="mt-5 text-xs font-medium text-primary">{step.question}</p><h3 className="mt-2 font-display text-2xl font-semibold">{step.title}</h3><p className="mt-4 min-h-24 text-sm leading-7 text-muted-foreground">{step.body}</p><p className="mt-4 flex items-start gap-2 text-sm font-medium"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />{step.output}</p><Button asChild variant="link" className="mt-4 h-auto whitespace-normal px-0 text-left"><a href={step.href}>{step.cta}<ArrowRight /></a></Button></li>)}</ol>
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
        <div className="mt-8 grid gap-5 lg:grid-cols-3">{SERVICE_PLAN_STORIES.map(story => { const plan = PLANS[story.code]; return <article key={story.code} className="flex flex-col rounded-lg border border-border bg-card p-6"><p className="min-h-10 text-xs leading-5 text-primary">{story.cue}</p><h3 className="mt-2 font-display text-3xl font-semibold">{plan.name}</h3><p className="mt-5 text-2xl font-semibold tabular-nums">{story.code === "enterprise" ? "Sob proposta" : formatBRL(plan.monthlyPriceCents)}{story.code !== "enterprise" && <span className="text-sm font-normal text-muted-foreground"> /mês*</span>}</p><p className="mt-4 min-h-16 text-sm leading-6 text-muted-foreground">{story.description}</p><p className="my-5 border-t border-border pt-4 text-sm">{story.code === "enterprise" ? "Capacidade e escopo definidos em contrato" : `Até ${plan.limits.maxHeadcount.toLocaleString("pt-BR")} colaboradores · ${plan.limits.maxEstablishments} unidades`}</p><Button asChild variant="outline" className="mt-auto w-full"><Link to="/services" hash="planos">Explorar {plan.name}<ArrowRight /></Link></Button></article>; })}</div>
        <p className="mt-5 max-w-3xl text-xs leading-6 text-muted-foreground">*Preços ilustrativos. Contratação automática ainda indisponível. Consultoria e responsabilidade técnica não incluídas. Operação real condicionada às aprovações científicas, operacionais e de privacidade.</p>
        <div className="mt-8 flex flex-col gap-4 sm:flex-row"><Button asChild size="lg"><Link to="/services">Comparar serviços e condições<ArrowRight /></Link></Button><Button asChild size="lg" variant="outline"><a href="#conselho">Solicitar conversa institucional<ArrowRight /></a></Button></div>
      </div>
    </section>
  );
}