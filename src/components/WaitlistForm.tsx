import { useState, type FormEvent } from "react";
import { parseCampaignQuery } from "@/lib/campaign-attribution";
import { LEGAL_DOCUMENTS } from "@/lib/legal-documents";
import { CATALOG } from "@/lib/services-catalog";
import { validateLeadInput, type LeadSource, type LeadValidationError } from "@/lib/lead-form";

const FALLBACK_EMAIL = "contato@felicidadeparatodos.org";
const BACKEND_URL = import.meta.env.VITE_SUPABASE_URL;
const BACKEND_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const TERMS_VERSION = LEGAL_DOCUMENTS.terms.version;
const PRIVACY_VERSION = LEGAL_DOCUMENTS.privacy.version;
const E2E_SYNTHETIC_FIXTURE_MARKER = "synthetic-lead-v1";

type FormStatus = "idle" | "sending" | "ok" | "error";

type LeadField = LeadValidationError["field"];

export function WaitlistForm({
  serviceInterest,
  source = "services_page",
  contextNote,
  initialEmail = "",
  initialOrg = "",
  initialHeadcount = "",
  initialSector = "",
}: {
  serviceInterest?: string;
  source?: LeadSource;
  contextNote?: string;
  initialEmail?: string;
  initialOrg?: string;
  initialHeadcount?: string;
  initialSector?: string;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [org, setOrg] = useState(initialOrg);
  const [headcount, setHeadcount] = useState(initialHeadcount);
  const [sector, setSector] = useState(initialSector);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<LeadValidationError | null>(null);
  const prefilled = [initialEmail, initialOrg, initialHeadcount, initialSector].some(Boolean);
  const referenceLimit = CATALOG.A1.maxCollaborators;
  const exceedsReferenceLimit =
    headcount !== "" && /^\d+$/.test(headcount) && Number(headcount) > (referenceLimit ?? 0);

  function errorId(field: LeadField): string {
    return `lead-${field}-error`;
  }

  function hasFieldError(field: LeadField): boolean {
    return validationError?.field === field;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setValidationError(null);

    const validation = validateLeadInput({
      email,
      organizationName: org,
      headcount,
      sector,
      consent,
      source,
    });
    if (!validation.ok) {
      setStatus("error");
      setValidationError(validation.error);
      setErrorMsg(validation.error.message);
      return;
    }

    if (!BACKEND_URL || !BACKEND_KEY) {
      setStatus("error");
      setErrorMsg(
        "Não foi possível conectar ao cadastro agora. Você pode nos escrever por e-mail.",
      );
      return;
    }

    setStatus("sending");
    try {
      const campaign = parseCampaignQuery(window.location.search);
      const campaignText = Object.entries(campaign)
        .map(([key, value]) => `${key}=${value}`)
        .join(", ");
      const safeService = serviceInterest?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
      const safeContext = contextNote?.replace(/[\r\n]+/g, " ").slice(0, 400);
      const note = [
        import.meta.env.VITE_E2E_SYNTHETIC_FIXTURE === E2E_SYNTHETIC_FIXTURE_MARKER
          ? `Fixture: ${E2E_SYNTHETIC_FIXTURE_MARKER}`
          : "",
        safeService ? `Serviço: ${safeService}` : "",
        safeContext ? `Contexto: ${safeContext}` : "",
        campaignText ? `Campanha: ${campaignText}` : "",
        `Consentimento registrado em ${new Date().toISOString()} | terms=${TERMS_VERSION} | privacy=${PRIVACY_VERSION}`,
      ]
        .filter(Boolean)
        .join(" | ")
        .slice(0, 2_000);

      const response = await fetch(`${BACKEND_URL}/rest/v1/rpc/submit_lead`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: BACKEND_KEY,
        },
        body: JSON.stringify({
          _email: validation.value.email,
          _organization_name: validation.value.organizationName,
          _headcount: validation.value.headcount,
          _sector: validation.value.sector,
          _plan_interest: null,
          _note: note,
          _source: validation.value.source,
        }),
      });

      if (!response.ok) {
        const responseText = await response.text();
        const errorCode = responseText.includes("rate_limited")
          ? "rate_limited"
          : responseText.includes("invalid_payload")
            ? "invalid_payload"
            : "backend_error";
        throw new Error(errorCode);
      }

      setStatus("ok");
    } catch (error) {
      setStatus("error");
      setValidationError(null);
      const errorCode = error instanceof Error ? error.message : "backend_error";
      setErrorMsg(
        errorCode === "rate_limited"
          ? "Recebemos muitos pedidos agora. Tente novamente em alguns minutos."
          : errorCode === "invalid_payload"
            ? "Verifique os dados informados."
            : "Não foi possível registrar agora. Você pode nos escrever por e-mail.",
      );
    }
  }

  if (status === "ok") {
    return (
      <div
        className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground"
        role="status"
        aria-live="polite"
      >
        <p className="font-semibold">Recebemos seu interesse na jornada.</p>
        <p className="mt-1 text-muted-foreground">O Instituto fará o contato institucional.</p>
      </div>
    );
  }

  const headcountDescribedBy = [
    "lead-headcount-help",
    hasFieldError("headcount") ? errorId("headcount") : "",
  ]
    .filter(Boolean)
    .join(" ");

  const consentDescribedBy = hasFieldError("consent")
    ? "lead-consent-copy lead-consent-error"
    : "lead-consent-copy";

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {prefilled && (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
          Preenchemos alguns campos. Revise e ajuste antes de enviar.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="lead-email" className="text-sm font-medium text-foreground">
            E-mail de trabalho <span aria-hidden="true">*</span>
          </label>
          <input
            id="lead-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={hasFieldError("email") || undefined}
            aria-describedby={hasFieldError("email") ? errorId("email") : undefined}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {hasFieldError("email") && (
            <p id={errorId("email")} className="mt-1 text-xs text-destructive" role="alert">
              {validationError?.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="lead-organization" className="text-sm font-medium text-foreground">
            Organização
          </label>
          <input
            id="lead-organization"
            name="organization_name"
            type="text"
            autoComplete="organization"
            maxLength={200}
            value={org}
            onChange={(event) => setOrg(event.target.value)}
            aria-invalid={hasFieldError("organizationName") || undefined}
            aria-describedby={
              hasFieldError("organizationName") ? errorId("organizationName") : undefined
            }
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {hasFieldError("organizationName") && (
            <p
              id={errorId("organizationName")}
              className="mt-1 text-xs text-destructive"
              role="alert"
            >
              {validationError?.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="lead-headcount" className="text-sm font-medium text-foreground">
            Nº de colaboradores
          </label>
          <input
            id="lead-headcount"
            name="headcount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={headcount}
            onChange={(event) => setHeadcount(event.target.value)}
            aria-invalid={hasFieldError("headcount") || undefined}
            aria-describedby={headcountDescribedBy}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p id="lead-headcount-help" className="mt-1 text-xs text-muted-foreground">
            O valor de referência de A1/A2 considera até {referenceLimit} colaboradores; acima
            disso, o escopo será confirmado.
          </p>
          {hasFieldError("headcount") && (
            <p id={errorId("headcount")} className="mt-1 text-xs text-destructive" role="alert">
              {validationError?.message}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="lead-sector" className="text-sm font-medium text-foreground">
            Setor
          </label>
          <input
            id="lead-sector"
            name="sector"
            type="text"
            maxLength={120}
            value={sector}
            onChange={(event) => setSector(event.target.value)}
            aria-invalid={hasFieldError("sector") || undefined}
            aria-describedby={hasFieldError("sector") ? errorId("sector") : undefined}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {hasFieldError("sector") && (
            <p id={errorId("sector")} className="mt-1 text-xs text-destructive" role="alert">
              {validationError?.message}
            </p>
          )}
        </div>
      </div>

      {exceedsReferenceLimit && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          O limite de referência de A1/A2 não se aplica automaticamente a este porte. Ainda é
          possível registrar interesse para confirmação de escopo.
        </p>
      )}

      {status === "error" && errorMsg && !validationError && (
        <p id="lead-error" className="text-sm text-destructive" role="alert" aria-live="assertive">
          {errorMsg}{" "}
          <a href={`mailto:${FALLBACK_EMAIL}`} className="underline">
            {FALLBACK_EMAIL}
          </a>
        </p>
      )}

      <div className="flex items-start gap-2 text-xs text-foreground/80">
        <input
          id="lead-consent"
          name="consent"
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          aria-invalid={hasFieldError("consent") || undefined}
          aria-describedby={consentDescribedBy}
          className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <label htmlFor="lead-consent" id="lead-consent-copy">
          Consinto com o uso dos dados informados para contato comercial sobre a jornada, conforme a{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="text-primary underline">
            Política de Privacidade
          </a>{" "}
          e os{" "}
          <a href="/terms" target="_blank" rel="noopener" className="text-primary underline">
            Termos de Uso
          </a>
          .
          {hasFieldError("consent") && (
            <span id="lead-consent-error" className="mt-1 block text-destructive" role="alert">
              {validationError?.message}
            </span>
          )}
        </label>
      </div>

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {status === "sending" ? "Enviando…" : "Solicitar contato institucional"}
      </button>
    </form>
  );
}
