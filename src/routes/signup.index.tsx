import { createFileRoute, Link } from "@tanstack/react-router";
import { InstitutionalLogo } from "@/components/InstitutionalLogo";
import { ShieldCheck, Users, UserCircle2, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/signup/")({
  head: () => ({
    meta: [
      { title: "Criar conta · Felicidade NR-1" },
      { property: "og:title", content: "Criar conta · Felicidade NR-1" },
      { property: "og:description", content: "Escolha seu perfil para iniciar sua jornada NR-1." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "description",
        content: "Escolha seu perfil para criar uma conta personalizada na plataforma NR-1.",
      },
    ],
  }),
  component: SignupPersona,
});

const personas = [
  {
    to: "/signup/sst" as const,
    title: "Profissional de SST",
    desc: "Consultores e profissionais que implementam a NR-1 para empresas",
    icon: ShieldCheck,
    accent: "from-primary/20 to-primary/5",
  },
  {
    to: "/signup/manager" as const,
    title: "Gestor / RH",
    desc: "Gestores de pessoas, RH e líderes que acompanham o bem-estar organizacional",
    icon: Users,
    accent: "from-blue-500/20 to-blue-500/5",
  },
  {
    to: "/signup/collaborator" as const,
    title: "Colaborador",
    desc: "Acesso de participação condicionado a convite e aos requisitos documentados; não use dados reais nesta demonstração.",
    icon: UserCircle2,
    accent: "from-amber-500/20 to-amber-500/5",
  },
];

function SignupPersona() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60"
        aria-hidden
      />
      <div className="relative mx-auto grid min-h-screen max-w-7xl grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-2 lg:items-center">
        <aside className="hidden lg:block">
          <InstitutionalLogo className="w-80 rounded-lg bg-card p-3" />
          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> NR-1 · Ciência da Felicidade
          </span>
          <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight text-foreground">
            Gestão de Riscos <span className="text-primary">Psicossociais</span>
          </h1>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            Ambiente de demonstração para organizar contexto e decisões de governança. As fases
            futuras dependem de gates operacionais e científicos.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3">
            {[
              { t: "Demonstração", s: "Dados sintéticos" },
              { t: "NR-1", s: "Gates pendentes" },
              { t: "Multi-persona", s: "SST · RH · Colab." },
            ].map((c) => (
              <div
                key={c.t}
                className="rounded-2xl border border-border bg-card/60 p-3 text-center backdrop-blur"
              >
                <p className="font-display text-sm font-semibold text-foreground">{c.t}</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">{c.s}</p>
              </div>
            ))}
          </div>
        </aside>

        <section>
          <Link to="/" className="lg:hidden">
            <InstitutionalLogo className="rounded-lg bg-card p-2" />
          </Link>
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary lg:hidden">
            <ShieldCheck className="h-3.5 w-3.5" /> NR-1 · Ciência da Felicidade
          </span>

          <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground">
            Como você vai usar a plataforma?
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Escolha seu perfil para criar uma conta personalizada
          </p>

          <ul className="mt-8 space-y-4">
            {personas.map((p) => (
              <li key={p.to}>
                <Link
                  to={p.to}
                  className={`group flex items-center gap-4 rounded-2xl border border-border bg-gradient-to-br ${p.accent} p-5 shadow-soft transition hover:border-primary/60 hover:shadow-elegant`}
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-soft">
                    <p.icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <p className="font-display text-base font-semibold text-foreground">
                      {p.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{p.desc}</p>
                  </div>
                  <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-8 text-center text-xs text-muted-foreground">
            Já tem conta?{" "}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Fazer login
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
