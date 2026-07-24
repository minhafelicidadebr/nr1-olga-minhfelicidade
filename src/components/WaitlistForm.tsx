import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const FALLBACK_EMAIL = "contato@felicidadeparatodos.org";

export function WaitlistForm({ planInterest }: { planInterest?: string }) {
  const [email, setEmail] = useState("");
  const [org, setOrg] = useState("");
  const [headcount, setHeadcount] = useState("");
  const [sector, setSector] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

    const headcountNum = headcount ? Number.parseInt(headcount, 10) : null;

    const { error } = await supabase.rpc("submit_lead", {
      _email: trimmedEmail,
      _organization_name: org.trim() || undefined,
      _headcount: Number.isFinite(headcountNum as number) ? (headcountNum as number) : undefined,
      _sector: sector.trim() || undefined,
      _plan_interest: planInterest?.trim() || undefined,
      _note: undefined,
      _source: "pricing_page",
    });

    if (error) {
      setStatus("error");
      const raw = error.message || "";
      setErrorMsg(
        raw.includes("rate_limited")
          ? "Recebemos muitos pedidos agora. Tente novamente em alguns minutos."
          : raw.includes("invalid_payload") || raw.toLowerCase().includes("e-mail")
            ? "Verifique os dados informados (e-mail válido é obrigatório)."
            : "Não foi possível registrar agora. Você pode nos escrever por e-mail.",
      );
      return;
    }

    setStatus("ok");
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
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="email"
          required
          placeholder="E-mail de trabalho *"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Organização"
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={0}
          placeholder="Nº de colaboradores"
          value={headcount}
          onChange={(e) => setHeadcount(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Setor"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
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

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
      >
        {status === "sending" ? "Enviando..." : "Entrar na lista de espera"}
      </button>
    </form>
  );
}
