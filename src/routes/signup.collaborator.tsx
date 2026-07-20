import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Hash, ArrowRight, ShieldCheck, Sparkles, Heart, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";

export const Route = createFileRoute("/signup/collaborator")({
  head: () => ({
    meta: [
      { title: "Participar da pesquisa · Felicidade NR-1" },
      {
        name: "description",
        content: "Colaboradores acessam a pesquisa COPSOQ II de forma 100% anônima — sem cadastro.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CollaboratorEntry,
});

// Extracts a 32-char hex token from either a raw token or a full /respond/<token> URL.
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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const token = extractToken(input);
    if (!token) {
      setError("Cole o link completo da pesquisa ou o código de convite.");
      return;
    }
    setLoading(true);
    const { data, error: rpcErr } = await supabase.rpc("invitation_lookup", { _token: token });
    setLoading(false);
    if (rpcErr || !data || data.length === 0) {
      setError("Convite não encontrado. Confira o link com o RH ou o profissional de SST.");
      return;
    }
    const inv = data[0] as { expired: boolean; uses_remaining: number };
    if (inv.expired) return setError("Este convite expirou.");
    if (inv.uses_remaining <= 0) return setError("A cota deste convite já se esgotou.");
    nav({ to: "/respond/$token", params: { token } });
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60"
        aria-hidden
      />
      <div className="relative mx-auto grid min-h-screen max-w-6xl grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-2 lg:items-center">
        <aside className="hidden lg:block">
          <img src={logoFull} alt="" className="h-12 w-auto" />
          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> Participação 100% anônima · LGPD
          </span>
          <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight text-foreground">
            Sua voz transforma o <span className="text-primary">ambiente de trabalho</span>.
          </h1>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            Como colaborador(a), você responde à pesquisa COPSOQ II em ~8 minutos. Não exigimos
            cadastro, login ou e-mail — nenhuma resposta é associada a você.
          </p>

          <ul className="mt-8 space-y-3 text-sm">
            <li className="flex items-start gap-3 rounded-2xl border border-border bg-card/60 p-3 backdrop-blur">
              <Sparkles className="mt-0.5 h-4 w-4 text-primary" />
              <span>
                <strong className="text-foreground">Sem cadastro:</strong> use o link enviado pelo
                seu RH ou SST.
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-2xl border border-border bg-card/60 p-3 backdrop-blur">
              <Heart className="mt-0.5 h-4 w-4 text-primary" />
              <span>
                <strong className="text-foreground">Após responder</strong> você desbloqueia o curso{" "}
                <em>Ciência da Felicidade</em> gratuitamente.
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-2xl border border-border bg-card/60 p-3 backdrop-blur">
              <Star className="mt-0.5 h-4 w-4 text-primary" />
              <span>
                <strong className="text-foreground">Bônus família:</strong> acesso ao curso de Yale
                para adolescentes.
              </span>
            </li>
          </ul>
        </aside>

        <section>
          <Link to="/" className="lg:hidden">
            <img src={logoFull} alt="" className="h-10 w-auto" />
          </Link>

          <div className="mt-6 rounded-3xl border border-border bg-card p-7 shadow-elegant sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              Participar da pesquisa
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
              Acessar minha pesquisa
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Cole abaixo o <strong>link da pesquisa</strong> ou o{" "}
              <strong>código de convite</strong> que você recebeu do seu RH/SST.
            </p>

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Link ou código de convite
                </span>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 focus-within:border-primary">
                  <Hash className="h-4 w-4 text-muted-foreground" />
                  <input
                    autoFocus
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Cole o link recebido ou o código"
                    className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Ex.: https://…/respond/abc123… ou abc123…
                </p>
              </label>

              {error && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-50"
              >
                {loading ? "Validando…" : "Iniciar pesquisa anônima"}{" "}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 rounded-2xl border border-success/30 bg-success/5 p-4 text-xs text-success">
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" /> Anonimato garantido
              </p>
              <p className="mt-1 text-success/80">
                Nenhum nome, e-mail ou IP é vinculado às respostas. k-anonimato ≥ 5.
              </p>
            </div>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              Não tem o link?{" "}
              <span className="font-medium text-foreground">
                Peça ao seu RH ou ao profissional de SST
              </span>{" "}
              da sua empresa.
            </p>
            <p className="mt-2 text-center text-xs text-muted-foreground">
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
