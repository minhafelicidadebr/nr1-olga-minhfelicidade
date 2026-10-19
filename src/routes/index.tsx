import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  ChartNoAxesColumn,
  CheckCircle2,
  FileCheck2,
  Fingerprint,
  Gauge,
  HeartPulse,
  Lock,
  Menu,
  Quote,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";

import logoFooter from "@/assets/ifpt-logo-footer.png.asset.json";
import logoMark from "@/assets/ifpt-mark.png";
import heroCeo from "@/assets/lp/hero-ceo.jpg";
import imgColaborador from "@/assets/lp/colaborador.jpg";
import imgSst from "@/assets/lp/sst.jpg";
import imgRh from "@/assets/lp/rh.jpg";
import imgComite from "@/assets/lp/comite.jpg";

import { WaitlistForm } from "@/components/WaitlistForm";
import { PublicEstrategIAChat } from "@/components/landing/PublicEstrategIAChat";
import {
  AskEstrategiaInline,
  ExitInvite,
  ReadinessQuiz,
  ReadingProgress,
  StickyConversionBar,
} from "@/components/landing/ConversionKit";
import { Reveal } from "@/components/landing/Reveal";
import { Button } from "@/components/ui/button";
import { ImpactEvidence, DecisionJourney, SaasAccess } from "@/components/landing/HomeDecisionJourney";

const TITLE = "Gestão NR-1, cuidado e evidências · Instituto Felicidade Para Todos";
const DESCRIPTION =
  "Conheça a jornada de gestão de riscos psicossociais: escuta, análise com revisão humana, ações e evidências. Explore serviços profissionais e planos SaaS propostos.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
    ],
  }),
  component: LandingPage,
});

// ─────────────────────────────────────────────────────────────────────────────
// Conteúdo
// ─────────────────────────────────────────────────────────────────────────────

const NAV = [
  { href: "#risco", label: "Por que cuidar" },
  { href: "#ecossistema", label: "Ecossistema" },
  { href: "#metodo", label: "Método" },
  { href: "#evidencia", label: "Evidência" },
  { href: "#roi", label: "ROI" },
  { href: "/services", label: "Serviços", route: true },
  { href: "#solucoes", label: "Planos SaaS" },
];

const TICKER = [
  "Escuta responsável",
  "Revisão técnica humana",
  "Plano de ação com responsáveis",
  "Evidências para acompanhar a evolução",
  "Privacidade desde a concepção",
];

const PERSONAS = [
  {
    img: imgColaborador,
    tag: "Colaborador",
    title: "Sua voz importa. Sem conta no painel.",
    body: "Recebe um código ou QR, conversa com a Sra. EstratégIA e responde o COPSOQ II. Não acessa painel algum: a resposta entra agregada, com k-anonimato ≥ 5.",
    bullets: ["Acesso por código/QR", "Resultados por agregação", "Conversa guiada, escala visual"],
    accent: "var(--brand-teal)",
  },
  {
    img: imgSst,
    tag: "SST · Psicologia",
    title: "Do sinal ao risco, com revisão humana obrigatória.",
    body: "Recebe o mapa por dimensão e setor, contextualiza pela AEP e valida probabilidade × severidade. O sistema propõe; o profissional habilitado decide.",
    bullets: ["Matriz 5×5 auditável", "Contexto AEP", "Assinatura profissional"],
    accent: "var(--brand-orange)",
  },
  {
    img: imgRh,
    tag: "RH · Gestor",
    title: "Plano de ação com dono, prazo e evidência.",
    body: "Cada dimensão crítica vira medidas na hierarquia de controles NR-1/ISO 45003, com responsável, cronograma e comprovação de eficácia.",
    bullets: ["Hierarquia de controles", "Responsável e prazo", "Acompanhamento de eficácia"],
    accent: "var(--brand-green)",
  },
  {
    img: imgComite,
    tag: "CEO · Conselho",
    title: "Uma tela para responder ao conselho.",
    body: "Heatmap setor × dimensão, evolução por ciclo e dossiê pronto para auditoria, jurídico e procurement — sem depender de planilhas paralelas.",
    bullets: ["Painel executivo", "Comparativo por ciclo", "Dossiê de evidências"],
    accent: "var(--gold)",
  },
];

