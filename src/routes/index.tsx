import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import heroImage from "@/assets/hero-wellbeing.jpg";
import logoFull from "@/assets/ifpt-logo-full.png";
import logoMark from "@/assets/ifpt-mark.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      {
        title: "Instituto Felicidade Para Todos · Apoio à gestão da NR-1 psicossocial",
      },
      {
        name: "description",
        content:
          "Camada de apoio à gestão de fatores psicossociais: organiza o diagnóstico, apoia o plano de ação e a documentação, com revisão humana. Demonstração com dados sintéticos.",
      },
      {
        property: "og:title",
        content: "Instituto Felicidade Para Todos · Apoio à gestão da NR-1 psicossocial",
      },
      {
        property: "og:description",
        content:
          "Camada de apoio à gestão de fatores psicossociais: organiza o diagnóstico, apoia o plano de ação e a documentação, com revisão humana. Demonstração com dados sintéticos.",
      },
      { property: "og:image", content: heroImage },
    ],
  }),
  component: LandingPage,
});

const navLinks = [
  { href: "#plataforma", label: "Plataforma" },
  { href: "#crise", label: "Painel da crise" },
  { href: "#calculadora", label: "Calculadora" },
  { href: "#metodologia", label: "Metodologia" },
  { href: "#estrategia", label: "Sra. EstratégIA" },
  { href: "/pricing", label: "Planos" },
  { href: "/services", label: "Serviços" },
];

const institutionalStats = [
  { value: "+110.000", label: "lideranças e colaboradores na pesquisa FIB" },
  { value: "+219", label: "municípios impactados" },
  { value: "+700", label: "instituições e organizações" },
  { value: "+1.300", label: "projetos classificados por ODS" },
];

const pillars = [
  {
    kicker: "F1 · Diagnóstico",
    title: "COPSOQ II (em revisão)",
    body: "Questionários curto e médio derivados do instrumento validado pela Universidade de Aveiro. K-anonimato ≥5, segmentação por unidade e turno. Licença e aprovação científica pendentes — somente demonstração até o gate.",
    color: "var(--brand-teal)",
  },
  {
    kicker: "F2 · Risco",
    title: "Matriz AIHA 5×5",
    body: "Motor de score que cruza probabilidade × severidade por dimensão psicossocial e gera nível 1–5 auditável.",
    color: "var(--brand-pink)",
  },
  {
    kicker: "F3 · Plano de ação",
    title: "Hierarquia de controles",
    body: "Recomendações por dimensão alinhadas a NR-1, ISO 45003 e Guia MTE 2026, com prazo, responsável e evidência.",
    color: "var(--brand-orange)",
  },
  {
    kicker: "F4 · Evidência",
    title: "Fábrica de PDFs",
    body: "9 documentos auditáveis (DRPS, PGR-NR1, RA-NR1…) com hash de verificação e trilha imutável.",
    color: "var(--brand-green)",
  },
];

const crisisCards = [
  {
    badge: "FONTE PRIMÁRIA",
    confidence: "Alta",
    headline: "US$ 1 tri/ano",
    body: "Perda global de produtividade por depressão e ansiedade.",
    tags: ["#saúde mental", "#produtividade"],
    source: "OMS / OIT, 2022",
  },
  {
    badge: "FONTE PRIMÁRIA",
    confidence: "Alta",
    headline: "77%",
    body: "Trabalhadores desengajados ou ativamente desengajados no mundo.",
    tags: ["#engajamento", "#turnover"],
    source: "Gallup State of the Global Workplace, 2023",
  },
  {
    badge: "FONTE PRIMÁRIA",
    confidence: "Alta",
    headline: "12 bi dias",
    body: "Dias de trabalho perdidos por ano em razão de depressão e ansiedade.",
    tags: ["#absenteísmo", "#saúde mental"],
    source: "OMS, 2022",
  },
  {
    badge: "REGULATÓRIO",
    confidence: "Alta",
    headline: "NR-1",
    body: "Riscos psicossociais agora obrigatórios no PGR — 2026 em vigor.",
    tags: ["#NR-01", "#compliance"],
    source: "MTE / Gov.br, 2024",
  },
  {
    badge: "FONTE PRIMÁRIA",
    confidence: "Alta",
    headline: "4 : 1",
    body: "Retorno médio para cada US$ 1 investido em saúde mental no trabalho.",
    tags: ["#ROI", "#investimento"],
    source: "OMS, 2019",
  },
  {
    badge: "FONTE SECUNDÁRIA",
    confidence: "Média",
    headline: "76%",
    body: "Trabalhadores relatam ao menos 1 sintoma de saúde mental no último ano.",
    tags: ["#burnout", "#saúde mental"],
    source: "Mind Share Partners / Qualtrics, 2021",
  },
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
  "Relatório de Evolução",
];

