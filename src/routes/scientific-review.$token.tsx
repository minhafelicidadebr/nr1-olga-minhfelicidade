// SCIENTIFIC_REVIEW_LINKS (SRL-1) — public, unauthenticated reviewer route.
// No login, no dashboard access. The token (via scientific_review_lookup /
// submit_scientific_review, both SECURITY DEFINER RPCs granted to anon) is
// the only credential. This route never queries any tenant/worker table.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileWarning,
  Lock,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logoFull from "@/assets/ifpt-logo-full.png";
import {
  COPSOQ2_BR_SHORT_REVIEW_PACKET,
  getReviewPacketDimensions,
  getReviewPacketItems,
  getReviewPacketSections,
  humanizeReleaseHash,
  type ReviewChecklistKey,
  type ReviewChecklistValue,
} from "@/lib/instruments/copsoq2-br-review-packet";

export const Route = createFileRoute("/scientific-review/$token")({
  head: () => ({
    meta: [
      { title: "Revisão Científica Independente · COPSOQ II-Br" },
      { name: "robots", content: "noindex" },
      // Prevent the bearer token from leaking to any third-party site
      // reached via an outbound reference link on this page.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ScientificReviewPage,
});

type Lookup = {
  invite_id: string;
  instrument_version_id: string;
  version: string;
  locale: string;
  release_hash: string;
  expires_at: string;
};

type QualificationCategory =
  | "occupational_health_researcher"
  | "psychometrics_specialist"
  | "licensed_psychologist"
  | "other_scientific_qualification";

const QUALIFICATION_LABELS: Record<QualificationCategory, string> = {
  occupational_health_researcher: "Pesquisador(a) em saúde ocupacional",
  psychometrics_specialist: "Especialista em psicometria",
  licensed_psychologist: "Psicólogo(a)",
  other_scientific_qualification: "Outra qualificação científica",
};

type Decision = "approved" | "request_changes" | "rejected";
const DECISION_LABELS: Record<Decision, string> = {
  approved: "Aprovo",
  request_changes: "Solicito ajustes",
  rejected: "Não aprovo",
};

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; reason: "invalid" | "network" }
  | { kind: "ready"; lookup: Lookup };

function ScientificReviewPage() {
  const { token } = Route.useParams();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [done, setDone] = useState<{
    decision: Decision;
    submissionId: string;
    submittedAt: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("scientific_review_lookup", { _token: token });
      if (cancelled) return;
      if (error) {
        setState({ kind: "error", reason: "invalid" });
        return;
      }
      const row = (data as Lookup[] | null)?.[0];
      if (!row) {
        setState({ kind: "error", reason: "invalid" });
        return;
      }
      setState({ kind: "ready", lookup: row });
    })().catch(() => {
      if (!cancelled) setState({ kind: "error", reason: "network" });
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state.kind === "loading") {
    return <Centered>Carregando convite de revisão…</Centered>;
  }

  if (state.kind === "error") {
    return (
      <ErrorScreen
        title={
          state.reason === "network"
            ? "Não foi possível carregar este convite"
            : "Este link de revisão não está disponível"
        }
        description={
          state.reason === "network"
            ? "Verifique sua conexão e tente novamente em alguns instantes."
            : "O link pode ter expirado, sido revogado, já utilizado, ou pertencer a uma versão anterior do instrumento. Solicite um novo link ao responsável pela governança científica da plataforma."
        }
      />
    );
  }

  if (done) {
    return <SuccessScreen decision={done.decision} submittedAt={done.submittedAt} />;
  }

  return <ReviewJourney lookup={state.lookup} token={token} onDone={setDone} />;
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function ErrorScreen({ title, description }: { title: string; description: string }) {
  return (
    <div className="relative min-h-screen bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-40"
        aria-hidden
      />
      <div className="relative mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <div className="rounded-full bg-destructive/10 p-4">
          <FileWarning className="h-8 w-8 text-destructive" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-xl font-semibold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function SuccessScreen({ decision, submittedAt }: { decision: Decision; submittedAt: string }) {
  return (
    <div className="relative min-h-screen bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-40"
        aria-hidden
      />
      <div className="relative mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 py-12 text-center">
        <div className="rounded-full bg-success/10 p-4">
          <Check className="h-8 w-8 text-success" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl font-semibold text-foreground">
          Revisão enviada com sucesso
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Sua decisão foi recebida e será verificada pelo responsável pela governança científica da
          plataforma.
        </p>
        <div className="mt-6 w-full rounded-2xl border border-border bg-card p-5 text-left shadow-soft">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Decisão</dt>
              <dd className="font-medium text-foreground">{DECISION_LABELS[decision]}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Instrumento</dt>
              <dd className="font-medium text-foreground">{COPSOQ2_BR_SHORT_REVIEW_PACKET.name}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Versão</dt>
              <dd className="font-medium text-foreground">
                {COPSOQ2_BR_SHORT_REVIEW_PACKET.version}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Hash</dt>
              <dd className="font-mono text-xs text-foreground">
                {humanizeReleaseHash(COPSOQ2_BR_SHORT_REVIEW_PACKET.releaseHash)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Enviado em</dt>
              <dd className="font-medium text-foreground">
                {new Date(submittedAt).toLocaleString("pt-BR")}
              </dd>
            </div>
          </dl>
        </div>
        <button
          onClick={() => window.close()}
          className="mt-8 inline-flex items-center justify-center rounded-full border border-border px-6 py-2.5 text-sm font-semibold text-foreground transition hover:bg-secondary"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

type Step = 1 | 2 | 3 | 4;
const STEP_LABELS: Record<Step, string> = {
  1: "Entenda",
  2: "Revise",
  3: "Identifique-se",
  4: "Confirme",
};

function ReviewJourney({
  lookup,
  token,
  onDone,
}: {
  lookup: Lookup;
  token: string;
  onDone: (result: { decision: Decision; submissionId: string; submittedAt: string }) => void;
}) {
  const [step, setStep] = useState<Step>(1);
  const [showFullHash, setShowFullHash] = useState(false);
  const [hashCopied, setHashCopied] = useState(false);
  const [showFullInstrument, setShowFullInstrument] = useState(false);

  const [checks, setChecks] = useState<Record<ReviewChecklistKey, ReviewChecklistValue | null>>(
    () =>
      Object.fromEntries(
        COPSOQ2_BR_SHORT_REVIEW_PACKET.reviewChecklist.map((c) => [c.key, null]),
      ) as Record<ReviewChecklistKey, ReviewChecklistValue | null>,
  );

  const [reviewerName, setReviewerName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [qualification, setQualification] = useState<QualificationCategory | "">("");
  const [evidenceReference, setEvidenceReference] = useState("");

  const [decision, setDecision] = useState<Decision | "">("");
  const [justification, setJustification] = useState("");
  const [attestationConfirmed, setAttestationConfirmed] = useState(false);
  const [attestationName, setAttestationName] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const checklistComplete = COPSOQ2_BR_SHORT_REVIEW_PACKET.reviewChecklist.every(
    (c) => checks[c.key] !== null,
  );

  const identifyValid =
    reviewerName.trim().length > 0 &&
    affiliation.trim().length > 0 &&
    qualification !== "" &&
    evidenceReference.trim().length > 0;

  const justificationRequired = decision === "request_changes" || decision === "rejected";
  const confirmValid =
    checklistComplete &&
    decision !== "" &&
    (!justificationRequired || justification.trim().length > 0) &&
    attestationConfirmed &&
    attestationName.trim().length > 0;

  async function handleSubmit() {
    if (!confirmValid || !decision || !qualification) return;
    setSubmitting(true);
    setSubmitError(null);
    const { data, error } = await supabase.rpc("submit_scientific_review", {
      _token: token,
      _reviewer_external_name: reviewerName.trim(),
      _reviewer_external_affiliation: affiliation.trim(),
      _reviewer_qualification_category: qualification,
      _qualification_evidence_reference: evidenceReference.trim(),
      _decision: decision,
      _review_checks: checks,
      _justification: justification.trim() || null,
      _attestation_name: attestationName.trim(),
      _attestation_confirmed: attestationConfirmed,
    });
    if (error) {
      setSubmitError(translateSubmitError(error.message));
      setSubmitting(false);
      return;
    }
    onDone({
      decision,
      submissionId: data as string,
      submittedAt: new Date().toISOString(),
    });
  }

  return (
    <div className="relative min-h-screen bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-40"
        aria-hidden
      />
      <div className="relative mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <img src={logoFull} alt="Instituto Felicidade Para Todos" className="h-9 w-auto" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Sem login · sem acesso ao painel
          </span>
        </header>

        <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-elegant sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Revisão Científica Independente
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground sm:text-3xl">
            {COPSOQ2_BR_SHORT_REVIEW_PACKET.name}
          </h1>

          <InstrumentIdentityCard
            lookup={lookup}
            showFullHash={showFullHash}
            onToggleHash={() => setShowFullHash((v) => !v)}
            hashCopied={hashCopied}
            onCopyHash={async () => {
              await navigator.clipboard.writeText(lookup.release_hash);
              setHashCopied(true);
              setTimeout(() => setHashCopied(false), 2000);
            }}
          />

          <StepIndicator current={step} />

          <div className="mt-6">
            {step === 1 && <StepUnderstand />}
            {step === 2 && (
              <StepReview
                checks={checks}
                onCheckChange={(key, value) => setChecks((c) => ({ ...c, [key]: value }))}
                showFullInstrument={showFullInstrument}
                onToggleFullInstrument={() => setShowFullInstrument((v) => !v)}
              />
            )}
            {step === 3 && (
              <StepIdentify
                reviewerName={reviewerName}
                onReviewerName={setReviewerName}
                affiliation={affiliation}
                onAffiliation={setAffiliation}
                qualification={qualification}
                onQualification={setQualification}
                evidenceReference={evidenceReference}
                onEvidenceReference={setEvidenceReference}
              />
            )}
            {step === 4 && (
              <StepConfirm
                lookup={lookup}
                decision={decision}
                onDecision={setDecision}
                justification={justification}
                onJustification={setJustification}
                justificationRequired={justificationRequired}
                attestationConfirmed={attestationConfirmed}
                onAttestationConfirmed={setAttestationConfirmed}
                attestationName={attestationName}
                onAttestationName={setAttestationName}
                submitError={submitError}
              />
            )}
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as Step) : s))}
              disabled={step === 1}
              className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-secondary disabled:opacity-40"
            >
              Voltar
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s < 4 ? ((s + 1) as Step) : s))}
                disabled={(step === 2 && !checklistComplete) || (step === 3 && !identifyValid)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition disabled:opacity-50"
              >
                Continuar <span aria-hidden>→</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!confirmValid || submitting}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition disabled:opacity-50"
              >
                {submitting ? "Enviando…" : "Enviar revisão"}
              </button>
            )}
          </div>
        </section>

        <footer className="mt-4 text-center text-[10px] text-muted-foreground">
          Instituto Felicidade Para Todos · Revisão científica independente
        </footer>
      </div>
    </div>
  );
}

