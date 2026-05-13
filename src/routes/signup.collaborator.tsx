import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Mail, Lock, User, Hash, Briefcase } from "lucide-react";
import { SignupShell, Field, SubmitBtn } from "@/components/signup/SignupShell";
import { signUpUser, joinOrgByCode, translateAuthError } from "@/lib/signup";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/signup/collaborator")({
  head: () => ({ meta: [{ title: "Cadastro de Colaborador · Felicidade NR-1" }] }),
  component: SignupCollab,
});

function SignupCollab() {
  const nav = useNavigate();
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [sector, setSector] = useState("");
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
      const r = await signUpUser({ email, password, fullName, persona: "collaborator", sector });
      let session = r.session;
      if (!session) {
        const { data, error: e2 } = await supabase.auth.signInWithPassword({ email, password });
        if (e2 || !data.session) {
          setInfo("Confirme seu e-mail e faça login para participar da pesquisa.");
          return;
        }
        session = data.session;
      }
      await joinOrgByCode(code.trim(), "collaborator", sector);
      nav({ to: "/dashboard" });
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "Erro inesperado."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SignupShell title="Cadastro de Colaborador" subtitle="Participe da pesquisa de clima organizacional">
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Field label="Nome completo" icon={<User className="h-4 w-4" />} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ex: Ana Souza" />
        <Field
          label="Código da empresa"
          icon={<Hash className="h-4 w-4" />}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Ex: ABB7E790"
          hint="Solicite ao profissional de SST ou administrador da sua empresa"
        />
        <Field label="Setor / Departamento" icon={<Briefcase className="h-4 w-4" />} value={sector} onChange={(e) => setSector(e.target.value)} placeholder="Ex: RH, TI, Operações" />
        <Field label="E-mail" type="email" icon={<Mail className="h-4 w-4" />} required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
        <Field label="Senha" type="password" icon={<Lock className="h-4 w-4" />} required minLength={8} hint="Mínimo 8 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} />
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
