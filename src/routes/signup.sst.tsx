import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Building2, Mail, Lock, User, Hash, Briefcase, Info } from "lucide-react";
import { SignupShell, Field, SubmitBtn } from "@/components/signup/SignupShell";
import { signUpUser, createOrgForSST, translateAuthError, setPersonaProfile, setPendingProvision, clearPendingProvision } from "@/lib/signup";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/signup/sst")({
  head: () => ({ meta: [{ title: "Cadastro de Profissional de SST · Felicidade NR-1" }] }),
  component: SignupSST,
});

type Inst = "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil";

const INSTRUMENTS: { id: Inst; name: string; q: string; t: string; desc: string; rec?: boolean }[] = [
  { id: "copsoq_short", name: "COPSOQ II Curto", q: "~41q", t: "~8min", desc: "Triagem rápida. Ideal para 1ª aplicação e empresas pequenas.", rec: true },
  { id: "copsoq_medium", name: "COPSOQ II Médio", q: "~76q", t: "~18min", desc: "Diagnóstico completo. Padrão para gestão de RH/SST e PGR auditável." },
  { id: "copsoq_long", name: "COPSOQ II Longo", q: "~119q", t: "~30min", desc: "Avaliação aprofundada. Inclui stress somático, cognitivo e família/trabalho." },
  { id: "copsoq_iii_brasil", name: "COPSOQ III Brasil", q: "~53q", t: "~15min", desc: "Adaptado e validado para empresas brasileiras (Bounassar, 2024)." },
];

function SignupSST() {
  const nav = useNavigate();
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [sector, setSector] = useState("");
  const [instrument, setInstrument] = useState<Inst>("copsoq_short");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [accept, setAccept] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password !== confirm) return setError("As senhas não conferem.");
    if (!accept) return setError("Você precisa aceitar os termos.");
    setLoading(true);
    try {
      const r = await signUpUser({ email, password, fullName, persona: "sst", sector });
      if (r.session) {
        const org = await createOrgForSST({ name: orgName, cnpj, sector, instrument });
        nav({ to: "/company", search: { welcome: "1", code: org.invite_code ?? "" } });
      } else {
        // Email confirmation required path: try sign-in then provision
        const { data: signed, error: e2 } = await supabase.auth.signInWithPassword({ email, password });
        if (e2 || !signed.session) {
          setInfo("Confirme seu e-mail e faça login para concluir o cadastro da empresa.");
        } else {
          const org = await createOrgForSST({ name: orgName, cnpj, sector, instrument });
          nav({ to: "/company", search: { welcome: "1", code: org.invite_code ?? "" } });
        }
      }
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "Erro inesperado."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SignupShell title="Cadastro de Profissional de SST" subtitle="Crie sua conta para implementar a NR-1 em empresas">
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Field label="Nome completo" icon={<User className="h-4 w-4" />} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ex: Ana Souza" />
        <Field label="Nome da empresa" icon={<Building2 className="h-4 w-4" />} required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Razão social" />
        <Field label="CNPJ (opcional)" icon={<Hash className="h-4 w-4" />} value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="00.000.000/0001-00" />
        <Field label="Setor" icon={<Briefcase className="h-4 w-4" />} value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Ex: Tecnologia" />

        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Questionário COPSOQ
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
              <Info className="h-3 w-3" /> Validado em 40+ países · Aceito pelo MTE
            </span>
          </div>
          <ul className="mt-2 space-y-2">
            {INSTRUMENTS.map((opt) => {
              const active = instrument === opt.id;
              return (
                <li key={opt.id}>
                  <button
                    type="button"
                    onClick={() => setInstrument(opt.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-primary bg-primary/5 shadow-soft"
                        : "border-border bg-card hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`grid h-5 w-5 place-items-center rounded-full border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                          {active ? "✓" : ""}
                        </span>
                        <p className="font-display text-sm font-semibold text-foreground">{opt.name}</p>
                        {opt.rec && (
                          <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                            Recomendado
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground">{opt.q} · {opt.t}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{opt.desc}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 text-xs text-foreground">
          🔑 <strong>Código de convite:</strong> Ao criar sua conta, um código exclusivo será gerado
          automaticamente para convidar gestores e colaboradores da empresa.
        </div>

        <Field label="E-mail corporativo" type="email" icon={<Mail className="h-4 w-4" />} required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
        <Field label="Senha" type="password" icon={<Lock className="h-4 w-4" />} required minLength={8} hint="Mínimo 8 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="•••••••••" />
        <Field label="Confirmar senha" type="password" icon={<Lock className="h-4 w-4" />} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />

        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5" />
          <span>Li e concordo com os termos de uso e política de privacidade</span>
        </label>

        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {info && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{info}</p>}

        <SubmitBtn loading={loading}>Criar conta</SubmitBtn>
      </form>
    </SignupShell>
  );
}

// Best-effort helper if profile didn't pick up persona via trigger
void setPersonaProfile;
