import { createFileRoute, Link } from "@tanstack/react-router";
import heroImage from "@/assets/hero-wellbeing.jpg";
import logoMark from "@/assets/ifpt-logo.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Felicidade OS · NR-1 SaaS do Instituto Felicidade Para Todos" },
      {
        name: "description",
        content:
          "Plataforma SaaS NR-1 com COPSOQ II, IA Sra. EstratégIA, dashboards e PDFs auditáveis para gestão de riscos psicossociais conforme MTE 2026.",
      },
      { property: "og:title", content: "Felicidade OS · Ecossistema NR-1" },
      {
        property: "og:description",
        content:
          "Inteligência viva para saúde mental no trabalho — COPSOQ II, RAG verificável e conformidade MTE 2026.",
      },
      { property: "og:image", content: heroImage },
    ],
  }),
  component: LandingPage,
});

const navLinks = [
  { href: "#plataforma", label: "Plataforma" },
  { href: "#metodologia", label: "Metodologia" },
  { href: "#estrategia", label: "Sra. EstratégIA" },
  { href: "#conformidade", label: "Conformidade" },
];

const pillars = [
  {
    kicker: "F1 · Avaliação",
    title: "COPSOQ II adaptado MTE",
    body: "Questionários curto/médio/longo com k-anonimato ≥5, multi-idioma e análise por unidade, função e turno.",
    icon: "📊",
  },
  {
    kicker: "F2 · Risco",
    title: "Matriz AIHA 5×5",
    body: "Motor de score que combina probabilidade × severidade por dimensão psicossocial e gera nível 1–5 auditável.",
    icon: "🧭",
  },
  {
    kicker: "F3 · Plano de ação",
    title: "Hierarquia de controles",
    body: "Recomendações por dimensão alinhadas a NR-1, ISO 45003 e Guia MTE 2026, com prazo, responsável e evidência.",
    icon: "🛠️",
  },
  {
    kicker: "F4 · Documentos",
    title: "Fábrica de PDFs",
    body: "10 documentos auditáveis (DRPS, PGR-NR1, RA-NR1…) com hash de verificação e trilha imutável.",
    icon: "📄",
  },
];

const stats = [
  { value: "26", label: "domínios de dados modulares" },
  { value: "≥5", label: "k-anonimato por recorte" },
  { value: "10", label: "PDFs auditáveis MTE" },
  { value: "100%", label: "fontes verificáveis na IA" },
];

const docs = [
  "DRPS — Diagnóstico de Riscos Psicossociais",
  "PGR-NR1 (texto inserível)",
  "RA-NR1 — Relatório de Análise",
  "Plano de Ação NR-1",
  "Inventário de Riscos Psicossociais",
  "Carta de Comunicação aos Trabalhadores",
  "Política de Saúde Mental",
  "Mapa de Calor por Unidade",
  "Relatório de Reavaliação",
  "Certificado de Conformidade",
];