const PHASES = [
  {
    code: "F1",
    icon: ScanEye,
    title: "Diagnóstico",
    lead: "COPSOQ II (curto e médio)",
    body: "Instrumento derivado da validação da Universidade de Aveiro. Coleta por setor e turno, agregação protegida com k-anonimato ≥ 5.",
    note: "Licença e aprovação científica pendentes — demonstração até o gate.",
  },
  {
    code: "F2",
    icon: Gauge,
    title: "Risco",
    lead: "Matriz AIHA 5×5",
    body: "Cruza probabilidade × severidade por dimensão psicossocial e produz nível 1–5 rastreável, com critérios de tolerabilidade documentados.",
    note: "Score não é risco final: exige revisão técnica humana.",
  },
  {
    code: "F3",
    icon: HeartPulse,
    title: "Plano de ação",
    lead: "Hierarquia de controles",
    body: "Medidas por dimensão alinhadas a NR-1, ISO 45003 e Guia MTE 2026, com dono, prazo, orçamento e verificação de eficácia.",
    note: "Acompanhamento contínuo por ciclo PDCA.",
  },
  {
    code: "F4",
    icon: FileCheck2,
    title: "Evidência",
    lead: "Fábrica de documentos",
    body: "Nove documentos auditáveis gerados com identidade institucional, hash de verificação e trilha imutável de eventos.",
    note: "Exportação consolidada em pacote único.",
  },
];

const DOCS = [
  "DRPS — Diagnóstico de Riscos Psicossociais",
  "PGR-NR1 — texto inserível",
  "RA-NR1 — Relatório de Análise",
  "Plano de Ação NR-1",
  "Inventário de Riscos Psicossociais",
  "Carta de Comunicação aos Trabalhadores",
  "Política de Saúde Mental",
  "Mapa de Calor por Unidade",
  "Relatório de Evolução",
];

const INSTITUTIONAL = [
  { value: "+110.000", label: "lideranças e colaboradores na pesquisa FIB" },
  { value: "+219", label: "municípios impactados" },
  { value: "+700", label: "instituições e organizações" },
  { value: "+1.300", label: "projetos classificados por ODS" },
];

const TRUST = [
  { icon: Lock, t: "LGPD por desenho", s: "Bases legais, retenção e minimização documentadas" },
  { icon: Fingerprint, t: "K-anonimato ≥ 5", s: "Supressão de recortes pequenos para reduzir reidentificação" },
  { icon: BadgeCheck, t: "Trilha imutável", s: "Eventos encadeados por hash de verificação" },
  { icon: Building2, t: "Isolamento por tenant", s: "RLS e separação de dados por organização" },
];

