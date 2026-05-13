import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";
import { Heart, Trophy, Sparkles, Star, ExternalLink, ShieldCheck, Gift } from "lucide-react";

export const Route = createFileRoute("/respond/$token")({
  head: () => ({
    meta: [
      { title: "Avaliação NR-1 anônima · Instituto Felicidade Para Todos" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RespondPage,
});

// COPSOQ II — Médio (subset operacional, escala 0–100)
const DIMENSIONS: { key: string; label: string; help: string }[] = [
  { key: "demandas_quantitativas", label: "Demandas quantitativas", help: "Volume e ritmo de trabalho." },
  { key: "demandas_emocionais", label: "Demandas emocionais", help: "Carga emocional do trabalho." },
  { key: "ritmo_de_trabalho", label: "Ritmo de trabalho", help: "Velocidade exigida." },
  { key: "influencia_no_trabalho", label: "Influência no trabalho", help: "Autonomia sobre como/quando trabalhar." },
  { key: "possibilidade_de_desenvolvimento", label: "Possibilidade de desenvolvimento", help: "Aprendizagem e crescimento." },
  { key: "significado_do_trabalho", label: "Significado do trabalho", help: "Sentido percebido." },
  { key: "previsibilidade", label: "Previsibilidade", help: "Informações sobre mudanças." },
  { key: "reconhecimento", label: "Reconhecimento", help: "Valorização recebida." },
  { key: "clareza_de_papel", label: "Clareza de papel", help: "Clareza sobre responsabilidades." },
  { key: "apoio_social_colegas", label: "Apoio social de colegas", help: "Suporte da equipe." },
  { key: "apoio_social_superiores", label: "Apoio social de superiores", help: "Suporte da liderança." },
  { key: "qualidade_lideranca", label: "Qualidade da liderança", help: "Competência da gestão." },
  { key: "justica_e_respeito", label: "Justiça e respeito", help: "Tratamento equitativo." },
  { key: "confianca_vertical", label: "Confiança vertical", help: "Confiança na gestão." },
  { key: "conflito_trabalho_familia", label: "Conflito trabalho-família", help: "Interferência na vida pessoal (invertida)." },
  { key: "assedio_e_violencia", label: "Exposição a assédio/violência", help: "Frequência percebida (invertida)." },
];

const SCALE = [
  { v: 0, l: "Nunca / muito ruim" },
  { v: 25, l: "Raramente" },
  { v: 50, l: "Às vezes" },
  { v: 75, l: "Frequentemente" },
  { v: 100, l: "Sempre / muito bom" },
];

type Lookup = {
  invitation_id: string;
  cycle_id: string;
  cycle_name: string;
  instrument: string;
  unit_id: string | null;
  unit_name: string | null;
  organization_name: string;
  uses_remaining: number;
  expired: boolean;
};

function RespondPage() {
  const { token } = Route.useParams();
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc("invitation_lookup", { _token: token });
      if (error) setError("Convite inválido ou indisponível.");
      else if (!data || data.length === 0) setError("Convite não encontrado.");
      else setLookup(data[0] as Lookup);
      setLoading(false);
    })();
  }, [token]);

  const progress = useMemo(() => {
    const answered = Object.keys(answers).length;
    return Math.round((answered / DIMENSIONS.length) * 100);
  }, [answers]);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    // For dimensions where higher = worse (conflito, assédio), invert before sending.
    const normalized: Record<string, number> = {};
    for (const d of DIMENSIONS) {
      const v = answers[d.key];
      if (v == null) continue;
      const inverted = d.key === "conflito_trabalho_familia" || d.key === "assedio_e_violencia";
      normalized[d.key] = inverted ? 100 - v : v;
    }
    const { error } = await supabase.rpc("submit_response", { _token: token, _answers: normalized });
    if (error) {
      setError(translate(error.message));
      setSubmitting(false);
      return;
    }
    setDone(true);
  }

  if (loading) return <Centered>Carregando convite…</Centered>;
  if (error && !lookup) return <Centered tone="error">{error}</Centered>;
  if (!lookup) return null;
  if (lookup.expired) return <Centered tone="error">Este convite expirou.</Centered>;
  if (lookup.uses_remaining <= 0) return <Centered tone="error">Cota deste convite esgotada.</Centered>;

  if (done) {
    return (
      <Centered tone="success">
        <div className="text-center">
          <p className="font-display text-2xl font-semibold text-foreground">Resposta registrada anonimamente.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Obrigado por contribuir com a saúde mental no trabalho. Sua resposta é confidencial e
            agregada com mínimo de 5 pessoas (k-anonimato).
          </p>
        </div>
      </Centered>
    );
  }

  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50" aria-hidden />
      <div className="relative mx-auto max-w-3xl px-6 py-10">
        <header className="flex items-center justify-between">
          <img src={logoFull} alt="Instituto Felicidade Para Todos" className="h-10 w-auto" />
          <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            100% anônimo
          </span>
        </header>

        <section className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            COPSOQ II · {lookup.organization_name}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
            {lookup.cycle_name}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {lookup.unit_name ? `Recorte: ${lookup.unit_name} · ` : ""}
            Avaliação psicossocial NR-1. Suas respostas não identificam você.
          </p>

          <div className="mt-6 h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-gradient-primary transition-all"
              style={{ width: `${progress}%` }}
              aria-label={`Progresso ${progress}%`}
            />
          </div>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{progress}% concluído</p>

          <ol className="mt-6 space-y-5">
            {DIMENSIONS.map((d, i) => (
              <li key={d.key} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {String(i + 1).padStart(2, "0")}. {d.label}
                  </h3>
                  <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    Escala 0–100
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{d.help}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {SCALE.map((s) => {
                    const active = answers[d.key] === s.v;
                    return (
                      <button
                        key={s.v}
                        type="button"
                        onClick={() => setAnswers((a) => ({ ...a, [d.key]: s.v }))}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:border-primary/40"
                        }`}
                      >
                        <span className="block font-display text-base">{s.v}</span>
                        <span className="block">{s.l}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ol>

          {error && (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
          )}

          <button
            disabled={submitting || progress < 100}
            onClick={handleSubmit}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-40"
          >
            {submitting ? "Enviando…" : progress < 100 ? "Responda todas as dimensões" : "Enviar resposta anônima"} →
          </button>
        </section>

        <footer className="mt-6 text-center text-[11px] text-muted-foreground">
          Instituto Felicidade Para Todos · LGPD · k-anonimato ≥ 5 · COPSOQ-Manual Portugal 2013
        </footer>
      </div>
    </div>
  );
}

function Centered({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "error" | "success";
}) {
  const cls =
    tone === "error" ? "text-destructive" : tone === "success" ? "text-success" : "text-muted-foreground";
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6">
      <div className={`max-w-md text-center text-sm ${cls}`}>{children}</div>
    </div>
  );
}

function translate(msg: string) {
  if (/invalid_token/.test(msg)) return "Convite inválido.";
  if (/expired/.test(msg)) return "Este convite expirou.";
  if (/exhausted/.test(msg)) return "Cota deste convite esgotada.";
  return "Não foi possível registrar sua resposta. Tente novamente.";
}
