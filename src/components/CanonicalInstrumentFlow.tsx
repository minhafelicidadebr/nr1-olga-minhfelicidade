import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { deriveRendererModel } from "@/lib/instruments/deriveRendererModel";
import type { InstrumentManifest } from "@/lib/instruments/types";

type Props = {
  token: string;
  cycleName: string;
  organizationName: string;
  manifest: InstrumentManifest;
  onDone: () => void;
};

export function CanonicalInstrumentFlow({
  token,
  cycleName,
  organizationName,
  manifest,
  onDone,
}: Props) {
  const model = useMemo(() => deriveRendererModel(manifest), [manifest]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentedAt, setConsentedAt] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => globalThis.crypto.randomUUID());
  const current = model.items[index];
  const section = model.sections.find((candidate) => candidate.key === current?.sectionKey);
  const governance = manifest.governance;
  const progress = Math.round((Object.keys(answers).length / model.items.length) * 100);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!started || submitting || !current) return;
      const optionIndex = Number(event.key) - 1;
      const option = current.scale[optionIndex];
      if (option) void pick(option.v);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function start() {
    if (!consentAccepted || !governance) return;
    setConsentedAt(new Date().toISOString());
    setStarted(true);
  }

  async function pick(value: number) {
    if (!current) return;
    const next = { ...answers, [current.id]: value };
    setAnswers(next);
    if (index + 1 < model.items.length) setIndex(index + 1);
    else await submit(next);
  }

  async function submit(finalAnswers: Record<string, number>) {
    if (!consentAccepted || !consentedAt || !governance) {
      setError("O consentimento válido é obrigatório.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: submitError } = await supabase.rpc("submit_canonical_response", {
      _token: token,
      _answers: finalAnswers,
      _consent_granted: true,
      _consent_version: governance.consentVersion,
      _consented_at: consentedAt,
      _privacy_notice_version: governance.privacyNoticeVersion,
      _idempotency_key: idempotencyKey,
    });
    if (submitError) {
      setError("Não foi possível registrar a resposta. Revise o convite e tente novamente.");
      setSubmitting(false);
      return;
    }
    onDone();
  }
  if (!governance || manifest.scoring.method !== "sum_by_dimension") {
    return <CenteredError>Instrumento canônico sem governança válida.</CenteredError>;
  }

  if (!started) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center px-4 py-10">
        <section className="rounded-3xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-widest">Consentimento</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold">{manifest.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {cycleName} · {organizationName}. Esta versão está restrita a uma operação sintética de
            validação e não pode ser aplicada a trabalhadores reais.
          </p>
          <div className="mt-5 space-y-3 rounded-2xl bg-secondary/50 p-4 text-sm text-muted-foreground">
            <p>São 40 respostas obrigatórias. Respostas incompletas não são imputadas.</p>
            <p>
              Resultados individuais não são exibidos; agregados só ficam disponíveis com pelo menos
              cinco respostas. O resultado COPSOQ não se torna automaticamente risco GRO.
            </p>
            <p>
              Comportamentos ofensivos não recebem score: qualquer ocorrência deve acionar suporte
              organizacional e canais seguros de relato.
            </p>
          </div>
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(event) => setConsentAccepted(event.target.checked)}
              className="mt-1"
            />
            <span>
              Li o aviso de privacidade <strong>{governance.privacyNoticeVersion}</strong> e
              consinto com esta coleta sintética conforme o termo{" "}
              <strong>{governance.consentVersion}</strong>.
            </span>
          </label>
          <button
            type="button"
            onClick={start}
            disabled={!consentAccepted}
            className="mt-5 w-full rounded-full bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            Começar
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            {section?.title}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{section?.description}</p>
        </div>
        <span className="font-display text-sm font-semibold text-primary">{progress}%</span>
      </header>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full bg-gradient-primary transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      {current && (
        <section className="mt-8 rounded-3xl border border-border bg-card p-5 shadow-elegant sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Pergunta {index + 1} de {model.items.length} · {current.dimensionLabel}
          </p>
          <h1 className="mt-3 font-display text-xl font-semibold sm:text-2xl">{current.text}</h1>
          {current.occurrenceOnly && (
            <p className="mt-3 rounded-xl bg-warning/10 p-3 text-sm text-muted-foreground">
              As opções abaixo são categorias de ocorrência, não um score científico.
            </p>
          )}
          <div
            className="mt-6 grid gap-2 sm:grid-cols-5"
            role="radiogroup"
            aria-label={current.text}
          >
            {current.scale.map((point, optionIndex) => (
              <button
                key={`${current.id}-${point.v}`}
                type="button"
                role="radio"
                aria-checked={answers[current.id] === point.v}
                onClick={() => void pick(point.v)}
                disabled={submitting}
                className="min-h-24 rounded-2xl border-2 border-border p-3 text-center transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <span className="block font-display text-xl font-bold">{point.v}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{point.l}</span>
                <span className="mt-1 block text-[10px] text-muted-foreground">
                  tecla {optionIndex + 1}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {error && (
        <p className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
      )}
      <footer className="mt-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
          disabled={index === 0 || submitting}
          className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar
        </button>
        <p className="text-xs text-muted-foreground">k-anonimato ≥ 5 · sem risco GRO automático</p>
      </footer>
    </main>
  );
}

function CenteredError({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-destructive">{children}</main>
  );
}
