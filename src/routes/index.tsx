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
import { useElapsedSince } from "@/components/landing/useCountdown";

const TITLE = "NR-1 Psicossocial para o Conselho · Instituto Felicidade Para Todos";
const DESCRIPTION =
  "Camada institucional de governança dos fatores psicossociais: diagnóstico COPSOQ II, matriz de risco auditável, plano de ação e dossiê de evidências com revisão humana. Demonstração com dados sintéticos.";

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
  { href: "#risco", label: "O risco" },
  { href: "#ecossistema", label: "Ecossistema" },
  { href: "#metodo", label: "Método" },
  { href: "#evidencia", label: "Evidência" },
  { href: "#roi", label: "ROI" },
  { href: "/services", label: "Serviços", route: true },
  { href: "/pricing", label: "Planos", route: true },
];

const TICKER = [
  "US$ 1 tri/ano perdidos em produtividade — OMS/OIT 2022",
  "12 bilhões de dias de trabalho perdidos por ano — OMS 2022",
  "77% dos trabalhadores desengajados — Gallup 2023",
  "4:1 de retorno por US$ 1 investido em saúde mental — OMS 2019",
  "NR-1: fatores psicossociais obrigatórios no PGR — MTE 2024",
  "76% relatam ao menos um sintoma de saúde mental — Mind Share Partners 2021",
];

const BOARD_RISKS = [
  {
    icon: ShieldCheck,
    title: "Exposição regulatória",
    body: "Sem inventário de riscos psicossociais no PGR, a empresa fica sem defesa documental em fiscalização, ação civil ou perícia trabalhista.",
    metric: "NR-1",
    metricLabel: "obrigação vigente",
  },
  {
    icon: ChartNoAxesColumn,
    title: "Perda silenciosa de margem",
    body: "Absenteísmo, presenteísmo e rotatividade consomem folha sem aparecer em nenhuma linha de custo declarada.",
    metric: "12 bi",
    metricLabel: "dias/ano perdidos (OMS)",
  },
  {
    icon: Users,
    title: "Risco reputacional e de talento",
    body: "Clima deteriorado migra para avaliações públicas, ESG e due diligence de investidores antes de aparecer no RH.",
    metric: "77%",
    metricLabel: "desengajados (Gallup)",
  },
];

