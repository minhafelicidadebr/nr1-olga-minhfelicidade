import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { amIPlatformAdmin, listLeads } from "@/lib/leads.functions";

export const Route = createFileRoute("/_authenticated/leads")({
  component: LeadsBackofficePage,
});

function LeadsBackofficePage() {
  const amAdminFn = useServerFn(amIPlatformAdmin);
  const listFn = useServerFn(listLeads);

  const { data: adminCheck, isLoading: checkingAdmin } = useQuery({
    queryKey: ["platform-admin"],
    queryFn: () => amAdminFn(),
  });

  const isAdmin = adminCheck?.isAdmin === true;

  const {
    data: leads,
    isLoading: loadingLeads,
    error,
  } = useQuery({
    queryKey: ["leads", "backoffice"],
    queryFn: () => listFn({ data: { limit: 200 } }),
    enabled: isAdmin,
  });

  if (checkingAdmin) {
    return <div className="p-8 text-sm text-muted-foreground">Verificando permissões…</div>;
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <h1 className="font-display text-xl font-semibold text-foreground">Acesso restrito</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Esta área é exclusiva de administradores da plataforma. Se você precisa de acesso,
          solicite a inclusão na allowlist de <code>platform_admins</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-8">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
            Backoffice · plataforma
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">Leads</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Interessados capturados pela página de planos e lista de espera.
          </p>
        </div>
        {leads && (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            {leads.length} lead(s)
          </span>
        )}
      </header>

      {loadingLeads && <p className="mt-8 text-sm text-muted-foreground">Carregando leads…</p>}

      {error && (
        <p className="mt-8 text-sm text-destructive">
          Não foi possível carregar os leads. Tente novamente.
        </p>
      )}

      {leads && leads.length === 0 && (
        <p className="mt-8 text-sm text-muted-foreground">Nenhum lead registrado ainda.</p>
      )}

      {leads && leads.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">E-mail</th>
                <th className="px-4 py-3">Organização</th>
                <th className="px-4 py-3">Colab.</th>
                <th className="px-4 py-3">Setor</th>
                <th className="px-4 py-3">Interesse</th>
                <th className="px-4 py-3">Origem</th>
                <th className="px-4 py-3">Contexto da conversa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {leads.map((lead) => {
                const context = (lead.note ?? "")
                  .split(" | ")
                  .find((part) => part.startsWith("Contexto: "))
                  ?.replace("Contexto: ", "");
                return (
                  <tr key={lead.id} className="hover:bg-muted/30">
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {new Date(lead.created_at).toLocaleDateString("pt-BR", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{lead.email}</td>
                    <td className="px-4 py-3">{lead.organization_name ?? "—"}</td>
                    <td className="px-4 py-3">{lead.headcount ?? "—"}</td>
                    <td className="px-4 py-3">{lead.sector ?? "—"}</td>
                    <td className="px-4 py-3">{lead.plan_interest ?? "—"}</td>
                    <td className="px-4 py-3">
                      {lead.source === "estrategia_chat" ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                          Sra. EstratégIA
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{lead.source}</span>
                      )}
                    </td>
                    <td className="max-w-[22rem] px-4 py-3 text-xs text-muted-foreground">
                      {context ? <span title={context}>{context.slice(0, 160)}</span> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
