import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Building2,
  Mail,
  Lock,
  User,
  Hash,
  Briefcase,
  Info,
  ShieldCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Users,
  FileCheck2,
} from "lucide-react";
import { SignupShell, Field } from "@/components/signup/SignupShell";
import {
  signUpUser,
  createOrgForSST,
  translateAuthError,
  setPendingProvision,
  clearPendingProvision,
} from "@/lib/signup";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/signup/sst")({
  head: () => ({ meta: [{ title: "Cadastro de Profissional de SST · Felicidade NR-1" }] }),
  component: SignupSST,
});

type Inst = "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil";

const INSTRUMENTS: { id: Inst; name: string; q: string; t: string; desc: string; rec?: boolean }[] =
  [
    {
      id: "copsoq_short",
      name: "Curto (demo)",
      q: "demo",
      t: "~6min",
      desc: "Demonstração com 16 dimensões-rótulo e dados sintéticos. Instrumento validado em preparação (Onda 1).",
      rec: true,
    },
    {
      id: "copsoq_medium",
      name: "Médio (roadmap)",
      q: "roadmap",
      t: "—",
      desc: "Versão completa governada pelo Instrument Registry. Ainda não disponível.",
    },
    {
      id: "copsoq_long",
      name: "Longo (roadmap)",
      q: "roadmap",
      t: "—",
      desc: "Versão aprofundada governada pelo Instrument Registry. Ainda não disponível.",
    },
    {
      id: "copsoq_iii_brasil",
      name: "Brasil (roadmap)",
      q: "roadmap",
      t: "—",
      desc: "Adaptação brasileira sob validação. Ainda não disponível.",
    },
  ];

const SECTORS = [
  "Tecnologia",
  "Saúde",
  "Educação",
  "Indústria",
  "Construção",
  "Varejo",
  "Serviços",
  "Financeiro",
  "Logística",
  "Agronegócio",
  "Energia",
  "Governo",
];

const STEPS = ["Identidade", "Empresa", "Instrumento", "Confirmação"] as const;

