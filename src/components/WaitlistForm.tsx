import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Chamada à RPC pública `submit_lead` (SECURITY DEFINER). O tipo gerado ainda
// não conhece a função nova, então usamos o mesmo cast dos demais RPCs do app.
type SubmitLeadArgs = {
  _email: string;
  _organization_name?: string | null;
  _headcount?: number | null;
  _sector?: string | null;
  _plan_interest?: string | null;
  _source?: string;
};

async function submitLead(args: SubmitLeadArgs): Promise<void> {
  const { error } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: SubmitLeadArgs,
    ) => Promise<{ error: { message: string } | null }>
  )("submit_lead", args);
  if (error) throw new Error(error.message);
}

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
    try {
      await submitLead({
        _email: email,
        _organization_name: org || null,
        _headcount: headcount ? Number.parseInt(headcount, 10) : null,
        _sector: sector || null,
        _plan_interest: planInterest ?? null,
        _source: "pricing_page",
      });
      setStatus("ok");
    } catch (err) {
      setStatus("error");
      const raw = err instanceof Error ? err.message : "erro_desconhecido";
      setErrorMsg(
        raw.includes("rate_limited")
          ? "Recebemos muitos pedidos agora. Tente novamente em alguns minutos."
          : raw.includes("invalid_payload")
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
