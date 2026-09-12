import { useState } from "react";

const FALLBACK_EMAIL = "contato@felicidadeparatodos.org";
const BACKEND_URL = import.meta.env.VITE_SUPABASE_URL;
const BACKEND_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export function WaitlistForm({
  planInterest,
  serviceInterest,
  source = "pricing_page",
  contextNote,
  initialEmail = "",
  initialOrg = "",
  initialHeadcount = "",
  initialSector = "",
}: {
  planInterest?: string;
  serviceInterest?: string;
  source?: string;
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
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prefilled = [initialEmail, initialOrg, initialHeadcount, initialSector].some(Boolean);


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setStatus("sending");
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setStatus("error");
      setErrorMsg("Verifique os dados informados (e-mail válido é obrigatório).");
      return;
    }
    if (!consent) {
      setStatus("error");
      setErrorMsg("É necessário consentir com o uso dos dados para prosseguir.");
      return;
    }

    if (!BACKEND_URL || !BACKEND_KEY) {
      setStatus("error");
      setErrorMsg(
        "Não foi possível conectar ao cadastro agora. Você pode nos escrever por e-mail.",
      );
      return;
    }

    try {
      // ── UTM: allowlist + sanitização ──────────────────────────────────────
      const params = new URLSearchParams(window.location.search);
      const UTM_ALLOWED_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
      const UTM_MAX_LEN = 64;
      const sanitizeUtm = (raw: string | null): string | null => {
        if (!raw) return null;
        // Remove quebras de linha e trim
        const clean = raw.replace(/[\r\n]/g, "").trim();
        // Limita tamanho
        if (clean.length === 0 || clean.length > UTM_MAX_LEN) return null;
        // Allowlist: apenas alfanuméricos, hifens, underscores, pontos e espaços
        if (!/^[\w\s.-]+$/.test(clean)) return null;
        return clean;
      };
      const utmParts = UTM_ALLOWED_KEYS.map((k) => sanitizeUtm(params.get(k))).filter(Boolean);
      const utm = utmParts.length > 0 ? utmParts.join(" / ") : null;

      // ── Consent receipt com versão dos documentos ─────────────────────────
      const consentTimestamp = new Date().toISOString();
      const TERMS_VERSION = "v0.2";
      const PRIVACY_VERSION = "v0.2";

      const note = [
        serviceInterest ? `Serviço: ${serviceInterest}` : "",
        contextNote ? `Contexto: ${contextNote.replace(/[\r\n]+/g, " ").slice(0, 400)}` : "",
        utm ? `UTM: ${utm}` : "",
        `Consent: ${consentTimestamp} | terms=${TERMS_VERSION} | privacy=${PRIVACY_VERSION}`,
      ]
        .filter(Boolean)
        .join(" | ");


      const res = await fetch(`${BACKEND_URL}/rest/v1/rpc/submit_lead`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: BACKEND_KEY,
        },
        body: JSON.stringify({
          _email: trimmedEmail,
          _organization_name: org || null,
          _headcount: headcount ? Number(headcount) : null,
          _sector: sector || null,
          _plan_interest: planInterest || null,
          _note: note,
          _source: source,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        console.error("submit_lead error:", res.status, errBody);
        throw new Error(errBody);
      }

      setStatus("ok");
    } catch (e: any) {
      setStatus("error");
      const raw = e?.message || "";
      setErrorMsg(
        raw.includes("rate_limited")
          ? "Recebemos muitos pedidos agora. Tente novamente em alguns minutos."
          : raw.includes("invalid_payload") || raw.toLowerCase().includes("e-mail")
            ? "Verifique os dados informados (e-mail válido é obrigatório)."
            : "Não foi possível registrar agora. Você pode nos escrever por e-mail.",
      );
    }
  }

  if (status === "ok") {
    return (
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
        <p className="font-semibold">Interesse registrado. Obrigado!</p>
        <p className="mt-1 text-muted-foreground">Avisamos você assim que o acesso abrir.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {prefilled && (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
          Preenchemos o que você já contou na conversa. Revise e ajuste antes de enviar.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">

        <input
          type="email"
          required
          placeholder="E-mail de trabalho *"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <input
          type="text"
          placeholder="Organização"
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <input
          type="number"
          min={0}
          placeholder="Nº de colaboradores"
          value={headcount}
          onChange={(e) => setHeadcount(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <input
          type="text"
          placeholder="Setor"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />
      </div>

      {status === "error" && errorMsg && (
        <p className="text-sm text-destructive">
          {errorMsg}{" "}
          <a href={`mailto:${FALLBACK_EMAIL}`} className="underline">
            {FALLBACK_EMAIL}
          </a>
        </p>
      )}

      <label className="flex items-start gap-2 text-xs text-foreground/80">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Consinto com o uso dos dados informados para contato comercial sobre os serviços de gestão
          NR-1, conforme nossa{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="text-primary underline">
            Política de Privacidade
          </a>{" "}
          e{" "}
          <a href="/terms" target="_blank" rel="noopener" className="text-primary underline">
            Termos de Uso
          </a>
          . Seus dados não serão compartilhados com terceiros.
        </span>
      </label>

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
      >
        {status === "sending" ? "Enviando..." : "Registrar interesse"}
      </button>
    </form>
  );
}
