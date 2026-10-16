import { Link } from "@tanstack/react-router";
import { InstitutionalLogo } from "@/components/InstitutionalLogo";
import { ShieldCheck } from "lucide-react";

export function SignupShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60"
        aria-hidden
      />
      <div className="relative mx-auto grid min-h-screen max-w-7xl grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-2 lg:items-center">
        <aside className="hidden lg:block">
          <Link to="/">
            <InstitutionalLogo className="w-80 rounded-lg bg-card p-3" />
          </Link>
          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> NR-1 · Ciência da Felicidade
          </span>
          <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight text-foreground">
            Gestão de Riscos <span className="text-primary">Psicossociais</span>
          </h1>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            Plataforma científica para mensuração, aprendizagem e transformação do bem-estar
            organizacional com IA e instrumentos validados internacionalmente.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3">
            {[
              { t: "COPSOQ II", s: "Validado 40+ países" },
              { t: "NR-1 Gestão", s: "Deadline 05/2026" },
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

        <section className="w-full">
          <Link to="/" className="lg:hidden">
            <InstitutionalLogo className="rounded-lg bg-card p-2" />
          </Link>
          <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          {children}
          <p className="mt-6 text-center text-xs text-muted-foreground">
            <Link to="/signup" className="hover:text-foreground">
              ← Voltar
            </Link>
            {" · "}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Fazer login
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  icon,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <div className="relative mt-1.5">
        {icon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            {icon}
          </span>
        )}
        <input
          {...props}
          onInvalid={(e) => {
            const el = e.currentTarget;
            const v = el.validity;
            el.setCustomValidity(
              v.valueMissing
                ? "Preencha este campo."
                : v.typeMismatch && el.type === "email"
                  ? "Informe um e-mail válido (ex.: nome@empresa.com)."
                  : v.tooShort
                    ? `Use no mínimo ${el.minLength} caracteres.`
                    : "Valor inválido.",
            );
            props.onInvalid?.(e);
          }}
          onInput={(e) => {
            e.currentTarget.setCustomValidity("");
            props.onInput?.(e);
          }}
          className={`w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30 ${
            icon ? "pl-9" : ""
          }`}
        />
      </div>
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function SubmitBtn({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
    >
      {loading ? "Processando…" : children}
      <span aria-hidden>→</span>
    </button>
  );
}