function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-80"
        aria-hidden
      />
      <Header />
      <main className="relative">
        <Hero />
        <InstituteStats />
        <Pillars />
        <CrisisPanel />
        <Calculator />
        <Science />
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
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-5">
        <Link to="/" className="flex items-center gap-3">
          <img
            src={logoFull}
            alt="Instituto Felicidade Para Todos"
            width={260}
            height={80}
            className="h-12 w-auto md:h-14"
          />
        </Link>

        <nav className="hidden items-center gap-7 lg:flex">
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
          <Link
            to="/login"
            className="hidden rounded-full border border-border bg-card/70 px-4 py-2 text-sm font-medium text-foreground backdrop-blur transition hover:bg-card md:inline-flex"
          >
            Entrar
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
          >
            Acessar plataforma
            <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative px-6 pt-10 pb-20 sm:pt-16">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            NR-1 psicossocial · MTE 2026 · ISO 45003 · COPSOQ II
          </span>

          <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.04] tracking-tight text-foreground text-balance sm:text-6xl lg:text-[4.25rem]">
            A inteligência viva da{" "}
            <span className="bg-gradient-brand bg-clip-text text-transparent">saúde mental</span> no
            trabalho.
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground text-pretty">
            Do diagnóstico ao plano de ação: o Instituto Felicidade Para Todos oferece uma
            <strong className="text-foreground">
              {" "}
              camada de apoio à gestão de fatores psicossociais
            </strong>{" "}
            — organiza o diagnóstico, apoia o plano de ação e a documentação, com revisão humana.
            Demonstração com dados sintéticos; não substitui avaliação, PGR ou laudo.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#cta"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
            >
              Ver demonstração (dados sintéticos)
              <span aria-hidden>→</span>
            </a>
            <a
              href="#metodologia"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card/70 px-6 py-3 text-base font-semibold text-foreground backdrop-blur transition hover:bg-card"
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
                Guia MTE 2026 · ISO 45003 · COPSOQ-Manual Portugal 2013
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
          <div className="relative overflow-hidden rounded-[2rem] border border-border/60 bg-card shadow-elegant">
            <img
              src={heroImage}
              alt="Equipe diversa em ambiente de trabalho saudável"
              width={1600}
              height={1200}
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/75 via-foreground/15 to-transparent p-6">
              <p className="font-display text-xl font-semibold text-background">
                "Pessoas felizes constroem organizações sustentáveis."
              </p>
              <p className="mt-1 text-xs uppercase tracking-widest text-background/80">
                Manifesto IFPT · 2026
              </p>
            </div>
          </div>

          <div className="absolute -left-6 -bottom-8 hidden w-72 rounded-2xl border border-border bg-card/95 p-4 shadow-soft backdrop-blur sm:block">
            <div className="flex items-center gap-3">
              <img src={logoMark} alt="" width={40} height={40} className="h-10 w-10" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                  Risco psicossocial
                </p>
                <p className="text-[11px] text-muted-foreground">Matriz AIHA 5×5 · ciclo atual</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-2 rounded-full"
                  style={{
                    background:
                      n === 1
                        ? "var(--color-chart-1)"
                        : n === 2
                          ? "var(--color-chart-2)"
                          : n === 3
                            ? "var(--color-chart-3)"
                            : n === 4
                              ? "var(--color-chart-4)"
                              : "var(--color-chart-5)",
                  }}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Atualizada a cada ciclo COPSOQ II — auditável fim a fim.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function InstituteStats() {
  return (
    <section className="relative px-6 py-12">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-border bg-card/80 p-8 shadow-soft backdrop-blur sm:p-10">
        <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Lastro institucional
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Um instituto, uma década de campo.
            </h2>
          </div>
          <p className="max-w-md text-sm text-muted-foreground">
            A pesquisa FIB e os projetos do Instituto Felicidade Para Todos sustentam a base
            empírica da plataforma — em organizações públicas e privadas.
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {institutionalStats.map((s) => (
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
          lead="Da coleta auditável ao plano de ação rastreável — cada artefato carrega base normativa, hash e trilha de auditoria."
        />

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p) => (
            <article
              key={p.title}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-soft transition hover:-translate-y-1 hover:shadow-elegant"
            >
              <div
                className="absolute inset-x-0 top-0 h-1 opacity-0 transition group-hover:opacity-100"
                style={{ background: p.color }}
              />
              <div
                className="grid h-12 w-12 place-items-center rounded-xl text-2xl font-display font-semibold text-background"
                style={{ background: p.color }}
                aria-hidden
              >
                {p.kicker.split(" · ")[0]}
              </div>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                {p.kicker}
              </p>
              <h3 className="mt-2 font-display text-xl font-semibold text-foreground">{p.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function CrisisPanel() {
  return (
    <section id="crise" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-destructive">
              Painel da crise
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
              O custo invisível da inação.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">
              Quando o sofrimento não é medido, ele vira custo silencioso. Dados verificados de OMS,
              OIT, Gallup e Oxford — atualizados e contextualizados para a realidade brasileira da
              NR-1.
            </p>
          </div>
          <div className="rounded-full border border-border bg-card/80 px-4 py-2 text-xs font-medium text-muted-foreground backdrop-blur">
            Apenas <strong className="text-foreground">23%</strong> dos trabalhadores globais estão
            engajados — Gallup, 2023
          </div>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {crisisCards.map((c) => (
            <article
              key={c.headline}
              className="group flex flex-col rounded-2xl border border-border bg-card p-6 shadow-soft transition hover:-translate-y-1 hover:shadow-elegant"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest ${
                    c.badge === "REGULATÓRIO"
                      ? "bg-destructive/10 text-destructive"
                      : c.badge === "FONTE PRIMÁRIA"
                        ? "bg-primary/10 text-primary"
                        : "bg-accent text-accent-foreground"
                  }`}
                >
                  {c.badge}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Confiança:{" "}
                  <strong className={c.confidence === "Alta" ? "text-success" : "text-warning"}>
                    {c.confidence}
                  </strong>
                </span>
              </div>

              <p className="mt-5 font-display text-4xl font-semibold tracking-tight text-foreground">
                {c.headline}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.body}</p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {c.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                  >
                    {t}
                  </span>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {c.source}
                </p>
                <button className="text-xs font-semibold text-primary transition hover:opacity-80">
                  Aprofundar →
                </button>
              </div>
            </article>
          ))}
        </div>

        <p className="mt-10 text-center font-display text-lg italic text-muted-foreground">
          "Cuidar de saúde mental deixou de ser opcional." — com base em evidências verificadas e
          contextualizadas.
        </p>
      </div>
    </section>
  );
}

function Calculator() {
  const [employees, setEmployees] = useState(500);
  const [salary, setSalary] = useState(8000);
  const [turnover, setTurnover] = useState(15);
  const [absenteeism, setAbsenteeism] = useState(5);
  const [presenteeism, setPresenteeism] = useState(10);
  const [productivity, setProductivity] = useState(8);

  const calc = useMemo(() => {
    const annualPayroll = employees * salary * 12;
    const turnoverCost = employees * (turnover / 100) * salary * 6; // 6x salary per replacement
    const absenteeismCost = annualPayroll * (absenteeism / 100);
    const presenteeismCost = annualPayroll * (presenteeism / 100);
    const productivityCost = annualPayroll * (productivity / 100);
    const total = turnoverCost + absenteeismCost + presenteeismCost + productivityCost;
    return {
      turnoverCost,
      absenteeismCost,
      presenteeismCost,
      productivityCost,
      total,
      monthly: total / 12,
      perEmployee: total / employees,
    };
  }, [employees, salary, turnover, absenteeism, presenteeism, productivity]);

  const fmt = (v: number) =>
    v.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    });

  const segments = [
    { label: "Turnover", value: calc.turnoverCost, color: "var(--brand-pink)" },
    { label: "Absenteísmo", value: calc.absenteeismCost, color: "var(--brand-orange)" },
    { label: "Presenteísmo", value: calc.presenteeismCost, color: "var(--brand-sun)" },
    { label: "Produtividade", value: calc.productivityCost, color: "var(--brand-teal)" },
  ];

  return (
    <section id="calculadora" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-border bg-card/85 p-8 shadow-soft backdrop-blur sm:p-12">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Calculadora de impacto
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
              Quantifique o custo da inação.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Projete o impacto financeiro e o ROI de investir em bem-estar com base em benchmarks
              de OMS, Gallup e Oxford. Defaults = valores de referência.
            </p>

            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              <Field
                label="Colaboradores"
                value={employees}
                onChange={setEmployees}
                min={10}
                max={50000}
                step={10}
              />
              <Field
                label="Salário médio (R$/mês)"
                value={salary}
                onChange={setSalary}
                min={1500}
                max={50000}
                step={500}
                prefix="R$ "
              />
              <Field
                label="Turnover anual (%)"
                value={turnover}
                onChange={setTurnover}
                min={0}
                max={60}
                step={1}
                suffix="%"
              />
              <Field
                label="Absenteísmo (%)"
                value={absenteeism}
                onChange={setAbsenteeism}
                min={0}
                max={30}
                step={1}
                suffix="%"
              />
              <Field
                label="Presenteísmo (%)"
                value={presenteeism}
                onChange={setPresenteeism}
                min={0}
                max={40}
                step={1}
                suffix="%"
              />
              <Field
                label="Perda de produtividade (%)"
                value={productivity}
                onChange={setProductivity}
                min={0}
                max={40}
                step={1}
                suffix="%"
              />
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-background/70 p-6 shadow-soft sm:p-8">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Custo total anual estimado
              </p>
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                Inação
              </span>
            </div>
            <p className="mt-3 font-display text-5xl font-semibold tracking-tight text-foreground">
              {fmt(calc.total)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {fmt(calc.monthly)}/mês · {fmt(calc.perEmployee)}/colaborador
            </p>

            <div className="mt-6">
              <div className="flex h-3 w-full overflow-hidden rounded-full">
                {segments.map((s) => (
                  <div
                    key={s.label}
                    style={{
                      width: `${(s.value / calc.total) * 100}%`,
                      background: s.color,
                    }}
                    title={`${s.label}: ${fmt(s.value)}`}
                  />
                ))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-3 text-sm">
                {segments.map((s) => (
                  <li key={s.label} className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: s.color }}
                    />
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="ml-auto font-medium text-foreground">{fmt(s.value)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 rounded-2xl border border-success/30 bg-success/5 p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-success">
                ROI potencial · OMS 4:1
              </p>
              <p className="mt-1 font-display text-3xl font-semibold text-foreground">
                {fmt(calc.total * 0.3)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                economia projetada com programa NR-1 estruturado em 12 meses (premissa conservadora
                de 30% de redução).
              </p>
            </div>

            <p className="mt-6 text-[11px] uppercase tracking-widest text-muted-foreground">
              Metodologia transparente · fontes rastreáveis
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  min,
  max,
  step,
  prefix = "",
  suffix = "",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <div className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-[color:var(--primary)]"
        />
        <span className="min-w-[6.5rem] text-right font-display text-base font-semibold text-foreground tabular-nums">
          {prefix}
          {value.toLocaleString("pt-BR")}
          {suffix}
        </span>
      </div>
    </label>
  );
}

function Science() {
  const items = [
    {
      t: "COPSOQ II",
      d: "Validação Portugal 2013 — instrumento internacional para riscos psicossociais.",
    },
    { t: "ISO 45003", d: "Diretrizes para saúde psicológica e segurança no trabalho." },
    { t: "AIHA 5×5", d: "Matriz de probabilidade × severidade para classificação de risco." },
    { t: "Guia MTE 2026", d: "Marco regulatório brasileiro comentado, base normativa da NR-1." },
  ];
  return (
    <section className="relative px-6 py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Ciência aplicada
          </p>
          <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
            Cientificamente ancorada — não inspirada.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">
            Cada métrica, intervenção e recomendação parte de instrumentos validados por décadas de
            pesquisa. Sem achismo, sem moda corporativa — só evidência traduzida em ação executável
            dentro do PGR.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((i) => (
            <div
              key={i.t}
              className="rounded-2xl border border-border bg-card p-5 shadow-soft transition hover:border-primary/40"
            >
              <p className="font-display text-lg font-semibold text-foreground">{i.t}</p>
              <p className="mt-2 text-sm text-muted-foreground">{i.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Methodology() {
  const steps = [
    { n: "01", t: "Diagnóstico", d: "Coleta COPSOQ II com k-anonimato e segmentação por unidade." },
    {
      n: "02",
      t: "Análise",
      d: "Score AIHA 5×5 por dimensão e cruzamento com indicadores de saúde.",
    },
    { n: "03", t: "Plano", d: "Recomendações por hierarquia de controles ISO 45003 + NR-1." },
    { n: "04", t: "Evidência", d: "PDFs auditáveis com hash, versão e responsável." },
    { n: "05", t: "Reavaliação", d: "Ciclos contínuos com comparativos longitudinais." },
  ];

  return (
    <section id="metodologia" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-border bg-gradient-to-br from-card to-secondary/40 p-8 shadow-soft sm:p-14">
        <SectionHeader
          kicker="Metodologia"
          title="Cinco passos com lastro científico e normativo."
          lead="Fundamentado no Guia Oficial MTE 2026 Comentado e no COPSOQ-Manual Portugal 2013."
        />

        <ol className="mt-12 grid gap-6 md:grid-cols-5">
          {steps.map((s, i) => (
            <li
              key={s.n}
              className="relative rounded-2xl border border-border/60 bg-background/70 p-5 backdrop-blur"
            >
              <span className="font-display text-3xl font-semibold text-primary/40">{s.n}</span>
              <h4 className="mt-3 font-display text-lg font-semibold text-foreground">{s.t}</h4>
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
            lead="Assistente de pesquisa com recuperação (RAG) sobre um corpus de referência de NR-1 e ISO 45003. Como todo modelo de linguagem, pode errar: as respostas trazem fontes para verificação humana e não substituem parecer técnico ou jurídico."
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
              <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-sm bg-background/15 px-4 py-3 ring-1 ring-background/20">
                Como dimensionar a amostra mínima para a unidade de Recife?
              </div>
              <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-background text-foreground px-4 py-3 shadow-soft">
                <p>
                  <strong>Direto:</strong> use ≥5 respondentes por recorte para garantir
                  k-anonimato. Para Recife (124 trabalhadores), recomenda-se censo com meta de 80%
                  de adesão.
                </p>
                <p className="mt-2 opacity-90">
                  <strong>Fundamento:</strong> Guia MTE 2026 §4.3 + COPSOQ Portugal 2013, cap. 5.
                </p>
                <p className="mt-2 text-xs opacity-80">
                  Fontes: <em>guia-mte-2026.pdf p.42</em> · <em>copsoq-pt-2013.pdf p.61</em>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Compliance() {
  return (
    <section id="conformidade" className="relative px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHeader
          kicker="Conformidade"
          title="Modelos de documentos para apoiar o processo."
          lead="A plataforma gera rascunhos versionados de documentos de apoio. Cada artefato requer revisão e aprovação humana antes de qualquer uso; não constitui, por si só, prova de conformidade."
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
              Instituto Felicidade Para Todos · 2026
            </p>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-tight text-balance sm:text-5xl">
              Pronto para transformar conformidade em cultura?
            </h2>
            <p className="mt-4 max-w-xl text-base opacity-90">
              Converse com nossa equipe para conhecer a demonstração com dados sintéticos e o
              processo de implantação assistida. Sem coleta de dados de trabalhadores nesta etapa.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <a
              href="mailto:contato@felicidadeparatodos.org"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-background px-6 py-3 text-base font-semibold text-foreground transition hover:bg-background/90"
            >
              Falar com a equipe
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
          <img
            src={logoFull}
            alt="Instituto Felicidade Para Todos"
            width={220}
            height={70}
            className="h-12 w-auto"
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Pesquisa, formação e tecnologia para a saúde mental no trabalho. Inovação, bem-estar e
            sustentabilidade.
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
        <FooterCol title="Instituto" links={["Manifesto", "Pesquisa FIB", "Imprensa", "Contato"]} />
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© 2026 Instituto Felicidade Para Todos. Todos os direitos reservados.</p>
          <p>Feito com rigor científico e cuidado humano.</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: string[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-foreground">{title}</p>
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
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">{kicker}</p>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl">
        {title}
      </h2>
      {lead && (
        <p className="mt-4 text-base leading-relaxed text-muted-foreground text-pretty">{lead}</p>
      )}
    </div>
  );
}