const FAQ = [
  {
    q: "Isto substitui o meu PGR ou emite laudo?",
    a: "Não. A plataforma organiza o diagnóstico, apoia a análise e gera documentos auditáveis. O inventário e o PGR permanecem sob responsabilidade e assinatura de profissional habilitado.",
  },
  {
    q: "Como garantem que o colaborador responde com sinceridade?",
    a: "O colaborador nunca cria conta nem acessa painel: entra por código/QR, responde em fluxo conversacional e os dados só existem agregados, com k-anonimato ≥ 5. A comunicação prévia aos trabalhadores faz parte do pacote.",
  },
  {
    q: "Em quanto tempo temos algo apresentável ao conselho?",
    a: "O Diagnóstico Executivo de Prontidão entrega mapa de maturidade, riscos de implantação e plano 30/60/90 em 2 a 4 semanas, sem coletar dados de trabalhadores.",
  },
  {
    q: "Qual o estágio atual do produto?",
    a: "Pré-lançamento operacional controlado. Os módulos são demonstrados com dados sintéticos; campanhas reais de coleta dependem de gates científicos e operacionais aprovados.",
  },
  {
    q: "O que procurement e jurídico recebem?",
    a: "Buyer Trust & Procurement Pack: arquitetura de dados, matriz de segurança (RLS, isolamento), documentação de privacidade, FAQ jurídico e limites declarados por escrito.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────

function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <ReadingProgress />
      <SkipLink />
      <Nav />
      <main id="conteudo">
        <Hero />
        <Ticker />
        <div className="border-b border-border bg-surface-1"><dl className="mx-auto grid max-w-7xl grid-cols-2 gap-5 px-5 py-7 sm:grid-cols-4 sm:px-8">{INSTITUTIONAL.map(s => <div key={s.label}><dt className="font-display text-xl font-semibold text-primary">{s.value}</dt><dd className="mt-1 text-xs leading-5 text-muted-foreground">{s.label}</dd></div>)}</dl></div>
        <ImpactEvidence />
        <DecisionJourney />
        <Ecosystem />
        <Method />
        <Evidence />
        <Institutional />
        <SaasAccess />
        <Readiness />
        <Roi />
        <Limits />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      <PublicEstrategIAChat />
      <StickyConversionBar />
      <ExitInvite />
    </div>
  );
}

function Readiness() {
  return (
    <section id="prontidao" className="mx-auto max-w-3xl px-5 py-20 sm:px-8 lg:py-24">
      <Reveal>
        <ReadinessQuiz />
      </Reveal>
    </section>
  );
}

function SkipLink() {
  return (
    <a
      href="#conteudo"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
    >
      Ir para o conteúdo
    </a>
  );
}