const PERSONAS = [
  {
    img: imgColaborador,
    tag: "Colaborador",
    title: "Responde em 8 minutos. Sem login. Sem rastro.",
    body: "Recebe um código ou QR, conversa com a Sra. EstratégIA e responde o COPSOQ II. Não acessa painel algum: a resposta entra agregada, com k-anonimato ≥ 5.",
    bullets: ["Acesso por código/QR", "Anonimato por agregação", "Conversa guiada, escala visual"],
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
    bullets: ["Hierarquia de controles", "Responsável e prazo", "Eficácia comprovada"],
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
  { icon: Fingerprint, t: "K-anonimato ≥ 5", s: "Nenhum recorte que permita reidentificação" },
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
        <BoardRisk />
        <Ecosystem />
        <Method />
        <Evidence />
        <Institutional />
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
  const since = useElapsedSince("2026-05-25T00:00:00-03:00");

  return (
    <section className="relative overflow-hidden bg-ink text-ink-foreground">
      <div className="pointer-events-none absolute inset-0 hairline-grid opacity-40" aria-hidden />
      <img
        src={heroCeo}
        alt="Executiva de grande empresa observando a cidade ao anoitecer, em ambiente corporativo"
        width={1600}
        height={1200}
        fetchPriority="high"
        className="absolute inset-0 h-full w-full scale-[1.015] object-cover object-[66%_center] sm:object-[62%_center] lg:object-center"
      />
      <div className="absolute inset-0 cinematic-veil" aria-hidden />

      <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-20 pt-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,42%)] lg:pb-28 lg:pt-24">
        <div className="max-w-2xl">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-ink-border bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
              <img src={logoMark} alt="" width={20} height={20} className="h-4 w-4" />
              Instituto Felicidade Para Todos
            </span>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="mt-7 font-display text-[2.6rem] font-semibold leading-[1.03] tracking-tight text-balance sm:text-6xl lg:text-[4.1rem]">
              O risco psicossocial já está no seu balanço.
              <span className="block text-gradient-gold">Falta ele estar no seu PGR.</span>
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-ink-muted sm:text-lg">
              Camada institucional de governança para fatores psicossociais: diagnóstico com
              instrumento científico, matriz de risco auditável, plano de ação na hierarquia de
              controles e dossiê de evidências — sempre com revisão humana qualificada.
            </p>
          </Reveal>

          <Reveal delay={240}>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="#conselho"
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-gold px-7 py-4 text-sm font-semibold text-gold-foreground shadow-gold transition hover:brightness-105"
              >
                Solicitar Diagnóstico Executivo
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </a>
              <Link
                to="/como-funciona"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-ink-border bg-white/5 px-7 py-4 text-sm font-semibold text-ink-foreground backdrop-blur transition hover:bg-white/10"
              >
                Ver a metodologia
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <dl className="mt-12 grid max-w-xl grid-cols-2 gap-x-6 gap-y-6 border-t border-ink-border pt-8 sm:grid-cols-4">
              {INSTITUTIONAL.map((s) => (
                <div key={s.label}>
                  <dt className="font-display text-2xl font-semibold text-ink-foreground">
                    {s.value}
                  </dt>
                  <dd className="mt-1 text-[11px] leading-snug text-ink-muted">{s.label}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        <div className="relative lg:pt-10">
          <Reveal delay={200}>
            <div className="glass-ink rounded-3xl p-6 shadow-elegant lg:ml-auto lg:max-w-sm">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                <CalendarClock className="h-4 w-4" />
                Obrigação em vigor
              </div>
              <p className="mt-3 text-sm text-ink-muted">
                Tempo decorrido desde a referência de maio/2026 para gestão de fatores psicossociais
                no PGR. Cada dia sem inventário é exposição acumulada.
              </p>
              <div className="mt-5 grid grid-cols-4 gap-2" aria-live="polite">
                {[
                  { v: since?.d, l: "dias" },
                  { v: since?.h, l: "hrs" },
                  { v: since?.m, l: "min" },
                  { v: since?.s, l: "seg" },
                ].map((c) => (
                  <div
                    key={c.l}
                    className="rounded-xl border border-ink-border bg-black/25 px-2 py-3 text-center"
                  >
                    <span className="block font-display text-xl font-semibold tabular-nums text-ink-foreground">
                      {c.v === undefined ? "—" : String(c.v).padStart(2, "0")}
                    </span>
                    <span className="mt-0.5 block text-[10px] uppercase tracking-widest text-ink-muted">
                      {c.l}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-5 space-y-2.5 border-t border-ink-border pt-5">
                {[
                  "Diagnóstico de prontidão em 2–4 semanas",
                  "Sem coleta de dados de trabalhadores na fase A",
                  "Evidence pack para jurídico e procurement",
                ].map((t) => (
                  <p key={t} className="flex items-start gap-2 text-[13px] text-ink-muted">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
                    {t}
                  </p>
                ))}
              </div>
            </div>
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

function BoardRisk() {
  return (
    <section id="risco" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
      <Reveal>
        <SectionHead
          kicker="Leitura de conselho"
          title="O que a inação custa antes de qualquer multa"
          lead="Fatores psicossociais não aparecem no P&L com nome próprio. Aparecem como afastamento, rotatividade, queda de produtividade e passivo trabalhista — e, desde 2026, como lacuna documental na NR-1."
        />
      </Reveal>

      <div className="mt-14 grid gap-5 lg:grid-cols-3">
        {BOARD_RISKS.map((r, i) => (
          <Reveal key={r.title} delay={i * 90}>
            <article className="group relative h-full overflow-hidden rounded-3xl border border-border bg-card p-7 shadow-soft transition duration-500 hover:-translate-y-1 hover:shadow-elegant">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-brand opacity-0 transition group-hover:opacity-100"
                aria-hidden
              />
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-primary">
                <r.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-6 font-display text-xl font-semibold text-foreground">{r.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{r.body}</p>
              <div className="mt-7 flex items-baseline gap-2 border-t border-border pt-5">
                <span className="font-display text-2xl font-semibold text-primary">{r.metric}</span>
                <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {r.metricLabel}
                </span>
              </div>
            </article>
          </Reveal>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <AskEstrategiaInline prompt="Como quantificar, para o conselho, o custo da inação em riscos psicossociais na minha empresa?" />
        <span className="text-xs text-muted-foreground">
          Resposta orientativa em segundos, sem cadastro.
        </span>
      </div>
    </section>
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
          title="Do questionário ao documento assinável, sem saltos de rigor"
          lead="Cada fase entrega um artefato verificável. Nada avança sem critério declarado, e nenhuma conclusão é publicada sem revisão de profissional habilitado."
        />
      </Reveal>

      <ol className="mt-14 grid gap-5 lg:grid-cols-4">
        {PHASES.map((p, i) => (
          <Reveal key={p.code} delay={i * 90} as="li">
            <div className="relative flex h-full flex-col rounded-3xl border border-border bg-card p-7 shadow-soft transition duration-500 hover:-translate-y-1 hover:shadow-elegant">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground">
                  <p.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-sm font-semibold tracking-widest text-muted-foreground">
                  {p.code}
                </span>
              </div>
              <h3 className="mt-6 font-display text-xl font-semibold text-foreground">{p.title}</h3>
              <p className="mt-1 text-[13px] font-medium text-primary">{p.lead}</p>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              <p className="mt-6 border-t border-border pt-4 text-[11px] leading-snug text-muted-foreground">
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
            title="Nove documentos que respondem à fiscalização — e ao conselho"
            lead="Gerados com identidade institucional, hash de verificação e trilha imutável de eventos. Exportáveis em pacote único para auditoria, jurídico e procurement."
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
          title="Quanto o clima já custa, em reais, na sua folha"
          lead="Estimativa transparente construída sobre parâmetros públicos (OMS/OIT, Gallup) e os seus próprios números. Serve para dimensionar prioridade — não é promessa de resultado."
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
                recuperados por ano.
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
      <div className="pointer-events-none absolute -left-40 top-0 h-[420px] w-[420px] rounded-full bg-gradient-sun opacity-20 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-start lg:py-28">
        <Reveal>
          <SectionHead
            invert
            kicker="Próximo passo"
            title="Comece pelo Diagnóstico Executivo de Prontidão"
            lead="Duas a quatro semanas, sem coletar dados de trabalhadores: mapa de maturidade em seis eixos, gaps vs. ISO 45003 e Guia MTE 2026, riscos de implantação e plano 30/60/90 apresentado ao seu comitê."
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
                serviceInterest="diagnostico-prontidao"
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