// CNPJ helpers
function maskCNPJ(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}
function isValidCNPJ(v: string) {
  const d = v.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (slice: number) => {
    const nums = d.slice(0, slice).split("").map(Number);
    const factors =
      slice === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = nums.reduce((a, n, i) => a + n * factors[i], 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="mt-6 grid grid-cols-4 gap-2">
      {STEPS.map((label, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <li key={label} className="flex flex-col items-center gap-1.5">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition ${
                done
                  ? "bg-success text-success-foreground"
                  : active
                    ? "bg-gradient-primary text-primary-foreground shadow-soft"
                    : "border border-border bg-muted text-muted-foreground"
              }`}
            >
              {done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
            </div>
            <span
              className={`text-[10px] uppercase tracking-wider ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function SignupSST() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);

  // Step 1
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  // Step 2
  const [orgName, setOrgName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [headcount, setHeadcount] = useState("");
  const [sectors, setSectors] = useState<string[]>([]);

  // Step 3
  const [instrument, setInstrument] = useState<Inst>("copsoq_short");

  // Step 4
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptLGPD, setAcceptLGPD] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const cnpjValid = useMemo(() => !cnpj || isValidCNPJ(cnpj), [cnpj]);

  function validateStep(): string | null {
    if (step === 0) {
      if (!fullName.trim()) return "Informe seu nome completo.";
      if (!/^\S+@\S+\.\S+$/.test(email)) return "E-mail inválido.";
      if (password.length < 8) return "Senha deve ter no mínimo 8 caracteres.";
      if (password !== confirm) return "As senhas não conferem.";
    }
    if (step === 1) {
      if (!orgName.trim()) return "Informe o nome da empresa.";
      if (cnpj && !cnpjValid) return "CNPJ inválido — verifique os dígitos.";
      if (sectors.length === 0) return "Selecione ao menos um setor de atuação.";
    }
    if (step === 3) {
      if (!acceptTerms) return "Aceite os termos de uso.";
      if (!acceptLGPD) return "Confirme o consentimento LGPD.";
    }
    return null;
  }

  function next() {
    const err = validateStep();
    if (err) return setError(err);
    setError(null);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }
  function back() {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  function toggleSector(s: string) {
    setSectors((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateStep();
    if (err) return setError(err);
    setError(null);
    setInfo(null);
    setLoading(true);

    const sectorJoined = sectors.join(", ");
    setPendingProvision({ kind: "org", name: orgName, cnpj, sector: sectorJoined, instrument });

    try {
      const r = await signUpUser({
        email,
        password,
        fullName,
        persona: "sst",
        sector: sectorJoined,
      });
      let session = r.session;
      if (!session) {
        const { data: signed } = await supabase.auth.signInWithPassword({ email, password });
        session = signed.session;
      }
      if (!session) {
        setInfo(
          "Conta criada. Faça login para concluir o cadastro da empresa — seus dados foram salvos.",
        );
        return;
      }
      const org = await createOrgForSST({ name: orgName, cnpj, sector: sectorJoined, instrument });
      clearPendingProvision();
      nav({ to: "/company", search: { welcome: "1", code: org.invite_code ?? "" } });
    } catch (err2) {
      setError(translateAuthError(err2 instanceof Error ? err2.message : "Erro inesperado."));
    } finally {
      setLoading(false);
    }
  }

  const selectedInstrument = INSTRUMENTS.find((i) => i.id === instrument)!;

  return (
    <SignupShell
      title="Ative sua plataforma NR-1"
      subtitle="Onboarding guiado em 4 passos — pronto para o 1º ciclo em minutos."
    >
      <Stepper step={step} />

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {/* STEP 0 — Identidade */}
        {step === 0 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3 text-xs text-foreground">
              <Sparkles className="inline h-3.5 w-3.5 text-primary" /> Você será o{" "}
              <strong>owner</strong> da conta — poderá convidar gestores, RH e colaboradores depois.
            </div>
            <Field
              label="Nome completo"
              icon={<User className="h-4 w-4" />}
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex: Ana Souza"
            />
            <Field
              label="E-mail corporativo"
              type="email"
              icon={<Mail className="h-4 w-4" />}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@empresa.com"
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Senha"
                type="password"
                icon={<Lock className="h-4 w-4" />}
                required
                minLength={8}
                hint="Mín. 8 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="•••••••••"
              />
              <Field
                label="Confirmar"
                type="password"
                icon={<Lock className="h-4 w-4" />}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="•••••••••"
              />
            </div>
          </div>
        )}

        {/* STEP 1 — Empresa */}
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3 text-xs text-foreground">
              <Building2 className="inline h-3.5 w-3.5 text-primary" /> Dados da empresa — usados
              para personalizar a demonstração. Nesta etapa não há coleta de dados de trabalhadores.
            </div>
            <Field
              label="Razão social"
              icon={<Building2 className="h-4 w-4" />}
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Empresa LTDA"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Field
                  label="CNPJ (opcional)"
                  icon={<Hash className="h-4 w-4" />}
                  value={cnpj}
                  onChange={(e) => setCnpj(maskCNPJ(e.target.value))}
                  placeholder="00.000.000/0001-00"
                  hint={cnpj && !cnpjValid ? "⚠ CNPJ inválido" : "Validação automática"}
                />
              </div>
              <Field
                label="Nº de colaboradores"
                type="number"
                icon={<Users className="h-4 w-4" />}
                min={1}
                value={headcount}
                onChange={(e) => setHeadcount(e.target.value)}
                placeholder="Ex: 120"
              />
            </div>

            <div>
              <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Setores de atuação <span className="text-destructive">*</span>
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {SECTORS.map((s) => {
                  const active = sectors.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSector(s)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-soft"
                          : "border-border bg-card text-foreground hover:border-primary/40"
                      }`}
                    >
                      {active && "✓ "}
                      {s}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                <Briefcase className="inline h-3 w-3" /> Selecione todos os setores aplicáveis para
                benchmark comparativo.
              </p>
            </div>
          </div>
        )}

        {/* STEP 2 — Instrumento */}
        {step === 2 && (
          <div className="space-y-3 animate-in fade-in slide-in-from-right-2 duration-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Escolha do instrumento científico
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Info className="h-3 w-3" /> Demonstração com dados sintéticos · instrumento
                validado em preparação
              </span>
            </div>
            <ul className="space-y-2">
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
                          <span
                            className={`grid h-5 w-5 place-items-center rounded-full border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                          >
                            {active ? "✓" : ""}
                          </span>
                          <p className="font-display text-sm font-semibold text-foreground">
                            {opt.name}
                          </p>
                          {opt.rec && (
                            <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                              Recomendado
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {opt.q} · {opt.t}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{opt.desc}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 text-xs text-foreground">
              💡 Você poderá adicionar <strong>SRQ-20</strong> (saúde mental) e{" "}
              <strong>controles psicossociais</strong> após o setup — em ciclos adicionais.
            </div>
          </div>
        )}

        {/* STEP 3 — Confirmação */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Revisão
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Responsável</dt>
                  <dd className="text-right font-medium text-foreground">{fullName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">E-mail</dt>
                  <dd className="text-right font-medium text-foreground">{email}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Empresa</dt>
                  <dd className="text-right font-medium text-foreground">{orgName}</dd>
                </div>
                {cnpj && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">CNPJ</dt>
                    <dd className="text-right font-medium text-foreground">{cnpj}</dd>
                  </div>
                )}
                {headcount && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Colaboradores</dt>
                    <dd className="text-right font-medium text-foreground">{headcount}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Setores</dt>
                  <dd className="text-right font-medium text-foreground">{sectors.join(", ")}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Instrumento</dt>
                  <dd className="text-right font-medium text-foreground">
                    {selectedInstrument.name}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { i: <ShieldCheck className="h-4 w-4" />, t: "LGPD", s: "K-anonimato ≥5" },
                { i: <FileCheck2 className="h-4 w-4" />, t: "NR-1", s: "PGR auditável" },
                { i: <Sparkles className="h-4 w-4" />, t: "IA", s: "EstratégIA RAG" },
              ].map((b) => (
                <div key={b.t} className="rounded-2xl border border-border bg-card p-3">
                  <div className="mx-auto grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
                    {b.i}
                  </div>
                  <p className="mt-1.5 font-display text-xs font-semibold text-foreground">{b.t}</p>
                  <p className="text-[10px] text-muted-foreground">{b.s}</p>
                </div>
              ))}
            </div>

            <label className="flex items-start gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Aceito os{" "}
                <Link className="text-primary hover:underline" to="/terms" target="_blank">
                  termos de uso
                </Link>{" "}
                e a{" "}
                <Link className="text-primary hover:underline" to="/privacy" target="_blank">
                  política de privacidade
                </Link>
                .
              </span>
            </label>
            <label className="flex items-start gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={acceptLGPD}
                onChange={(e) => setAcceptLGPD(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Confirmo que sou o controlador de dados desta empresa (LGPD Art. 5º VI) e atuarei
                como responsável pela conformidade NR-1.
              </span>
            </label>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}
        {info && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">{info}</p>}

        {/* Nav buttons */}
        <div className="flex items-center gap-2 pt-2">
          {step > 0 && (
            <button
              type="button"
              onClick={back}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              <ChevronLeft className="h-4 w-4" /> Voltar
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={next}
              className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
            >
              Continuar <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
            >
              {loading ? "Ativando plataforma…" : "Ativar plataforma"}
              <Sparkles className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </SignupShell>
  );
}
