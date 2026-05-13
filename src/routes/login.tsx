import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Entrar · Instituto Felicidade Para Todos" },
      { name: "description", content: "Acesse a plataforma NR-1 do Instituto Felicidade Para Todos." },
    ],
  }),
  component: LoginPage,
});

type Mode = "signin" | "signup";

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === "signup") {
        const redirectTo = `${window.location.origin}/dashboard`;
        const { data, error: signErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: { full_name: fullName },
          },
        });
        if (signErr) throw signErr;

        // If session is immediately present, provision org + role
        if (data.session) {
          await provisionOrganization(orgName);
          navigate({ to: "/dashboard" });
        } else {
          setInfo("Confirme seu e-mail para ativar a conta. Após confirmar, faça login.");
        }
      } else {
        const { error: signErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signErr) throw signErr;
        // Ensure org exists; if not, take user to onboarding (skip for now → dashboard handles)
        navigate({ to: "/dashboard" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro inesperado.";
      setError(translateAuthError(msg));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-70" aria-hidden />
      <div className="relative mx-auto flex min-h-screen max-w-7xl items-center justify-center px-6 py-12">
        <div className="w-full max-w-md rounded-3xl border border-border bg-card/90 p-8 shadow-elegant backdrop-blur sm:p-10">
          <Link to="/" className="inline-flex items-center gap-3">
            <img src={logoFull} alt="Instituto Felicidade Para Todos" className="h-12 w-auto" />
          </Link>
          <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-foreground">
            {mode === "signin" ? "Acessar plataforma" : "Criar organização"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signin"
              ? "Bem-vindo de volta. Continue a execução da NR-1."
              : "Cadastre sua organização e inicie o ciclo NR-1 em minutos."}
          </p>

          <div className="mt-6 inline-flex rounded-full border border-border bg-background p-1">
            {(["signin", "signup"] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (m === "signup") {
                    navigate({ to: "/signup" });
                    return;
                  }
                  setMode(m);
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  mode === m
                    ? "bg-gradient-primary text-primary-foreground shadow-soft"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "signin" ? "Entrar" : "Criar conta"}
              </button>
            ))}
          </div>

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <>
                <Input label="Seu nome" value={fullName} onChange={setFullName} required />
                <Input label="Nome da organização" value={orgName} onChange={setOrgName} required />
              </>
            )}
            <Input label="E-mail corporativo" type="email" value={email} onChange={setEmail} required />
            <Input
              label="Senha"
              type="password"
              value={password}
              onChange={setPassword}
              required
              minLength={8}
              hint={mode === "signup" ? "Mínimo 8 caracteres" : undefined}
            />

            {error && (
              <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
            )}
            {info && (
              <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{info}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
            >
              {loading ? "Processando…" : mode === "signin" ? "Entrar" : "Criar organização"}
              <span aria-hidden>→</span>
            </button>
          </form>

          <p className="mt-6 text-xs text-muted-foreground">
            Ao continuar, você aceita a Política de Privacidade do Instituto Felicidade Para Todos.
            Dados protegidos por RLS, k-anonimato ≥5 e LGPD.
          </p>
        </div>
      </div>
    </div>
  );
}

async function provisionOrganization(name: string) {
  const { data: org, error: orgErr } = await supabase
    .from("organizations")
    .insert({ name: name || "Minha organização" })
    .select()
    .single();
  if (orgErr || !org) throw orgErr ?? new Error("Falha ao criar organização.");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão ausente.");

  await supabase.from("profiles").update({ organization_id: org.id }).eq("id", user.id);
  await supabase.from("user_roles").insert({ user_id: user.id, organization_id: org.id, role: "owner" });
}

function translateAuthError(msg: string) {
  if (/invalid login credentials/i.test(msg)) return "Credenciais inválidas. Verifique e-mail e senha.";
  if (/already registered/i.test(msg)) return "Este e-mail já possui conta. Tente entrar.";
  if (/weak password/i.test(msg)) return "Senha fraca. Use ao menos 8 caracteres.";
  return msg;
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  required,
  minLength,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  minLength?: number;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30"
      />
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
