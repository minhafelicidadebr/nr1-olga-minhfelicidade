import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";
import estrategiaAvatar from "@/assets/estrategia-avatar.png";
import {
  Heart,
  Trophy,
  Sparkles,
  Star,
  ExternalLink,
  ShieldCheck,
  Gift,
  LifeBuoy,
  Phone,
  AlertTriangle,
  ArrowLeft,
  ShieldHalf,
} from "lucide-react";
import { SRQ20_ITEMS, SRQ20_CITATION, CARE_CHANNELS, type Srq20Answers } from "@/lib/srq20";
import { DEMO_INSTRUMENT } from "@/lib/instruments/demo-instrument";
import { getInstrumentByVersionId } from "@/lib/instruments/registry";
import { deriveRendererModel } from "@/lib/instruments/deriveRendererModel";
import { CanonicalInstrumentFlow } from "@/components/CanonicalInstrumentFlow";
import { RealPilotConsentFlow } from "@/components/RealPilotConsentFlow";
import type { InstrumentManifest } from "@/lib/instruments/types";

export const Route = createFileRoute("/respond/$token")({
  head: () => ({
    meta: [
      { title: "Pesquisa de percepção · Instituto Felicidade Para Todos" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RespondPage,
});

type Lookup = {
  cycle_id: string;
  cycle_name: string;
  instrument: string;
  unit_id: string | null;
  unit_name: string | null;
  organization_name: string;
  uses_remaining: number;
  expired: boolean;
  // Onda de fechamento do bloqueador P0 "Instrumento canônico governado"
  // (Requirement 5.1/5.4): vínculo ciclo→versão do Instrument Registry.
  // `null` para ciclos legados/demo (comportamento atual preservado).
  instrument_version_id: string | null;
  // REAL-PILOT-ACTIVATION: 'synthetic' (comportamento preservado) ou
  // 'real_worker' apenas quando pilot_activations chegou a status=activated
  // para este ciclo. Determina qual componente de consentimento é exibido;
  // não concede nenhum acesso novo por si só (submit_real_pilot_response
  // reaplica a checagem no servidor de forma independente).
  data_classification: string;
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
      else setLookup(data[0] as unknown as Lookup);
      setLoading(false);
    })();
  }, [token]);

  if (loading) return <Centered>Carregando convite…</Centered>;
  if (error && !lookup) return <Centered tone="error">{error}</Centered>;
  if (!lookup) return null;
  if (lookup.expired) return <Centered tone="error">Este convite expirou.</Centered>;
  if (lookup.uses_remaining <= 0)
    return <Centered tone="error">Cota deste convite esgotada.</Centered>;

  if (done) return <CompletionScreen />;

  if (lookup.instrument === "srq20") {
    return <Srq20Flow lookup={lookup} token={token} onDone={() => setDone(true)} />;
  }

  // Requirement 5.1/5.2: resolve o manifesto a partir do Cycle_Instrument_Binding.
  // - Sem binding (ciclo legado/demo, caso hoje universal): usa DEMO_INSTRUMENT,
  //   comportamento 100% preservado.
  // - Binding presente e resolvido no Registry: usa o manifesto governado.
  // - Binding presente mas quebrado (não encontrado): erro duro, SEM fallback
  //   silencioso para DEMO_INSTRUMENT nem qualquer outro manifesto.
  let manifest: InstrumentManifest;
  if (lookup.instrument_version_id == null) {
    manifest = DEMO_INSTRUMENT;
  } else {
    const resolved = getInstrumentByVersionId(lookup.instrument_version_id);
    if (!resolved) {
      return (
        <Centered tone="error">
          O instrumento vinculado a esta avaliação não foi encontrado. Contate o administrador da
          organização.
        </Centered>
      );
    }
    manifest = resolved;
  }

  if (manifest.scoring.method === "sum_by_dimension") {
    // REAL-PILOT-ACTIVATION: data_classification is set by activate_pilot,
    // never by this client. A cycle showing 'real_worker' here has already
    // passed request → dpo approval → activation server-side; this branch
    // only selects which consent copy and which submission RPC to use.
    if (lookup.data_classification === "real_worker") {
      return (
        <RealPilotConsentFlow
          token={token}
          cycleName={lookup.cycle_name}
          organizationName={lookup.organization_name}
          manifest={manifest}
          onDone={() => setDone(true)}
        />
      );
    }
    return (
      <CanonicalInstrumentFlow
        token={token}
        cycleName={lookup.cycle_name}
        organizationName={lookup.organization_name}
        manifest={manifest}
        onDone={() => setDone(true)}
      />
    );
  }

  return (
    <CopsoqFlow lookup={lookup} token={token} manifest={manifest} onDone={() => setDone(true)} />
  );
}