function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-ink-border bg-ink/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <img src={logoMark} alt="" width={40} height={40} className="h-8 w-8" />
          <span className="min-w-0 leading-tight">
            <span className="block font-display text-[15px] font-semibold tracking-tight text-ink-foreground">
              Instituto Felicidade Para Todos
            </span>
            <span className="hidden text-[10px] uppercase tracking-[0.18em] text-ink-muted sm:block">
              Governança psicossocial · NR-1
            </span>
          </span>
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 xl:flex">
          {NAV.map((l) =>
            l.route ? (
              <Link
                key={l.href}
                to={l.href}
                className="rounded-full px-3 py-2 text-[13px] font-medium text-ink-muted transition hover:bg-white/5 hover:text-ink-foreground"
              >
                {l.label}
              </Link>
            ) : (
              <a
                key={l.href}
                href={l.href}
                className="rounded-full px-3 py-2 text-[13px] font-medium text-ink-muted transition hover:bg-white/5 hover:text-ink-foreground"
              >
                {l.label}
              </a>
            ),
          )}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/login"
            className="hidden rounded-full border border-ink-border px-4 py-2 text-[13px] font-medium text-ink-foreground transition hover:bg-white/10 sm:inline-flex"
          >
            Entrar
          </Link>
          <a
            href="#conselho"
            className="hidden items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-[13px] font-semibold text-gold-foreground shadow-gold transition hover:brightness-105 md:inline-flex"
          >
            Falar com o Instituto
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-ink-border text-ink-foreground transition hover:bg-white/10 xl:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-ink-border bg-ink px-5 pb-4 xl:hidden">
          <nav id="mobile-nav" aria-label="Mobile" className="grid gap-1 pt-2">
            {NAV.map((l) =>
              l.route ? (
                <Link
                  key={l.href}
                  to={l.href}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm text-ink-muted hover:bg-white/5 hover:text-ink-foreground"
                >
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm text-ink-muted hover:bg-white/5 hover:text-ink-foreground"
                >
                  {l.label}
                </a>
              ),
            )}
            <div className="mt-2 grid gap-2 border-t border-ink-border pt-3 sm:hidden">
              <Link
                to="/login"
                onClick={() => setOpen(false)}
                className="rounded-full border border-ink-border px-4 py-2.5 text-center text-sm font-medium text-ink-foreground"
              >
                Entrar
              </Link>
              <a
                href="#conselho"
                onClick={() => setOpen(false)}
                className="rounded-full bg-gold px-4 py-2.5 text-center text-sm font-semibold text-gold-foreground"
              >
                Falar com o Instituto
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-ink text-ink-foreground">
      <img src={heroCeo} alt="Executiva em ambiente corporativo" width={1600} height={1200} fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[66%_center] sm:object-[62%_center] lg:object-center" />
      <div className="absolute inset-0 cinematic-veil" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12 lg:py-14">
        <div className="max-w-2xl">
          <Reveal><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-ink-muted"><img src={logoMark} alt="" width={20} height={20} className="size-5" /> Instituto Felicidade Para Todos</p>
            <h1 className="mt-6 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">Gestão NR-1.<br /><span className="text-gold">Pessoas no centro.</span><br />Decisões com evidência.</h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-ink-muted">Da escuta às prioridades. Do plano de ação às evidências. Organize a gestão de riscos psicossociais com apoio da plataforma e revisão humana.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Button asChild size="lg" className="h-auto min-h-12 whitespace-normal bg-gold px-6 py-3 text-gold-foreground hover:bg-gold/90"><a href="#prontidao">Entender por onde começar<ArrowRight /></a></Button><Button asChild size="lg" variant="outline" className="h-auto min-h-12 whitespace-normal border-ink-border bg-ink/40 px-6 py-3 text-ink-foreground hover:bg-ink/70 hover:text-ink-foreground"><a href="#solucoes">Explorar serviços e planos<ArrowUpRight /></a></Button></div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-muted"><span className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-gold" /> Revisão humana</span><span className="flex items-center gap-1.5"><Lock className="size-4 text-gold" /> Privacidade no processo</span><span className="flex items-center gap-1.5"><FileCheck2 className="size-4 text-gold" /> Evidências revisáveis</span></div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Ticker() {
  const items = [...TICKER, ...TICKER];
  return (
    <div className="ticker-mask overflow-hidden border-y border-border bg-surface-1 py-3">
      <div className="flex w-max animate-marquee gap-10 pr-10">
        {items.map((t, i) => (
          <span
            key={i}
            className="flex items-center gap-3 whitespace-nowrap text-[12px] font-medium uppercase tracking-[0.12em] text-muted-foreground"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-brand" aria-hidden />
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

function SectionHead({
  kicker,
  title,
  lead,
  invert = false,
}: {
  kicker: string;
  title: React.ReactNode;
  lead?: string;
  invert?: boolean;
}) {
  return (
    <div className="max-w-3xl">
      <span
        className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${invert ? "text-gold" : "text-primary"}`}
      >
        {kicker}
      </span>
      <h2
        className={`mt-4 font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-[2.7rem] ${invert ? "text-ink-foreground" : "text-foreground"}`}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`mt-5 text-[15px] leading-relaxed text-pretty sm:text-base ${invert ? "text-ink-muted" : "text-muted-foreground"}`}
        >
          {lead}
        </p>
      )}
    </div>
  );
}

function Ecosystem() {
  return (
    <section
      id="ecossistema"
      className="ecosystem-band relative overflow-hidden text-ink-foreground"
    >
      <div className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid gap-8 border-b border-ink-border pb-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
          <Reveal>
            <SectionHead
              invert
              kicker="Ecossistema operacional"
              title="Quatro perfis, um fluxo. Cada um vê exatamente o que precisa."
              lead="A arquitetura de papéis sustenta a confiança do dado: quem responde não acessa painel, quem analisa não vê indivíduo e quem decide recebe contexto agregado."
            />
          </Reveal>
          <Reveal delay={100}>
            <div className="border-l border-gold/50 pl-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
                Separação por desenho
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Coleta, análise, decisão e governança operam com acessos próprios e uma única trilha
                de evidências.
              </p>
            </div>
          </Reveal>
        </div>

        <ol
          className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-ink-border bg-ink-border lg:grid-cols-4"
          aria-label="Fluxo dos perfis"
        >
          {PERSONAS.map((persona, index) => (
            <li key={persona.tag} className="bg-ink px-4 py-4 sm:px-5">
              <div className="flex items-center gap-3">
                <span className="font-display text-lg font-semibold text-gold">0{index + 1}</span>
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {persona.tag}
                </span>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {PERSONAS.map((p, i) => (
            <Reveal key={p.tag} delay={i * 80}>
              <article className="group h-full overflow-hidden rounded-3xl border border-ink-border bg-ink-2/60 backdrop-blur transition duration-500 hover:-translate-y-1 hover:border-white/25">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <img
                    src={p.img}
                    alt={`${p.tag} — ${p.title}`}
                    loading="lazy"
                    width={1200}
                    height={750}
                    className="h-full w-full object-cover transition duration-[900ms] group-hover:scale-[1.05]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-ink via-ink/35 to-transparent"
                    aria-hidden
                  />
                  <span
                    className="absolute left-5 top-5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink"
                    style={{ backgroundColor: p.accent }}
                  >
                    {p.tag}
                  </span>
                </div>
                <div className="p-7">
                  <h3 className="font-display text-xl font-semibold leading-snug text-ink-foreground">
                    {p.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">{p.body}</p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {p.bullets.map((b) => (
                      <li
                        key={b}
                        className="rounded-full border border-ink-border px-3 py-1 text-[11px] text-ink-muted"
                      >
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Method() {
  return (
    <section id="metodo" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
      <Reveal>
        <SectionHead
          kicker="Método em quatro fases"
          title="Entender, priorizar, agir e acompanhar."
          lead="Cada etapa responde a uma pergunta e organiza uma entrega. O software apoia o processo; a análise e a validação permanecem com profissionais responsáveis."
        />
      </Reveal>

      <ol className="relative mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <span
          aria-hidden
          className="pointer-events-none absolute left-[12%] right-[12%] top-[3.1rem] hidden h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent lg:block"
        />
        {PHASES.map((p, i) => (
          <Reveal key={p.code} delay={i * 90} as="li">
            <div className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-soft transition duration-500 hover:-translate-y-1 hover:border-primary/40 hover:shadow-elegant motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-7">
              <span aria-hidden className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-gradient-to-r from-primary to-gold transition-transform duration-700 group-hover:scale-x-100 motion-reduce:transition-none" />
              <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/10 opacity-0 blur-2xl transition-opacity duration-700 group-hover:opacity-100" />
              <div className="relative flex items-center justify-between">
                <span className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-elegant ring-4 ring-card transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none">
                  <p.icon className="h-5 w-5" />
                </span>
                <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 font-display text-xs font-semibold tracking-widest text-foreground">
                  {p.code} · {String(i + 1).padStart(2, "0")}/04
                </span>
              </div>
              <h3 className="relative mt-6 font-display text-xl font-semibold text-foreground">{p.title}</h3>
              <p className="relative mt-1 inline-flex w-fit rounded-md bg-primary/10 px-2 py-0.5 text-[13px] font-medium text-primary">{p.lead}</p>
              <p className="relative mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              <p className="relative mt-6 flex items-start gap-2 rounded-2xl border border-border bg-secondary/60 p-3 text-[12px] leading-snug text-foreground/80">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {p.note}
              </p>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

function Evidence() {
  return (
    <section id="evidencia" className="border-y border-border bg-surface-1">
      <div className="mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-28">
        <Reveal>
          <SectionHead
            kicker="Evidência auditável"
            title="Evidências para orientar a gestão, não apenas preencher uma pasta."
            lead="Documentos de apoio com identidade institucional e mecanismos de rastreabilidade. Organize o histórico para revisão técnica, auditoria e diálogo com o conselho — sem tratar um documento gerado como garantia de conformidade."
          />
          <ul className="mt-9 grid gap-2.5 sm:grid-cols-2">
            {DOCS.map((d) => (
              <li
                key={d}
                className="flex items-start gap-2.5 rounded-2xl border border-border bg-card px-4 py-3 text-[13px] leading-snug text-foreground shadow-soft"
              >
                <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {d}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/services"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:brightness-110"
            >
              Ver catálogo de serviços <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition hover:bg-secondary"
            >
              Planos e condições
            </Link>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="grid gap-4 sm:grid-cols-2">
            {TRUST.map((t) => (
              <div
                key={t.t}
                className="rounded-3xl border border-border bg-card p-6 shadow-soft transition hover:shadow-elegant"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <t.icon className="h-4.5 w-4.5" />
                </span>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">{t.t}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{t.s}</p>
              </div>
            ))}
            <div className="sm:col-span-2 rounded-3xl border border-primary/25 bg-secondary p-6">
              <Quote className="h-5 w-5 text-primary" />
              <p className="mt-4 font-display text-lg leading-snug text-foreground text-pretty">
                “O que protege a empresa não é o número. É a cadeia de decisão documentada que levou
                àquele número.”
              </p>
              <p className="mt-3 text-[12px] uppercase tracking-widest text-muted-foreground">
                Princípio de governança · Instituto Felicidade Para Todos
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Institutional() {
  return (
    <section className="relative overflow-hidden bg-ink text-ink-foreground">
      <img
        src={imgComite}
        alt="Comitê executivo analisando relatório institucional impresso em sala de reunião"
        loading="lazy"
        width={1600}
        height={1008}
        className="absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/40"
        aria-hidden
      />
      <div className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHead
            invert
            kicker="Lastro institucional"
            title="Não é um dashboard. É a extensão digital de um instituto."
            lead="O Instituto Felicidade Para Todos conduz há anos pesquisa aplicada de bem-estar e Felicidade Interna Bruta com organizações, municípios e universidades. A plataforma é a operacionalização desse acervo dentro da NR-1."
          />
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {INSTITUTIONAL.map((s, i) => (
            <Reveal key={s.label} delay={i * 80}>
              <div className="glass-ink h-full rounded-3xl p-7">
                <span className="font-display text-3xl font-semibold text-gradient-gold">
                  {s.value}
                </span>
                <p className="mt-3 text-[13px] leading-snug text-ink-muted">{s.label}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

function Roi() {
  const [headcount, setHeadcount] = useState(800);
  const [salary, setSalary] = useState(4500);
  const [absence, setAbsence] = useState(3.2);
  const [turnover, setTurnover] = useState(18);

  const result = useMemo(() => {
    const payroll = headcount * salary * 13;
    const absenceCost = payroll * (absence / 100);
    const turnoverCost = headcount * (turnover / 100) * salary * 3;
    const presenteeism = payroll * 0.05;
    const total = absenceCost + turnoverCost + presenteeism;
    return { payroll, absenceCost, turnoverCost, presenteeism, total, recover: total * 0.15 };
  }, [headcount, salary, absence, turnover]);

  return (
    <section id="roi" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
      <Reveal>
        <SectionHead
          kicker="Calculadora executiva"
          title="Explore cenários. Não confunda estimativa com diagnóstico."
          lead="Simulação simplificada com os valores que você informa e hipóteses explícitas: folha de 13 salários, reposição de 3 salários e presenteísmo de 5%. Os custos não são atribuídos automaticamente à saúde mental e podem se sobrepor."
        />
      </Reveal>

      <div className="mt-14 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <Reveal>
          <div className="rounded-3xl border border-border bg-card p-7 shadow-soft sm:p-9">
            <div className="grid gap-8 sm:grid-cols-2">
              <RangeField
                label="Colaboradores"
                value={headcount}
                min={50}
                max={20000}
                step={50}
                display={headcount.toLocaleString("pt-BR")}
                onChange={setHeadcount}
              />
              <RangeField
                label="Salário médio mensal"
                value={salary}
                min={1500}
                max={25000}
                step={100}
                display={BRL.format(salary)}
                onChange={setSalary}
              />
              <RangeField
                label="Absenteísmo anual"
                value={absence}
                min={0.5}
                max={12}
                step={0.1}
                display={`${absence.toFixed(1)}%`}
                onChange={setAbsence}
              />
              <RangeField
                label="Rotatividade anual"
                value={turnover}
                min={2}
                max={60}
                step={1}
                display={`${turnover}%`}
                onChange={setTurnover}
              />
            </div>

            <dl className="mt-9 grid gap-3 border-t border-border pt-7 sm:grid-cols-3">
              {[
                { l: "Absenteísmo", v: result.absenceCost },
                { l: "Rotatividade", v: result.turnoverCost },
                { l: "Presenteísmo (est. 5%)", v: result.presenteeism },
              ].map((x) => (
                <div key={x.l} className="rounded-2xl bg-secondary px-5 py-4">
                  <dt className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {x.l}
                  </dt>
                  <dd className="mt-1.5 font-display text-lg font-semibold text-foreground">
                    {BRL.format(x.v)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <div className="flex h-full flex-col justify-between rounded-3xl bg-ink p-7 text-ink-foreground shadow-elegant sm:p-9">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
                Custo anual estimado
              </span>
              <p className="mt-4 font-display text-4xl font-semibold leading-none text-gradient-gold sm:text-5xl">
                {BRL.format(result.total)}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                Sobre uma folha estimada de {BRL.format(result.payroll)} ao ano. Uma redução
                conservadora de 15% nesses vetores representaria{" "}
                <strong className="text-ink-foreground">{BRL.format(result.recover)}</strong>{" "}
                em um cenário ilustrativo por ano, não uma previsão do efeito do app.
              </p>
            </div>
            <div className="mt-8 border-t border-ink-border pt-6">
              <p className="text-[11px] leading-snug text-ink-muted">
                Modelo indicativo para priorização executiva. Não constitui projeção financeira,
                laudo ou garantia de resultado.
              </p>
              <a
                href="#conselho"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3.5 text-sm font-semibold text-gold-foreground shadow-gold transition hover:brightness-105"
              >
                Levar este número ao conselho <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {label}
        </span>
        <span className="font-display text-base font-semibold text-foreground">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-input accent-primary focus-ring"
      />
    </label>
  );
}

function Limits() {
  return (
    <section className="border-y border-border bg-surface-1">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <Reveal>
          <div className="grid gap-8 rounded-3xl border border-border bg-card p-8 shadow-soft lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:p-10">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-foreground">
                <Sparkles className="h-3.5 w-3.5" /> Transparência de estágio
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold text-foreground">
                O que afirmamos — e o que não afirmamos
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Pré-lançamento operacional controlado. Preferimos perder uma venda a sustentar um
                claim que não podemos comprovar.
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-widest text-success">
                  Afirmamos
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {[
                    "Plataforma em pré-lançamento operacional controlado",
                    "Ambiente demonstrativo com dados sintéticos",
                    "Apoio à estruturação da gestão psicossocial",
                    "Jornada assistida de prontidão e governança",
                    "Pilotos condicionados a gates científicos",
                  ].map((t) => (
                    <li key={t} className="flex gap-2 text-[13px] text-foreground">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-widest text-destructive">
                  Não afirmamos
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {[
                    "Conformidade garantida",
                    "PGR ou laudo automático",
                    "Anonimato absoluto (usamos agregação k≥5)",
                    "SLA enterprise ou produção validada",
                    "Eliminação de risco psicossocial",
                  ].map((t) => (
                    <li key={t} className="flex gap-2 text-[13px] text-muted-foreground">
                      <span className="mt-2 h-1 w-3 shrink-0 rounded-full bg-destructive/60" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="mx-auto max-w-4xl px-5 py-20 sm:px-8 lg:py-28">
      <Reveal>
        <SectionHead
          kicker="Objeções de conselho"
          title="As cinco perguntas que sempre chegam antes da assinatura"
        />
      </Reveal>
      <div className="mt-12 divide-y divide-border border-y border-border">
        {FAQ.map((f, i) => (
          <Reveal key={f.q} delay={i * 60}>
            <details className="group py-5">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left">
                <span className="font-display text-lg font-semibold leading-snug text-foreground">
                  {f.q}
                </span>
                <span className="mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition group-open:rotate-45 group-open:border-primary group-open:text-primary">
                  +
                </span>
              </summary>
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section id="conselho" className="relative overflow-hidden bg-ink text-ink-foreground">
      <div className="pointer-events-none absolute inset-0 hairline-grid opacity-30" aria-hidden />

      <div className="relative mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-start lg:py-28">
        <Reveal>
          <SectionHead
            invert
            kicker="Próximo passo"
            title="Seu próximo passo pode ser uma conversa bem orientada."
            lead="Conte o momento da sua organização. Vamos avaliar juntos se o próximo passo é um diagnóstico executivo, apoio à implantação ou uma proposta de acesso à plataforma. Escopo e condições definidos antes de qualquer compromisso."
          />
          <ul className="mt-9 grid gap-3 sm:grid-cols-2">
            {[
              "Mapa de maturidade NR-1 (6 eixos)",
              "Mapa de stakeholders e RACI",
              "Riscos técnicos e regulatórios",
              "Workshop executivo de até 2h",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[13px] text-ink-muted">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-[13px] text-ink-muted">
            Prefere conversar direto?{" "}
            <a
              href="mailto:contato@felicidadeparatodos.org"
              className="font-semibold text-gold underline-offset-4 hover:underline"
            >
              contato@felicidadeparatodos.org
            </a>
          </p>
        </Reveal>

        <Reveal delay={120}>
          <div className="glass-ink rounded-3xl p-7 shadow-elegant sm:p-9">
            <h3 className="font-display text-xl font-semibold text-ink-foreground">
              Solicitar contato institucional
            </h3>
            <p className="mt-2 text-[13px] text-ink-muted">
              Resposta em até 2 dias úteis. Seus dados são usados apenas para este contato.
            </p>
            <div className="mt-6">
              <WaitlistForm
                source="landing_institucional"
                serviceInterest="jornada-prontidao-nr1"
                contextNote="Interesse originado na homepage: avaliar diagnóstico, serviços profissionais ou proposta SaaS conforme o momento da organização."
              />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div>
          <img
            src={logoFooter.url}
            alt="Instituto Felicidade Para Todos"
            width={600}
            height={219}
            loading="lazy"
            className="h-auto w-[220px] max-w-full sm:w-[260px]"
          />
          <p className="mt-6 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            Camada de apoio à gestão de fatores psicossociais no trabalho. Demonstração com dados
            sintéticos. Não substitui avaliação, PGR ou laudo consolidado por profissional
            habilitado.
          </p>
        </div>

        <FooterCol
          title="Plataforma"
          links={[
            { to: "/como-funciona", label: "Metodologia" },
            { to: "/services", label: "Serviços" },
            { to: "/pricing", label: "Planos" },
          ]}
        />
        <FooterCol
          title="Acesso"
          links={[
            { to: "/login", label: "Entrar" },
            { to: "/signup", label: "Criar organização" },
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            { to: "/privacy", label: "Privacidade" },
            { to: "/terms", label: "Termos" },
          ]}
        />
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>
            © {new Date().getFullYear()} Instituto Felicidade Para Todos. Todos os direitos
            reservados.
          </span>
          <span>Pré-lançamento operacional controlado · dados sintéticos</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <div>
      <h3 className="text-[11px] font-semibold uppercase tracking-widest text-foreground">
        {title}
      </h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.to}>
            <Link
              to={l.to}
              className="text-[13px] text-muted-foreground transition hover:text-foreground"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
