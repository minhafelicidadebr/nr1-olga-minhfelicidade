import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { acceptMembershipInvite } from "@/lib/membership.functions";
import { supabase } from "@/integrations/supabase/client";

const searchSchema = z.object({ token: z.string().optional() });

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (search) => searchSchema.parse(search),
  component: AcceptInvitePage,
});

function AcceptInvitePage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const acceptFn = useServerFn(acceptMembershipInvite);
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleAccept() {
    if (!token) return;
    setStatus("loading");
    setErrorMsg(null);
    try {
      // Verificar se o usuário está logado.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        // Redirecionar para login com retorno.
        navigate({
          to: "/login",
          search: { redirect: `/accept-invite?token=${token}` },
        });
        return;
      }
      await acceptFn({ data: { token } });
      setStatus("ok");
    } catch (err) {
      setStatus("error");
      const raw = err instanceof Error ? err.message : "erro";
      if (/email_mismatch/.test(raw)) {
        setErrorMsg("Este convite foi enviado para outro e-mail. Faça login com o e-mail correto.");
      } else if (/expired/.test(raw)) {
        setErrorMsg("Este convite expirou. Solicite um novo convite ao administrador.");
      } else if (/already_accepted/.test(raw)) {
        setErrorMsg("Este convite já foi aceito.");
      } else if (/invalid_token/.test(raw)) {
        setErrorMsg("Convite inválido.");
      } else {
        setErrorMsg("Não foi possível aceitar o convite. Tente novamente.");
      }
    }
  }

  if (!token) {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="font-display text-xl font-semibold">Convite inválido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          O link de convite está incompleto. Verifique o e-mail recebido.
        </p>
      </main>
    );
  }

  if (status === "ok") {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="font-display text-xl font-semibold text-primary">Convite aceito!</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Você foi adicionado à organização. Acesse o painel:
        </p>
        <Link
          to="/dashboard"
          className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Ir para o dashboard
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16 text-center">
      <h1 className="font-display text-xl font-semibold">Aceitar convite</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Você recebeu um convite para se juntar a uma organização. Clique abaixo para aceitar.
      </p>

      {status === "error" && errorMsg && (
        <p className="mt-4 text-sm text-destructive">{errorMsg}</p>
      )}

      <button
        onClick={handleAccept}
        disabled={status === "loading"}
        className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
      >
        {status === "loading" ? "Processando…" : "Aceitar convite"}
      </button>

      <div className="mt-6">
        <Link to="/" className="text-sm text-muted-foreground hover:underline">
          ← Voltar ao início
        </Link>
      </div>
    </main>
  );
}