// 3 blocos agrupando as 16 dimensões-rótulo (DEMO) — narrativa da Sra. EstratégIA
const CLUSTERS: {
  id: string;
  title: string;
  subtitle: string;
  intro: string;
  outro: string;
  dims: string[];
}[] = [
  {
    id: "demandas",
    title: "Parte 1 · Demandas do Trabalho",
    subtitle: "Como o trabalho chega até você",
    intro:
      "Vamos começar entendendo o quanto o seu trabalho exige de você. Não existe resposta certa — só a sua verdade conta.",
    outro:
      "Você concluiu a primeira parte. Já temos sinais valiosos sobre a sua carga de trabalho.",
    dims: [
      "demandas_quantitativas",
      "demandas_emocionais",
      "ritmo_de_trabalho",
      "conflito_trabalho_familia",
    ],
  },
  {
    id: "organizacao",
    title: "Parte 2 · Organização & Conteúdo",
    subtitle: "Autonomia, sentido e clareza",
    intro:
      "Agora vamos olhar para como o trabalho é organizado e o sentido que ele faz para você. Responda pensando nas últimas semanas.",
    outro:
      "Excelente! A organização do trabalho é um dos pilares do bem-estar — você já avançou muito.",
    dims: [
      "influencia_no_trabalho",
      "possibilidade_de_desenvolvimento",
      "significado_do_trabalho",
      "previsibilidade",
      "clareza_de_papel",
    ],
  },
  {
    id: "relacoes",
    title: "Parte 3 · Relações & Liderança",
    subtitle: "Apoio, confiança e respeito",
    intro:
      "Última parte — o lado humano do trabalho: apoio, liderança e respeito. Sua percepção aqui é especialmente importante.",
    outro:
      "Você chegou ao final! Suas respostas vão alimentar evidências auditáveis para promover um ambiente mais saudável.",
    dims: [
      "reconhecimento",
      "apoio_social_colegas",
      "apoio_social_superiores",
      "qualidade_lideranca",
      "justica_e_respeito",
      "confianca_vertical",
      "assedio_e_violencia",
    ],
  },
];

const ENCOURAGEMENT: Record<number, string> = {
  25: "Ótimo ritmo! Você já completou um quarto. 💪",
  50: "Metade do caminho! Sua voz está ganhando forma.",
  75: "Quase lá — só mais um passo importante.",
};

function popConfetti(intense = false) {
  const colors = ["#f59e0b", "#fbbf24", "#10b981", "#3b82f6", "#a78bfa"];
  if (intense) {
    confetti({ particleCount: 90, spread: 80, origin: { y: 0.5 }, colors });
  } else {
    confetti({ particleCount: 22, spread: 55, origin: { y: 0.6 }, scalar: 0.7, colors });
  }
}