function InstrumentIdentityCard({
  lookup,
  showFullHash,
  onToggleHash,
  hashCopied,
  onCopyHash,
}: {
  lookup: Lookup;
  showFullHash: boolean;
  onToggleHash: () => void;
  hashCopied: boolean;
  onCopyHash: () => void;
}) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-4">
      <IdentityStat label="Questões" value={String(COPSOQ2_BR_SHORT_REVIEW_PACKET.questionCount)} />
      <IdentityStat
        label="Dimensões"
        value={String(COPSOQ2_BR_SHORT_REVIEW_PACKET.dimensionCount)}
      />
      <IdentityStat label="Idioma" value={lookup.locale} />
      <IdentityStat label="Versão" value={lookup.version} />
      <div className="col-span-2 flex items-center gap-2 sm:col-span-4">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Hash
        </span>
        <code className="rounded bg-secondary px-2 py-0.5 text-xs text-foreground">
          {showFullHash ? lookup.release_hash : humanizeReleaseHash(lookup.release_hash)}
        </code>
        <button
          type="button"
          onClick={onToggleHash}
          className="text-[11px] font-medium text-primary underline-offset-2 hover:underline"
        >
          {showFullHash ? "Ocultar" : "Ver hash completo"}
        </button>
        <button
          type="button"
          onClick={onCopyHash}
          aria-label="Copiar hash"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary underline-offset-2 hover:underline"
        >
          <Copy className="h-3 w-3" aria-hidden /> {hashCopied ? "Copiado!" : "Copiar"}
        </button>
      </div>
    </div>
  );
}

function IdentityStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 font-display text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function StepIndicator({ current }: { current: Step }) {
  return (
    <ol className="mt-6 flex items-center gap-2" aria-label="Etapas da revisão">
      {([1, 2, 3, 4] as Step[]).map((s, idx) => (
        <li key={s} className="flex flex-1 items-center gap-2">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
              s === current
                ? "bg-primary text-primary-foreground"
                : s < current
                  ? "bg-success/20 text-success"
                  : "bg-secondary text-muted-foreground"
            }`}
            aria-current={s === current ? "step" : undefined}
          >
            {s < current ? <Check className="h-3.5 w-3.5" aria-hidden /> : s}
          </div>
          <span
            className={`hidden text-xs font-medium sm:block ${s === current ? "text-foreground" : "text-muted-foreground"}`}
          >
            {STEP_LABELS[s]}
          </span>
          {idx < 3 && <div className="h-px flex-1 bg-border" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

// ── Etapa 1 · Entenda ─────────────────────────────────────────────────────
function StepUnderstand() {
  const { rationale, references, limitations } = COPSOQ2_BR_SHORT_REVIEW_PACKET;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Você foi convidado(a) a revisar cientificamente o instrumento identificado acima. Esta
        revisão <strong>não é uma aprovação do software inteiro</strong> — apenas do objeto
        científico apresentado, vinculado à versão e ao hash exibidos.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <RationaleCard title="Fundamentação" text={rationale.fundamentacao} />
        <RationaleCard title="Estrutura 40/23" text={rationale.estrutura4023} />
        <RationaleCard title="Uso na plataforma" text={rationale.usoNaPlataforma} />
        <RationaleCard title="Limites de interpretação" text={rationale.limitesDeInterpretacao} />
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Referências científicas
        </p>
        <div className="mt-2 space-y-2">
          {references.map((ref) => (
            <a
              key={ref.url}
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 transition hover:border-primary/40"
            >
              <span>
                <span className="block text-sm font-medium text-foreground">{ref.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {ref.year} · {ref.source}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Abrir fonte <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </span>
            </a>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-amber-300/60 bg-amber-50/60 p-4 text-sm dark:bg-amber-950/20">
        <p className="font-semibold text-amber-800 dark:text-amber-300">
          O que não está sendo pedido
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-amber-900/80 dark:text-amber-200/80">
          {limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RationaleCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">{title}</p>
      <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

// ── Etapa 2 · Revise ──────────────────────────────────────────────────────
function StepReview({
  checks,
  onCheckChange,
  showFullInstrument,
  onToggleFullInstrument,
}: {
  checks: Record<ReviewChecklistKey, ReviewChecklistValue | null>;
  onCheckChange: (key: ReviewChecklistKey, value: ReviewChecklistValue) => void;
  showFullInstrument: boolean;
  onToggleFullInstrument: () => void;
}) {
  const { reviewChecklist } = COPSOQ2_BR_SHORT_REVIEW_PACKET;
  const optionLabel: Record<ReviewChecklistValue, string> = {
    adequate: "Adequado",
    needs_adjustment: "Requer ajuste",
    not_adequate: "Não adequado",
  };
  const answeredCount = reviewChecklist.filter((item) => checks[item.key] !== null).length;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Avalie cada item do checklist científico. A decisão final não é calculada automaticamente —
        você a informará na próxima etapa.
      </p>
      <p className="text-xs font-medium text-muted-foreground" role="status">
        {answeredCount} de {reviewChecklist.length} critérios avaliados
        {answeredCount < reviewChecklist.length && " — responda todos para continuar"}
      </p>
      <div className="space-y-3">
        {reviewChecklist.map((item) => (
          <fieldset key={item.key} className="rounded-xl border border-border bg-background p-4">
            <legend className="text-sm font-medium text-foreground">{item.label}</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={item.label}>
              {(["adequate", "needs_adjustment", "not_adequate"] as ReviewChecklistValue[]).map(
                (opt) => {
                  const active = checks[item.key] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onCheckChange(item.key, opt)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      {optionLabel[opt]}
                    </button>
                  );
                },
              )}
            </div>
          </fieldset>
        ))}
      </div>

      <button
        type="button"
        onClick={onToggleFullInstrument}
        className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-secondary"
        aria-expanded={showFullInstrument}
      >
        <BookOpen className="h-4 w-4" aria-hidden />
        Ver instrumento completo
        {showFullInstrument ? (
          <ChevronUp className="h-4 w-4" aria-hidden />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden />
        )}
      </button>

      {showFullInstrument && <FullInstrumentDrawer />}
    </div>
  );
}

function FullInstrumentDrawer() {
  const sections = useMemo(getReviewPacketSections, []);
  const dimensions = useMemo(getReviewPacketDimensions, []);
  const items = useMemo(getReviewPacketItems, []);

  return (
    <div className="max-h-[28rem] overflow-y-auto rounded-2xl border border-border bg-background p-4">
      {sections.map((section) => {
        const sectionDims = dimensions.filter((d) => items.some((i) => i.dimensionKey === d.key));
        return (
          <div key={section.key} className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Seção {section.position} · {section.title}
            </p>
            <p className="text-xs text-muted-foreground">{section.description}</p>
            <div className="mt-2 space-y-2">
              {sectionDims
                .filter((d) => items.some((i) => i.dimensionKey === d.key))
                .map((dim) => (
                  <div key={dim.key} className="rounded-lg border border-border/60 p-3">
                    <p className="text-sm font-medium text-foreground">
                      {dim.position}. {dim.label}{" "}
                      <span className="text-[10px] font-normal uppercase text-muted-foreground">
                        {dim.occurrenceOnly ? "ocorrência apenas" : dim.polarity}
                      </span>
                    </p>
                    <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                      {items
                        .filter((i) => i.dimensionKey === dim.key)
                        .map((i) => (
                          <li key={i.id}>
                            <span className="font-mono">{i.id}</span> — {i.text}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Etapa 3 · Identifique-se ──────────────────────────────────────────────
function StepIdentify({
  reviewerName,
  onReviewerName,
  affiliation,
  onAffiliation,
  qualification,
  onQualification,
  evidenceReference,
  onEvidenceReference,
}: {
  reviewerName: string;
  onReviewerName: (v: string) => void;
  affiliation: string;
  onAffiliation: (v: string) => void;
  qualification: QualificationCategory | "";
  onQualification: (v: QualificationCategory) => void;
  evidenceReference: string;
  onEvidenceReference: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <UserCheck className="h-4 w-4 text-primary" aria-hidden />
        Identifique-se profissionalmente para que sua revisão seja rastreável.
      </div>
      <label className="block text-sm">
        <span className="font-medium text-foreground">Nome completo</span>
        <input
          value={reviewerName}
          onChange={(e) => onReviewerName(e.target.value)}
          required
          aria-required="true"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <label className="block text-sm">
        <span className="font-medium text-foreground">Instituição / afiliação</span>
        <input
          value={affiliation}
          onChange={(e) => onAffiliation(e.target.value)}
          required
          aria-required="true"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <fieldset className="text-sm">
        <legend className="font-medium text-foreground">Qualificação</legend>
        <div className="mt-2 space-y-2">
          {(Object.entries(QUALIFICATION_LABELS) as [QualificationCategory, string][]).map(
            ([value, label]) => (
              <label
                key={value}
                className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
              >
                <input
                  type="radio"
                  name="qualification"
                  value={value}
                  checked={qualification === value}
                  onChange={() => onQualification(value)}
                  className="h-4 w-4"
                />
                {label}
              </label>
            ),
          )}
        </div>
      </fieldset>
      <label className="block text-sm">
        <span className="font-medium text-foreground">
          Referência que comprove sua qualificação
        </span>
        <input
          value={evidenceReference}
          onChange={(e) => onEvidenceReference(e.target.value)}
          required
          aria-required="true"
          placeholder="https://orcid.org/..."
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          Ex.: ORCID, Currículo Lattes, página institucional ou outra referência verificável.
        </span>
      </label>
    </div>
  );
}

// ── Etapa 4 · Decisão e confirmação ───────────────────────────────────────
function StepConfirm({
  lookup,
  decision,
  onDecision,
  justification,
  onJustification,
  justificationRequired,
  attestationConfirmed,
  onAttestationConfirmed,
  attestationName,
  onAttestationName,
  submitError,
}: {
  lookup: Lookup;
  decision: Decision | "";
  onDecision: (v: Decision) => void;
  justification: string;
  onJustification: (v: string) => void;
  justificationRequired: boolean;
  attestationConfirmed: boolean;
  onAttestationConfirmed: (v: boolean) => void;
  attestationName: string;
  onAttestationName: (v: string) => void;
  submitError: string | null;
}) {
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">Sua decisão</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {(["approved", "request_changes", "rejected"] as Decision[]).map((d) => (
            <label
              key={d}
              className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                decision === d
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name="decision"
                value={d}
                checked={decision === d}
                onChange={() => onDecision(d)}
                className="sr-only"
              />
              {DECISION_LABELS[d]}
            </label>
          ))}
        </div>
      </fieldset>

      {justificationRequired && (
        <label className="block text-sm">
          <span className="font-medium text-foreground">Justificativa (obrigatória)</span>
          <textarea
            value={justification}
            onChange={(e) => onJustification(e.target.value)}
            required
            aria-required="true"
            rows={4}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      )}
      {decision === "approved" && (
        <label className="block text-sm">
          <span className="font-medium text-foreground">Justificativa breve (opcional)</span>
          <textarea
            value={justification}
            onChange={(e) => onJustification(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      )}

      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Lock className="h-4 w-4 text-primary" aria-hidden /> Esta decisão ficará vinculada à
          versão abaixo
        </p>
        <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-muted-foreground sm:grid-cols-4">
          <span>{COPSOQ2_BR_SHORT_REVIEW_PACKET.name}</span>
          <span>{lookup.version}</span>
          <span>{COPSOQ2_BR_SHORT_REVIEW_PACKET.questionCount} questões</span>
          <span>{COPSOQ2_BR_SHORT_REVIEW_PACKET.dimensionCount} dimensões</span>
        </dl>
        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
          SHA-256 {humanizeReleaseHash(lookup.release_hash)}
        </p>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-border bg-background p-4 text-sm">
        <input
          type="checkbox"
          checked={attestationConfirmed}
          onChange={(e) => onAttestationConfirmed(e.target.checked)}
          required
          aria-required="true"
          className="mt-0.5 h-4 w-4"
        />
        <span>
          Confirmo que revisei a versão identificada acima e que esta decisão se refere
          especificamente a ela.
        </span>
      </label>

      <label className="block text-sm">
        <span className="font-medium text-foreground">Digite seu nome para confirmar</span>
        <input
          value={attestationName}
          onChange={(e) => onAttestationName(e.target.value)}
          required
          aria-required="true"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          Esta é uma declaração de aceite e rastreabilidade, não uma assinatura digital certificada.
        </span>
      </label>

      {submitError && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <X className="h-4 w-4" aria-hidden /> {submitError}
        </p>
      )}
    </div>
  );
}

function translateSubmitError(message: string): string {
  if (message.includes("invalid_token")) {
    return "Este link não está mais disponível. Solicite um novo link ao responsável pela governança científica.";
  }
  if (message.includes("already_submitted")) {
    return "Este link já foi utilizado para enviar uma revisão.";
  }
  if (message.includes("invalid_payload")) {
    return "Alguns campos obrigatórios não foram preenchidos corretamente. Revise e tente novamente.";
  }
  return "Não foi possível enviar sua revisão agora. Tente novamente em alguns instantes.";
}
