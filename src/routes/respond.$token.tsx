import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";
import { Heart, Trophy, Sparkles, Star, ExternalLink, ShieldCheck, Gift, LifeBuoy, Phone, AlertTriangle } from "lucide-react";
import { SRQ20_ITEMS, SRQ20_CITATION, CARE_CHANNELS, type Srq20Answers } from "@/lib/srq20";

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

  if (loading) return <Centered>Carregando convite…</Centered>;
  if (error && !lookup) return <Centered tone="error">{error}</Centered>;
  if (!lookup) return null;
  if (lookup.expired) return <Centered tone="error">Este convite expirou.</Centered>;
  if (lookup.uses_remaining <= 0) return <Centered tone="error">Cota deste convite esgotada.</Centered>;

  if (done) return <CompletionScreen />;

  if (lookup.instrument === "srq20") {
    return <Srq20Flow lookup={lookup} token={token} onDone={() => setDone(true)} />;
  }
  return <CopsoqFlow lookup={lookup} token={token} onDone={() => setDone(true)} />;
}

function CopsoqFlow({ lookup, token, onDone }: { lookup: Lookup; token: string; onDone: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const progress = useMemo(() => {
    const answered = Object.keys(answers).length;
    return Math.round((answered / DIMENSIONS.length) * 100);
  }, [answers]);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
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
    onDone();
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
            <div className="h-full bg-gradient-primary transition-all" style={{ width: `${progress}%` }} aria-label={`Progresso ${progress}%`} />
          </div>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{progress}% concluído</p>

          <ol className="mt-6 space-y-5">
            {DIMENSIONS.map((d, i) => (
              <li key={d.key} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {String(i + 1).padStart(2, "0")}. {d.label}
                  </h3>
                  <span className="text-[11px] uppercase tracking-widest text-muted-foreground">Escala 0–100</span>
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

          {error && <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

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

function Srq20Flow({ lookup, token, onDone }: { lookup: Lookup; token: string; onDone: () => void }) {
  const [answers, setAnswers] = useState<Srq20Answers>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [careOpen, setCareOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);

  const progress = Math.round((Object.keys(answers).length / SRQ20_ITEMS.length) * 100);

  function setAnswer(n: number, v: 0 | 1) {
    setAnswers((a) => ({ ...a, [`srq_${n}`]: v }));
    if (n === 17 && v === 1 && !acknowledged) setCareOpen(true);
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    const payload: Record<string, number> = {};
    for (let i = 1; i <= 20; i++) {
      const v = answers[`srq_${i}`];
      if (v != null) payload[`srq_${i}`] = v;
    }
    const { error } = await supabase.rpc("submit_response", { _token: token, _answers: payload });
    if (error) { setError(translate(error.message)); setSubmitting(false); return; }
    onDone();
  }

  if (!acknowledged) {
    // Consent / pre-screen LGPD reinforced + safety notice
    return (
      <div className="relative min-h-screen bg-background">
        <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50" aria-hidden />
        <div className="relative mx-auto max-w-2xl px-6 py-12">
          <img src={logoFull} alt="" className="h-10 w-auto" />
          <section className="mt-8 rounded-3xl border border-border bg-card p-8 shadow-elegant">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">SRQ-20 · OMS · {lookup.organization_name}</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
              Triagem de Saúde Mental
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              São 20 perguntas curtas (Sim/Não) sobre como você tem se sentido nas <strong>últimas 4 semanas</strong>.
              Tempo estimado: 5 minutos. Suas respostas são <strong>100% anônimas</strong> — não coletamos nome,
              e-mail, IP ou qualquer dado identificável.
            </p>
            <div className="mt-4 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-warning"><LifeBuoy className="h-4 w-4" /> Cuidado importante</p>
              <p className="mt-1 text-muted-foreground">
                Uma das perguntas trata de pensamentos sobre acabar com a vida. Se você está vivendo um momento difícil agora, fale com o <strong>CVV 188</strong> (gratuito, 24h) — eles oferecem escuta sigilosa e gratuita.
              </p>
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground">{SRQ20_CITATION}</p>
            <button
              onClick={() => setAcknowledged(true)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant"
            >
              Concordo e quero começar →
            </button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50" aria-hidden />
      <div className="relative mx-auto max-w-2xl px-6 py-10">
        <header className="flex items-center justify-between">
          <img src={logoFull} alt="" className="h-10 w-auto" />
          <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">100% anônimo</span>
        </header>

        <section className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">SRQ-20 · {lookup.organization_name}</p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground">{lookup.cycle_name}</h1>
          <p className="mt-2 text-xs text-muted-foreground">Nas últimas 4 semanas, você teve…</p>

          <div className="mt-5 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-gradient-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{progress}% concluído</p>

          <ol className="mt-6 space-y-3">
            {SRQ20_ITEMS.map((it) => {
              const val = answers[`srq_${it.n}`];
              return (
                <li key={it.n} className={`rounded-2xl border p-4 transition ${it.sensitive ? "border-warning/40 bg-warning/5" : "border-border bg-background"}`}>
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm text-foreground">
                      <span className="mr-1 font-display font-semibold text-primary">{String(it.n).padStart(2, "0")}.</span> {it.text}
                      {it.sensitive && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-semibold text-warning">
                          <AlertTriangle className="h-3 w-3" /> item sensível
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      { v: 1 as const, l: "Sim" },
                      { v: 0 as const, l: "Não" },
                    ].map((opt) => {
                      const active = val === opt.v;
                      return (
                        <button
                          key={opt.l}
                          type="button"
                          onClick={() => setAnswer(it.n, opt.v)}
                          className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
                            active
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-card text-muted-foreground hover:border-primary/40"
                          }`}
                        >
                          {opt.l}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ol>

          {error && <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

          <button
            disabled={submitting || progress < 100}
            onClick={handleSubmit}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-40"
          >
            {submitting ? "Enviando…" : progress < 100 ? "Responda todas as questões" : "Enviar resposta anônima"} →
          </button>

          <p className="mt-4 text-center text-[10px] text-muted-foreground">{SRQ20_CITATION}</p>
        </section>
      </div>

      {careOpen && <CareScreen onClose={() => setCareOpen(false)} />}
    </div>
  );
}

function CareScreen({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/60 backdrop-blur-sm px-4 py-6">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-warning/40 bg-card p-6 shadow-elegant sm:p-8">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-warning/15 text-warning">
            <Heart className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-warning">Você não está sozinho(a)</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">Cuidar de você importa</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Notamos que você marcou um item sensível. Há pessoas treinadas para ouvir você agora — sem julgamento, sem custo, com total sigilo.
              Sua resposta continua <strong>anônima</strong> e nenhum dado pessoal é compartilhado com a empresa.
            </p>
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {CARE_CHANNELS.map((c) => (
            <li key={c.name} className="flex items-start gap-3 rounded-2xl border border-border bg-background p-4">
              <Phone className="mt-0.5 h-5 w-5 text-primary" />
              <div>
                <p className="font-display text-sm font-semibold text-foreground">{c.name}</p>
                <p className="text-xs font-medium text-primary">{c.contact}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{c.desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <button
          onClick={onClose}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant"
        >
          Entendi — continuar a pesquisa
        </button>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          Você pode encerrar a pesquisa a qualquer momento. O importante é cuidar de você.
        </p>
      </div>
    </div>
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

function CompletionScreen() {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    const duration = 2400;
    const end = Date.now() + duration;
    const colors = ["#f59e0b", "#fbbf24", "#fde68a", "#10b981", "#3b82f6"];
    (function frame() {
      confetti({ particleCount: 4, angle: 60, spread: 70, origin: { x: 0 }, colors });
      confetti({ particleCount: 4, angle: 120, spread: 70, origin: { x: 1 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
    confetti({ particleCount: 140, spread: 100, origin: { y: 0.4 }, colors });
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60" aria-hidden />
      <div className="relative mx-auto max-w-3xl px-6 py-16">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-primary shadow-elegant">
          <Trophy className="h-10 w-10 text-primary-foreground" />
        </div>

        <h1 className="mt-8 text-center font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Parabéns, <span className="text-primary">Colaborador!</span> 🎉
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground sm:text-base">
          Sua participação é fundamental para construir um ambiente de trabalho mais saudável e humano.
        </p>

        <section className="mt-10 rounded-3xl border border-primary/30 bg-card/80 p-6 shadow-elegant backdrop-blur sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Heart className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-primary">Uma mensagem de Felicidade para Todos</p>
              <p className="mt-2 text-base text-foreground">
                Cada resposta nos ajuda a entender melhor como podemos cuidar de{" "}
                <strong className="text-primary">você</strong>.{" "}
                <strong className="text-primary">Felicidade para Todos</strong> acredita que o
                florescimento humano é o verdadeiro motor da excelência organizacional.
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> Suas respostas são 100% anônimas e protegidas por LGPD
              </p>
            </div>
          </div>
        </section>

        <h2 className="mt-12 flex items-center justify-center gap-2 text-center font-display text-xl font-semibold text-foreground">
          <Gift className="h-5 w-5 text-primary" /> Você desbloqueou acesso exclusivo!{" "}
          <Sparkles className="h-5 w-5 text-primary" />
        </h2>

        <div className="mt-6 grid gap-4">
          <UnlockCard
            tag="Para Você"
            tagTone="primary"
            icon={<Heart className="h-5 w-5" />}
            title="A Ciência da Felicidade"
            sub="Ferramenta do Florescimento Humano"
            desc="Fundamentos históricos, frameworks científicos e os grandes arquitetos do bem-estar humano."
            href="https://edtech-da-felicidade.lovable.app/"
          />
          <UnlockCard
            tag="Para Sua Família"
            tagTone="success"
            icon={<Star className="h-5 w-5" />}
            title="Bem-Estar para Adolescentes"
            sub="Baseado no curso de Yale"
            desc="A aula mais popular de Yale. Gratuita, gamificada e com tutoria de IA. Para você e sua família."
            href="https://curso-felicidade-adolescentes-yale.lovable.app/"
          />
        </div>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
          >
            Voltar à Página Principal <span aria-hidden>→</span>
          </Link>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition hover:bg-secondary"
          >
            Explorar depois
          </button>
        </div>

        <footer className="mt-10 text-center text-[11px] text-muted-foreground">
          Instituto Felicidade Para Todos · LGPD · k-anonimato ≥ 5
        </footer>
      </div>
    </div>
  );
}

function UnlockCard({
  tag,
  tagTone,
  icon,
  title,
  sub,
  desc,
  href,
}: {
  tag: string;
  tagTone: "primary" | "success";
  icon: React.ReactNode;
  title: string;
  sub: string;
  desc: string;
  href: string;
}) {
  const tone = tagTone === "primary" ? "bg-primary/10 text-primary border-primary/30" : "bg-success/10 text-success border-success/30";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft transition hover:border-primary/40 hover:shadow-elegant"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </span>
      <div className="flex-1">
        <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone}`}>
          {tag}
        </span>
        <p className="mt-1.5 font-display text-base font-semibold text-foreground">{title}</p>
        <p className="text-xs font-medium text-primary">{sub}</p>
        <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
      </div>
      <ExternalLink className="h-4 w-4 text-muted-foreground transition group-hover:text-primary" />
    </a>
  );
}
