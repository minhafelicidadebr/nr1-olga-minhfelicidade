import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Hash, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";

export const Route = createFileRoute("/signup/collaborator")({
  head: () => ({
    meta: [
      { title: "Acesso de participação · Felicidade NR-1" },
      {
        name: "description",
        content:
          "Acesso condicionado a convite. A demonstração utiliza dados sintéticos e não deve receber dados reais.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CollaboratorEntry,
});

function extractToken(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const urlMatch = cleaned.match(/respond\/([a-zA-Z0-9-]{8,})/);
  const candidate = (urlMatch ? urlMatch[1] : cleaned).replace(/[^a-zA-Z0-9-]/g, "");
  return candidate.length >= 8 ? candidate : null;
}

function CollaboratorEntry() {
  const nav = useNavigate();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const token = extractToken(input);
    if (!token) {
      setError("Cole o link completo da demonstração ou o código de convite.");
      return;
    }
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc("invitation_lookup", { _token: token });
    setLoading(false);
    if (rpcError || !data || data.length === 0) {
      setError("Convite não encontrado. Confira o link com o responsável pela organização.");
      return;
    }
    const invitation = data[0] as { expired: boolean; uses_remaining: number };
    if (invitation.expired) return setError("Este convite expirou.");
    if (invitation.uses_remaining <= 0) return setError("A cota deste convite já se esgotou.");
    nav({ to: "/respond/$token", params: { token } });
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60"
        aria-hidden="true"
      />
      <div className="relative mx-auto grid min-h-screen max-w-5xl gap-10 px-6 py-12 lg:grid-cols-2 lg:items-center">
        <aside className="hidden lg:block">
          <img src={logoFull} alt="Instituto Felicidade Para Todos" className="h-12 w-auto" />
          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" /> Participação condicionada
          </span>
          <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight text-foreground">
            Acesso por convite, com limites claros.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">
            Este fluxo é separado da jornada comercial. A demonstração usa dados sintéticos; não
            insira respostas ou informações reais de trabalhadores.
          </p>
        </aside>

        <section>
          <Link to="/" className="lg:hidden">
            <img src={logoFull} alt="Instituto Felicidade Para Todos" className="h-10 w-auto" />
          </Link>
          <div className="mt-6 rounded-3xl border border-border bg-card p-7 shadow-elegant sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Acesso condicionado
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
              Verificar convite
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Cole o link ou código recebido do responsável pela demonstração.
            </p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Link ou código
                </span>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 focus-within:border-primary">
                  <Hash className="size-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    autoFocus
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder="Cole o link ou o código"
                    className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
                  />
                </div>
              </label>
              {error && (
                <p
                  className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  role="alert"
                >
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-50"
              >
                {loading ? "Verificando…" : "Verificar convite"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </form>
            <p className="mt-6 rounded-xl border border-border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
              A disponibilidade, o escopo e os controles de qualquer fase futura dependem de gates
              documentados. Não há promessa de anonimato absoluto nesta página.
            </p>
            <p className="mt-6 text-center text-xs text-muted-foreground">
              Você é gestor ou SST?{" "}
              <Link to="/signup" className="font-semibold text-primary hover:underline">
                Voltar para escolher perfil
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