function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Aurora background */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-70" aria-hidden />

      <Header />

      <main className="relative">
        <Hero />
        <Stats />
        <Pillars />
        <Methodology />
        <Estrategia />
        <Compliance />
        <CTA />
      </main>

      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="relative z-20">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-primary/10 ring-1 ring-primary/20">
            <img
              src={logoMark}
              alt=""
              width={40}
              height={40}
              className="h-12 w-12 scale-150 object-cover object-top"
            />
          </div>
          <div className="leading-tight">
            <p className="font-display text-base font-semibold text-foreground">Felicidade OS</p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Instituto Felicidade Para Todos
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {navLinks.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="#cta"
            className="hidden rounded-full border border-border bg-card/60 px-4 py-2 text-sm font-medium text-foreground backdrop-blur transition hover:bg-card md:inline-flex"
          >
            Entrar
          </a>
          <a
            href="#cta"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
          >
            Solicitar acesso
            <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative px-6 pt-10 pb-24 sm:pt-20">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Conformidade MTE 2026 · ISO 45003 · COPSOQ II
          </span>

          <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-foreground text-balance sm:text-6xl lg:text-7xl">
            A inteligência viva da{" "}
            <span className="bg-gradient-primary bg-clip-text text-transparent">
              saúde mental
            </span>{" "}
            no trabalho.
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground text-pretty">
            Felicidade OS é o ecossistema SaaS do Instituto Felicidade Para Todos para
            mapear, gerir e provar a conformidade da{" "}
            <strong className="text-foreground">NR-1 psicossocial</strong> — com Sra.
            EstratégIA, RAG verificável e dashboards 180% superiores.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#cta"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
            >
              Avaliação gratuita NR-1
              <span aria-hidden>→</span>
            </a>
            <a
              href="#metodologia"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card/60 px-6 py-3 text-base font-semibold text-foreground backdrop-blur transition hover:bg-card"
            >
              Ver metodologia
            </a>
          </div>

          <dl className="mt-10 grid grid-cols-2 gap-6 sm:max-w-md">
            <div>
              <dt className="text-xs uppercase tracking-widest text-muted-foreground">
                Fundamentos
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                NCOPSII · Guia MTE 2026 · COPSOQ-Manual Portugal 2013
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-widest text-muted-foreground">
                Privacidade
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                k-anonimato ≥5 · LGPD · RLS por organização
              </dd>
            </div>
          </dl>
        </div>

        <div className="relative">
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <img
              src={heroImage}
              alt="Equipe diversa em ambiente de trabalho saudável"
              width={1600}
              height={1200}
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/70 via-foreground/10 to-transparent p-6">
              <p className="font-display text-xl font-semibold text-background">
                "Pessoas felizes constroem organizações sustentáveis."
              </p>
              <p className="mt-1 text-xs uppercase tracking-widest text-background/80">
                Manifesto IFPT · 2026
              </p>
            </div>
          </div>

          <div className="absolute -left-6 -bottom-6 hidden w-64 rounded-2xl border border-border bg-card/95 p-4 shadow-soft backdrop-blur sm:block">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Risco psicossocial
              </p>
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                Tolerável
              </span>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-2 rounded-full"
                  style={{
                    background:
                      n <= 2
                        ? "var(--color-chart-1)"
                        : n === 3
                          ? "var(--color-chart-2)"
                          : "var(--color-muted)",
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Matriz AIHA 5×5 atualizada a cada ciclo COPSOQ.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="relative px-6 py-12">
      <div className="mx-auto max-w-7xl rounded-3xl border border-border bg-card/70 p-8 shadow-soft backdrop-blur sm:p-10">
        <dl className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="font-display text-4xl font-semibold text-foreground sm:text-5xl">
                {s.value}
              </dt>
              <dd className="mt-2 text-sm text-muted-foreground">{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Pillars() {
  return (
    <section id="plataforma" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          kicker="Plataforma"
          title="Quatro pilares para uma NR-1 que se prova sozinha."
          lead="Da coleta auditável ao plano de ação rastreável — cada artefato gerado pelo Felicidade OS carrega base normativa, hash e trilha de auditoria."
        />

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p) => (
            <article
              key={p.title}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-soft transition hover:-translate-y-1 hover:shadow-elegant"
            >
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-primary opacity-0 transition group-hover:opacity-100" />
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-2xl ring-1 ring-primary/15">
                <span aria-hidden>{p.icon}</span>
              </div>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                {p.kicker}
              </p>
              <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
                {p.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Methodology() {
  const steps = [
    { n: "01", t: "Diagnóstico", d: "Coleta COPSOQ II com k-anonimato e segmentação por unidade." },
    { n: "02", t: "Análise", d: "Score AIHA 5×5 por dimensão e cruzamento com indicadores de saúde." },
    { n: "03", t: "Plano", d: "Recomendações por hierarquia de controles ISO 45003 + NR-1." },
    { n: "04", t: "Evidência", d: "Documentos PDF auditáveis com hash, versão e responsável." },
    { n: "05", t: "Reavaliação", d: "Ciclos contínuos com comparativos longitudinais e benchmarks." },
  ];

  return (
    <section id="metodologia" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-border bg-gradient-to-br from-card to-secondary/40 p-8 shadow-soft sm:p-14">
        <SectionHeader
          kicker="Metodologia"
          title="Cinco passos com lastro científico e normativo."
          lead="Inspirado no NCOPSII e fundamentado no Guia Oficial MTE 2026 Comentado e no COPSOQ-Manual-Portugal 2013."
        />

        <ol className="mt-12 grid gap-6 md:grid-cols-5">
          {steps.map((s, i) => (
            <li
              key={s.n}
              className="relative rounded-2xl border border-border/60 bg-background/70 p-5 backdrop-blur"
            >
              <span className="font-display text-3xl font-semibold text-primary/40">
                {s.n}
              </span>
              <h4 className="mt-3 font-display text-lg font-semibold text-foreground">
                {s.t}
              </h4>
              <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
              {i < steps.length - 1 && (
                <span
                  className="absolute right-[-14px] top-1/2 hidden h-px w-7 bg-border md:block"
                  aria-hidden
                />
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Estrategia() {
  return (
    <section id="estrategia" className="relative px-6 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeader
            kicker="Sra. EstratégIA"
            title="A mentora digital que cita a fonte."
            lead="RAG verificável sobre NR-1, ISO 45003 e os manuais oficiais. Nunca alucina: toda resposta vem com fundamento normativo, limites práticos e fontes."
            align="left"
          />

          <ul className="mt-8 space-y-4">
            {[
              "Resposta direta + fundamento normativo + limites + fontes verificáveis.",
              "Busca semântica em pgvector sobre o corpus oficial do MTE e ISO.",
              "Trilha de auditoria por consulta — para advogado, auditor e DPO.",
              "Tom institucional, humano e cientificamente rigoroso.",
            ].map((b) => (
              <li key={b} className="flex gap-3">
                <span
                  className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"
                  aria-hidden
                >
                  ✓
                </span>
                <span className="text-sm leading-relaxed text-muted-foreground">{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative rounded-3xl border border-border bg-card p-2 shadow-elegant">
          <div className="rounded-2xl bg-gradient-to-br from-primary to-primary-glow p-6 text-primary-foreground">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-background/15 ring-1 ring-background/30">
                <span className="font-display text-base font-semibold">SE</span>
              </div>
              <div>
                <p className="font-display text-base font-semibold">Sra. EstratégIA</p>
                <p className="text-xs opacity-80">mentora NR-1 · online</p>
              </div>
            </div>

            <div className="mt-6 space-y-4 text-sm">
              <ChatBubble role="user">
                Como dimensionar a amostra mínima para a unidade de Recife?
              </ChatBubble>
              <ChatBubble role="ai">
                <p>
                  <strong>Direto:</strong> use ≥5 respondentes por recorte para garantir
                  k-anonimato. Para Recife (124 trabalhadores), recomenda-se censo com
                  meta de 80% de adesão.
                </p>
                <p className="mt-2 opacity-90">
                  <strong>Fundamento:</strong> Guia MTE 2026 §4.3 + COPSOQ Portugal 2013,
                  cap. 5.
                </p>
                <p className="mt-2 text-xs opacity-80">
                  Fontes: <em>guia-mte-2026.pdf p.42</em> · <em>copsoq-pt-2013.pdf p.61</em>
                </p>
              </ChatBubble>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ChatBubble({ role, children }: { role: "user" | "ai"; children: React.ReactNode }) {
  if (role === "user") {
    return (
      <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-sm bg-background/15 px-4 py-3 ring-1 ring-background/20">
        {children}
      </div>
    );
  }
  return (
    <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-background text-foreground px-4 py-3 shadow-soft">
      {children}
    </div>
  );
}

function Compliance() {
  return (
    <section id="conformidade" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          kicker="Conformidade"
          title="Dez documentos auditáveis. Zero retrabalho."
          lead="A fábrica de PDFs do Felicidade OS gera, versiona e assina cada artefato exigido pela NR-1 — pronto para auditor, sindicato e MTE."
        />

        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((d, i) => (
            <div
              key={d}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-soft transition hover:border-primary/40"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground font-display font-semibold">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="text-sm font-medium text-foreground">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section id="cta" className="relative px-6 py-24">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-border bg-gradient-primary p-10 text-primary-foreground shadow-elegant sm:p-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] opacity-80">
              Felicidade OS · 2026
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight text-balance sm:text-5xl">
              Pronto para transformar conformidade em cultura?
            </h2>
            <p className="mt-4 max-w-xl text-base opacity-90">
              Solicite uma avaliação gratuita NR-1 e receba o diagnóstico inicial da sua
              organização em até 7 dias úteis.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href="mailto:contato@felicidadeparatodos.org"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-background px-6 py-3 text-base font-semibold text-foreground transition hover:bg-background/90"
            >
              Solicitar avaliação gratuita
              <span aria-hidden>→</span>
            </a>
            <a
              href="#metodologia"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-background/40 px-6 py-3 text-base font-semibold text-primary-foreground/95 transition hover:bg-background/10"
            >
              Falar com especialista
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="relative border-t border-border bg-card/60 backdrop-blur">
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-display text-base font-semibold text-foreground">
            Instituto Felicidade Para Todos
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Pesquisa, formação e tecnologia para a saúde mental no trabalho.
          </p>
        </div>
        <FooterCol
          title="Plataforma"
          links={["Visão geral", "Sra. EstratégIA", "Dashboards", "Documentos"]}
        />
        <FooterCol
          title="Conformidade"
          links={["NR-1 / MTE 2026", "ISO 45003", "COPSOQ II", "LGPD"]}
        />
        <FooterCol
          title="Instituto"
          links={["Manifesto", "Pesquisa", "Imprensa", "Contato"]}
        />
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© 2026 Instituto Felicidade Para Todos. Todos os direitos reservados.</p>
          <p>Felicidade OS™ · feito com rigor científico e cuidado humano.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: string[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-foreground">
        {title}
      </p>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l}>
            <a href="#" className="text-sm text-muted-foreground transition hover:text-foreground">
              {l}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SectionHeader({
  kicker,
  title,
  lead,
  align = "center",
}: {
  kicker: string;
  title: string;
  lead?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-2xl"}>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
        {kicker}
      </p>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
        {title}
      </h2>
      {lead && (
        <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">
          {lead}
        </p>
      )}
    </div>
  );
}