function CopsoqFlow({
  lookup,
  token,
  manifest,
  onDone,
}: {
  lookup: Lookup;
  token: string;
  manifest: InstrumentManifest;
  onDone: () => void;
}) {
  // Requirement 5.1/5.3: dimensões, chaves invertidas e escala vêm do
  // manifesto resolvido (via deriveRendererModel), não mais de constantes
  // hardcoded de módulo. Para o caso hoje universal (manifest === DEMO_INSTRUMENT),
  // produz exatamente os mesmos valores de antes — sem regressão.
  const {
    dimensions: DIMENSIONS,
    invertedKeys: INVERTED_KEYS,
    scale: SCALE,
  } = useMemo(() => deriveRendererModel(manifest), [manifest]);
  const flatDims = useMemo(
    () =>
      CLUSTERS.flatMap((c) =>
        c.dims.map((k) => ({ ...DIMENSIONS.find((d) => d.key === k)!, cluster: c.id })),
      ),
    [DIMENSIONS],
  );
  const total = flatDims.length;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [idx, setIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const lastMilestone = useRef(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const current = flatDims[idx];
  const currentCluster = CLUSTERS.find((c) => c.id === current?.cluster)!;
  const clusterStart = flatDims.findIndex((d) => d.cluster === currentCluster.id);
  const isFirstOfCluster = idx === clusterStart;
  const isLastOfCluster = idx === clusterStart + currentCluster.dims.length - 1;
  const progress = Math.round((Object.keys(answers).length / total) * 100);
  const clusterIndex = CLUSTERS.findIndex((c) => c.id === currentCluster.id);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [idx, showIntro]);

  // Keyboard 1-5 shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (showIntro || idx >= total) return;
      const map: Record<string, number> = { "1": 0, "2": 25, "3": 50, "4": 75, "5": 100 };
      if (map[e.key] !== undefined) pick(map[e.key]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, showIntro]);

  function pick(v: number) {
    if (!current) return;
    const next = { ...answers, [current.key]: v };
    setAnswers(next);
    const pct = Math.round((Object.keys(next).length / total) * 100);
    // Milestone confetti
    const milestone = [25, 50, 75].find((m) => pct >= m && lastMilestone.current < m);
    if (milestone) {
      lastMilestone.current = milestone;
      popConfetti();
    } else {
      // tiny celebrate
      confetti({
        particleCount: 8,
        spread: 40,
        origin: { y: 0.65 },
        scalar: 0.6,
        colors: ["#f59e0b", "#10b981"],
      });
    }
    // Advance after a tiny delay so the user sees the active state
    setTimeout(() => {
      if (idx + 1 < total) setIdx(idx + 1);
      else handleSubmit(next);
    }, 280);
  }

  function back() {
    if (idx === 0) return;
    setIdx(idx - 1);
  }

  async function handleSubmit(final: Record<string, number>) {
    setSubmitting(true);
    setError(null);
    const normalized: Record<string, number> = {};
    for (const d of DIMENSIONS) {
      const v = final[d.key];
      if (v == null) continue;
      const inverted = INVERTED_KEYS.has(d.key);
      normalized[d.key] = inverted ? 100 - v : v;
    }
    const { error } = await supabase.rpc("submit_response", {
      _token: token,
      _answers: normalized,
    });
    if (error) {
      setError(translate(error.message));
      setSubmitting(false);
      return;
    }
    popConfetti(true);
    onDone();
  }

  // Intro de cluster: aparece quando entramos na primeira pergunta de um cluster e ainda não há resposta para ela
  const showClusterIntro = isFirstOfCluster && answers[current?.key ?? ""] == null && !showIntro;

  return (
    <div className="relative min-h-screen bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50"
        aria-hidden
      />
      <div className="relative mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-8">
        {/* Header */}
        <header className="flex items-center justify-between">
          <img
            src={logoFull}
            alt="Instituto Felicidade Para Todos"
            className="h-9 w-auto sm:h-10"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-[11px] font-semibold text-success">
            <ShieldHalf className="h-3 w-3" /> Confidencial · resultados agregados
          </span>
        </header>

        {/* Chat frame */}
        <section className="relative mt-5 flex flex-1 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-elegant">
          {/* Chat header */}
          <div className="flex items-center gap-3 border-b border-border bg-gradient-to-r from-primary/10 via-primary/5 to-accent/10 px-4 py-3 sm:px-5">
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full ring-2 ring-primary/30">
              <img
                src={estrategiaAvatar}
                alt="Sra. EstratégIA"
                className="h-full w-full object-cover"
              />
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-card" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-semibold text-foreground">
                Sra. EstratégIA
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {lookup.cycle_name} · {lookup.organization_name}
              </p>
            </div>
            <div className="hidden sm:block text-right">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Progresso
              </p>
              <p className="font-display text-sm font-semibold text-primary">{progress}%</p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="relative h-1.5 w-full bg-secondary">
            <div
              className="h-full bg-gradient-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
              aria-label={`Progresso ${progress}%`}
            />
            {/* Cluster markers */}
            {CLUSTERS.map((c, i) => {
              const before = CLUSTERS.slice(0, i).reduce((s, x) => s + x.dims.length, 0);
              const left = (before / total) * 100;
              return (
                <span
                  key={c.id}
                  className="absolute top-0 h-full w-px bg-card/70"
                  style={{ left: `${left}%` }}
                  aria-hidden
                />
              );
            })}
          </div>

          {/* Conversation scroller */}
          <div
            ref={scrollerRef}
            className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6"
          >
            {/* Welcome */}
            <Bubble who="bot">
              <p className="text-sm">
                Olá! 👋 Eu sou a <strong>Sra. EstratégIA</strong>, sua acompanhante nesta avaliação.
                Vou conduzir você por <strong>3 partes curtas</strong> ({total} perguntas no total ·
                ~6 min). Esta é uma demonstração com dados sintéticos.
              </p>
              <p className="mt-2 text-sm">
                Suas respostas são <strong>confidenciais</strong> e reportadas apenas de forma
                agregada (k-anonimato ≥ 5). Não existe certo ou errado — eu só preciso da sua
                percepção honesta. Pronto(a)?
              </p>
            </Bubble>

            {showIntro && (
              <div className="flex justify-end">
                <button
                  onClick={() => setShowIntro(false)}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95"
                >
                  Vamos começar <span aria-hidden>→</span>
                </button>
              </div>
            )}

            {!showIntro && (
              <>
                {/* Cluster intro */}
                {showClusterIntro && (
                  <Bubble who="bot" tone="accent">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                      {currentCluster.title}
                    </p>
                    <p className="mt-1 font-display text-base font-semibold text-foreground">
                      {currentCluster.subtitle}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">{currentCluster.intro}</p>
                  </Bubble>
                )}

                {/* Past answers (compact) */}
                {flatDims.slice(0, idx).map((d) => {
                  const v = answers[d.key];
                  const label = SCALE.find((s) => s.v === v)?.l ?? "";
                  return (
                    <div key={d.key} className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary/10 px-3 py-2 text-[11px] text-primary">
                        <span className="font-semibold">{d.label}:</span> {label}
                      </div>
                    </div>
                  );
                })}

                {/* Current question */}
                {current && (
                  <Bubble who="bot" key={current.key}>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      Pergunta {idx + 1} de {total} · {currentCluster.title.split("·")[0].trim()}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold text-foreground sm:text-xl">
                      {current.label}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">{current.help}</p>

                    {/* Scale — visual gradient buttons */}
                    <div
                      className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2"
                      role="radiogroup"
                      aria-label={current.label}
                    >
                      {SCALE.map((s, i) => {
                        const active = answers[current.key] === s.v;
                        const intensity = i / 4; // 0..1
                        return (
                          <button
                            key={s.v}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => pick(s.v)}
                            title={`${s.l} (tecla ${i + 1})`}
                            className={`group relative flex min-h-[88px] flex-col items-center justify-center rounded-2xl border-2 px-1 py-2 text-center transition-all hover:-translate-y-0.5 hover:shadow-elegant focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              active
                                ? "border-primary bg-primary/10 shadow-elegant"
                                : "border-border bg-card hover:border-primary/40"
                            }`}
                            style={{
                              background: active
                                ? undefined
                                : `linear-gradient(180deg, hsl(var(--card)) 60%, color-mix(in oklch, hsl(var(--primary)) ${intensity * 18}%, transparent))`,
                            }}
                          >
                            <span
                              className={`font-display text-xl font-bold leading-none ${active ? "text-primary" : "text-foreground"}`}
                            >
                              {s.v}
                            </span>
                            <span className="mt-1 text-[10px] leading-tight text-muted-foreground sm:text-[11px]">
                              {s.l}
                            </span>
                            <kbd className="absolute right-1 top-1 hidden rounded bg-secondary px-1 text-[9px] font-semibold text-muted-foreground sm:inline">
                              {i + 1}
                            </kbd>
                          </button>
                        );
                      })}
                    </div>

                    <p className="mt-3 flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>← menos</span>
                      <span>Clique para responder e avançar</span>
                      <span>mais →</span>
                    </p>
                  </Bubble>
                )}

                {/* Milestone encouragement */}
                {ENCOURAGEMENT[lastMilestone.current] && (
                  <Bubble who="bot" tone="success">
                    <p className="text-sm">{ENCOURAGEMENT[lastMilestone.current]}</p>
                  </Bubble>
                )}

                {/* Cluster outro */}
                {current &&
                  isLastOfCluster &&
                  answers[current.key] != null &&
                  clusterIndex < CLUSTERS.length - 1 && (
                    <Bubble who="bot" tone="success">
                      <p className="text-sm">{currentCluster.outro}</p>
                    </Bubble>
                  )}
              </>
            )}

            {error && (
              <div className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            {submitting && (
              <Bubble who="bot">
                <p className="text-sm">Registrando sua resposta com segurança…</p>
              </Bubble>
            )}
          </div>

          {/* Footer composer */}
          <div className="flex items-center justify-between gap-3 border-t border-border bg-background/60 px-4 py-3 sm:px-5">
            <button
              onClick={back}
              disabled={idx === 0 || showIntro || submitting}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-foreground disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Voltar
            </button>
            <p className="hidden flex-1 text-center text-[11px] text-muted-foreground sm:block">
              k-anonimato ≥ 5 · resultados agregados · DEMO SINTÉTICA
            </p>
            <span className="font-display text-xs font-semibold text-primary sm:hidden">
              {progress}%
            </span>
          </div>
        </section>

        <footer className="mt-4 text-center text-[10px] text-muted-foreground">
          Instituto Felicidade Para Todos · Avaliação NR-1 psicossocial
        </footer>
      </div>
    </div>
  );
}

function Bubble({
  who,
  tone = "default",
  children,
}: {
  who: "bot" | "user";
  tone?: "default" | "accent" | "success";
  children: React.ReactNode;
}) {
  if (who === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-primary px-4 py-2.5 text-sm text-primary-foreground shadow-soft">
          {children}
        </div>
      </div>
    );
  }
  const toneCls =
    tone === "accent"
      ? "border-primary/30 bg-primary/5"
      : tone === "success"
        ? "border-success/30 bg-success/5"
        : "border-border bg-background";
  return (
    <div className="flex items-end gap-2 animate-fade-in">
      <img
        src={estrategiaAvatar}
        alt=""
        aria-hidden
        className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-primary/20"
      />
      <div
        className={`max-w-[88%] rounded-2xl rounded-bl-sm border px-4 py-3 shadow-soft ${toneCls}`}
      >
        {children}
      </div>
    </div>
  );
}

