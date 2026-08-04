import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { amIPlatformAdmin } from "@/lib/leads.functions";
import { provisionPendingIfAny } from "@/lib/signup";
import { EstrategIADrawer } from "@/components/estrategia/EstrategIADrawer";
import logoFull from "@/assets/ifpt-logo-full.png";
import logoMark from "@/assets/ifpt-mark.png";
import { NotificationBell } from "@/components/notifications/NotificationBell";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

const navItems = [
  { to: "/dashboard", label: "Visão geral", icon: "◆" },
  { to: "/cockpit", label: "Cockpit NR-1", icon: "⬡" },
  { to: "/executive", label: "Executivo 180°", icon: "❖" },
  { to: "/company", label: "Empresa", icon: "▣" },
  { to: "/cycles", label: "Ciclos COPSOQ", icon: "◐" },
  { to: "/controls", label: "Controles NR-1", icon: "⛨" },
  { to: "/risk", label: "Matriz de risco", icon: "▲" },
  { to: "/risk-review", label: "Revisão de risco", icon: "⚖" },
  { to: "/readiness", label: "Prontidão GRO", icon: "✦" },
  { to: "/actions", label: "Plano de ação", icon: "✓" },
  { to: "/documents", label: "Documentos", icon: "▤" },
  { to: "/estrategia", label: "Sra. EstratégIA", icon: "✦" },
] as const;

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string>("");
  const [orgName, setOrgName] = useState<string>("");

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (!session) {
        navigate({ to: "/login" });
        return;
      }
      setEmail(session.user.email ?? "");
      // Apply any pending org/join captured during signup (resilience for premium SaaS flow)
      const result = await provisionPendingIfAny();
      const { data: profile } = await supabase
        .from("profiles")
        .select("persona, organization_id, organizations(name)")
        .eq("id", session.user.id)
        .maybeSingle();
      // Colaboradores não acessam o dashboard — fluxo é exclusivo de SST/RH/Gestor.
      if (profile?.persona === "collaborator") {
        await supabase.auth.signOut();
        navigate({ to: "/signup/collaborator" });
        return;
      }
      const org = profile?.organizations as { name?: string } | null;
      setOrgName(org?.name ?? "Sem organização");
      setReady(true);
      if (result.created && result.inviteCode) {
        navigate({ to: "/company", search: { welcome: "1", code: result.inviteCode } });
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!session) navigate({ to: "/login" });
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
          Autenticando…
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-aurora opacity-40"
        aria-hidden
      />
      <div className="relative flex min-h-screen">
        <Sidebar orgName={orgName} email={email} />
        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
        <EstrategIADrawer />
      </div>
    </div>
  );
}

function Sidebar({ orgName, email }: { orgName: string; email: string }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const amAdminFn = useServerFn(amIPlatformAdmin);
  const { data: adminCheck } = useQuery({
    queryKey: ["platform-admin"],
    queryFn: () => amAdminFn(),
    staleTime: 5 * 60 * 1000,
  });
  const isPlatformAdmin = adminCheck?.isAdmin === true;
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-card/80 px-4 py-6 backdrop-blur lg:flex">
      <Link to="/dashboard" className="flex items-center gap-2 px-2">
        <img src={logoMark} alt="" className="h-9 w-9" />
        <div className="leading-tight">
          <p className="font-display text-sm font-semibold text-foreground">Felicidade NR-1</p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Instituto FPT
          </p>
        </div>
      </Link>

      <div className="mt-6 flex items-center gap-2">
        <div className="flex-1 rounded-xl border border-border bg-background p-3">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Organização
          </p>
          <p className="mt-0.5 truncate text-sm font-medium text-foreground">{orgName}</p>
        </div>
        <NotificationBell />
      </div>

      <nav className="mt-6 space-y-1">
        {navItems.map((item) => {
          const active = path.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-gradient-primary text-primary-foreground shadow-soft"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <span aria-hidden className="text-base">
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
        {isPlatformAdmin && (
          <Link
            to="/leads"
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
              path.startsWith("/leads")
                ? "bg-gradient-primary text-primary-foreground shadow-soft"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            <span aria-hidden className="text-base">
              ✉
            </span>
            Backoffice · Leads
          </Link>
        )}
      </nav>

      <div className="mt-auto rounded-xl border border-border bg-background p-3">
        <p className="truncate text-xs text-muted-foreground">{email}</p>
        <button
          onClick={async () => {
            await supabase.auth.signOut();
          }}
          className="mt-2 w-full rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-secondary"
        >
          Sair
        </button>
        <Link
          to="/"
          className="mt-1 block text-center text-[11px] text-muted-foreground hover:text-foreground"
        >
          ← Voltar ao site
        </Link>
        <img src={logoFull} alt="" className="mt-3 h-6 w-auto opacity-70" />
      </div>
    </aside>
  );
}