function Srq20Flow({
  lookup,
  token,
  onDone,
}: {
  lookup: Lookup;
  token: string;
  onDone: () => void;
}) {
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
    if (error) {
      setError(translate(error.message));
      setSubmitting(false);
      return;
    }
    onDone();
  }

  if (!acknowledged) {
    // Consent / pre-screen LGPD reinforced + safety notice
    return (
      <div className="relative min-h-screen bg-background">
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50"
          aria-hidden
        />
        <div className="relative mx-auto max-w-2xl px-6 py-12">
          <img src={logoFull} alt="" className="h-10 w-auto" />
          <section className="mt-8 rounded-3xl border border-border bg-card p-8 shadow-elegant">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              SRQ-20 · OMS · {lookup.organization_name}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
              Triagem de Saúde Mental
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              São 20 perguntas curtas (Sim/Não) sobre como você tem se sentido nas{" "}
              <strong>últimas 4 semanas</strong>. Tempo estimado: 5 minutos. Suas respostas são{" "}
              <strong>confidenciais</strong> e tratadas de forma agregada. Esta é uma demonstração
              com dados sintéticos.
            </p>
            <div className="mt-4 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-warning">
                <LifeBuoy className="h-4 w-4" /> Cuidado importante
              </p>
              <p className="mt-1 text-muted-foreground">
                Uma das perguntas trata de pensamentos sobre acabar com a vida. Se você está vivendo
                um momento difícil agora, fale com o <strong>CVV 188</strong> (gratuito, 24h) — eles
                oferecem escuta sigilosa e gratuita.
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
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-50"
        aria-hidden
      />
      <div className="relative mx-auto max-w-2xl px-6 py-10">
        <header className="flex items-center justify-between">
          <img src={logoFull} alt="" className="h-10 w-auto" />
          <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
            Confidencial · agregado
          </span>
        </header>

        <section className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            SRQ-20 · {lookup.organization_name}
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground">
            {lookup.cycle_name}
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">Nas últimas 4 semanas, você teve…</p>

          <div className="mt-5 h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-gradient-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{progress}% concluído</p>

          <ol className="mt-6 space-y-3">
            {SRQ20_ITEMS.map((it) => {
              const val = answers[`srq_${it.n}`];
              return (
                <li
                  key={it.n}
                  className={`rounded-2xl border p-4 transition ${it.sensitive ? "border-warning/40 bg-warning/5" : "border-border bg-background"}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-sm text-foreground">
                      <span className="mr-1 font-display font-semibold text-primary">
                        {String(it.n).padStart(2, "0")}.
                      </span>{" "}
                      {it.text}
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

          {error && (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <button
            disabled={submitting || progress < 100}
            onClick={handleSubmit}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-40"
          >
            {submitting
              ? "Enviando…"
              : progress < 100
                ? "Responda todas as questões"
                : "Enviar resposta"}{" "}
            →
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
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-warning">
              Você não está sozinho(a)
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-foreground">
              Cuidar de você importa
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Notamos que você marcou um item sensível. Há pessoas treinadas para ouvir você agora —
              sem julgamento, sem custo, com total sigilo. Sua resposta continua{" "}
              <strong>confidencial</strong> e nenhum dado pessoal é compartilhado com a empresa.
            </p>
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {CARE_CHANNELS.map((c) => (
            <li
              key={c.name}
              className="flex items-start gap-3 rounded-2xl border border-border bg-background p-4"
            >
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

function Centered({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "error" | "success";
}) {
  const cls =
    tone === "error"
      ? "text-destructive"
      : tone === "success"
        ? "text-success"
        : "text-muted-foreground";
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
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-60"
        aria-hidden
      />
      <div className="relative mx-auto max-w-3xl px-6 py-16">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-primary shadow-elegant">
          <Trophy className="h-10 w-10 text-primary-foreground" />
        </div>

        <h1 className="mt-8 text-center font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Parabéns, <span className="text-primary">Colaborador!</span> 🎉
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground sm:text-base">
          Sua participação é fundamental para construir um ambiente de trabalho mais saudável e
          humano.
        </p>

        <section className="mt-10 rounded-3xl border border-primary/30 bg-card/80 p-6 shadow-elegant backdrop-blur sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Heart className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-sm font-semibold text-primary">
                Uma mensagem de Felicidade para Todos
              </p>
              <p className="mt-2 text-base text-foreground">
                Cada resposta nos ajuda a entender melhor como podemos cuidar de{" "}
                <strong className="text-primary">você</strong>.{" "}
                <strong className="text-primary">Felicidade para Todos</strong> acredita que o
                florescimento humano é o verdadeiro motor da excelência organizacional.
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> Suas respostas são confidenciais e
                reportadas de forma agregada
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
  const tone =
    tagTone === "primary"
      ? "bg-primary/10 text-primary border-primary/30"
      : "bg-success/10 text-success border-success/30";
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
        <span
          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone}`}
        >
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
