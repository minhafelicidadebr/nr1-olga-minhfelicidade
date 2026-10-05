import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Menu } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { amIPlatformAdmin } from "@/lib/leads.functions";
import { provisionPendingIfAny } from "@/lib/signup";
import { EstrategIADrawer } from "@/components/estrategia/EstrategIADrawer";
import logoFull from "@/assets/ifpt-logo-full.png";
import logoMark from "@/assets/ifpt-mark.png";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

type Persona = "sst" | "manager" | "viewer";
type NavItem = { to: string; label: string; icon: string; access: Persona[] };
const navItems: NavItem[] = [
  { to: "/dashboard", label: "Visão geral", icon: "◆", access: ["sst", "manager", "viewer"] },
  { to: "/audit", label: "Auditoria e linhagem", icon: "⌘", access: ["sst", "manager", "viewer"] },
  { to: "/cockpit", label: "Cockpit operacional", icon: "⬡", access: ["sst", "manager", "viewer"] },
  { to: "/executive", label: "Visão executiva", icon: "❖", access: ["manager", "viewer"] },
  { to: "/company", label: "Empresa", icon: "▣", access: ["sst", "manager"] },
  { to: "/cycles", label: "Ciclos COPSOQ", icon: "◐", access: ["sst", "manager"] },
  { to: "/controls", label: "Controles NR-1", icon: "⛨", access: ["sst", "manager"] },
  { to: "/risk", label: "Sinais psicossociais", icon: "▲", access: ["sst", "manager", "viewer"] },
  { to: "/risk-review", label: "Revisão contextual", icon: "⚖", access: ["sst", "manager"] },
  { to: "/readiness", label: "Prontidão GRO", icon: "✦", access: ["sst", "manager"] },
  { to: "/actions", label: "Plano de ação", icon: "✓", access: ["sst", "manager"] },
  {
    to: "/pilot-activation",
    label: "Ativação de piloto real",
    icon: "⚑",
    access: ["sst", "manager"],
  },
  { to: "/retention", label: "Retenção e exclusão", icon: "⌛", access: ["sst", "manager"] },
  { to: "/documents", label: "Documentos", icon: "▤", access: ["sst", "manager", "viewer"] },
  { to: "/estrategia", label: "Sra. EstratégIA", icon: "✦", access: ["sst", "manager"] },
];

function isPersonaAllowed(pathname: string, persona: Persona) {
  const item = navItems.find(
    (candidate) => pathname === candidate.to || pathname.startsWith(`${candidate.to}/`),
  );
  return !item || item.access.includes(persona);
}

function AuthenticatedLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string>("");
  const [orgName, setOrgName] = useState<string>("");
  const [persona, setPersona] = useState<Persona>("viewer");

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
      setPersona(
        profile?.persona === "sst" ? "sst" : profile?.persona === "manager" ? "manager" : "viewer",
      );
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

  const routeAllowed = isPersonaAllowed(pathname, persona);
  useEffect(() => {
    if (ready && !routeAllowed) navigate({ to: "/dashboard" });
  }, [navigate, ready, routeAllowed]);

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

  if (!routeAllowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-6 text-center">
        <div>
          <p className="font-display text-xl font-semibold">
            Acesso não disponível para este perfil
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Você será redirecionado para a visão geral.
          </p>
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
      <div className="relative flex min-h-screen flex-col lg:flex-row">
        <MobileTopBar orgName={orgName} email={email} persona={persona} />
        <Sidebar orgName={orgName} email={email} persona={persona} />
        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
        <EstrategIADrawer />
      </div>
    </div>
  );
}

function useIsPlatformAdmin() {
  const amAdminFn = useServerFn(amIPlatformAdmin);
  const { data: adminCheck } = useQuery({
    queryKey: ["platform-admin"],
    queryFn: () => amAdminFn(),
    staleTime: 5 * 60 * 1000,
  });
  return adminCheck?.isAdmin === true;
}

/** Conteúdo de navegação compartilhado entre a sidebar (desktop) e o menu (mobile). */
function NavLinks({
  persona,
  isPlatformAdmin,
  onNavigate,
}: {
  persona: Persona;
  isPlatformAdmin: boolean;
  onNavigate?: () => void;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="mt-6 space-y-1">
      {navItems
        .filter((item) => item.access.includes(persona))
        .map((item) => {
          const active = path.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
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
          onClick={onNavigate}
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
      {isPlatformAdmin && (
        <Link
          to="/scientific-reviews"
          onClick={onNavigate}
          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
            path.startsWith("/scientific-reviews")
              ? "bg-gradient-primary text-primary-foreground shadow-soft"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          <span aria-hidden className="text-base">
            🔬
          </span>
          Revisões científicas
        </Link>
      )}
    </nav>
  );
}

function AccountFooter({ email, onNavigate }: { email: string; onNavigate?: () => void }) {
  return (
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
        onClick={onNavigate}
        className="mt-1 block text-center text-[11px] text-muted-foreground hover:text-foreground"
      >
        ← Voltar ao site
      </Link>
      <img src={logoFull} alt="" className="mt-3 h-6 w-auto opacity-70" />
    </div>
  );
}

/** Topo fixo visível apenas abaixo do breakpoint `lg`, com menu em Sheet (gaveta). */
function MobileTopBar({
  orgName,
  email,
  persona,
}: {
  orgName: string;
  email: string;
  persona: Persona;
}) {
  const [open, setOpen] = useState(false);
  const isPlatformAdmin = useIsPlatformAdmin();
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-card/90 px-4 py-3 backdrop-blur lg:hidden">
      <Link to="/dashboard" className="flex items-center gap-2">
        <img src={logoMark} alt="" className="h-8 w-8" />
        <div className="leading-tight">
          <p className="font-display text-sm font-semibold text-foreground">Felicidade NR-1</p>
          <p className="truncate text-[10px] text-muted-foreground">{orgName}</p>
        </div>
      </Link>
      <div className="flex items-center gap-2">
        <NotificationBell />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Abrir menu de navegação"
              className="rounded-lg border border-border p-2 text-foreground transition hover:bg-secondary"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="flex w-72 flex-col overflow-y-auto">
            <SheetTitle className="sr-only">Menu de navegação</SheetTitle>
            <NavLinks
              persona={persona}
              isPlatformAdmin={isPlatformAdmin}
              onNavigate={() => setOpen(false)}
            />
            <AccountFooter email={email} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}

function Sidebar({
  orgName,
  email,
  persona,
}: {
  orgName: string;
  email: string;
  persona: Persona;
}) {
  const isPlatformAdmin = useIsPlatformAdmin();
  return (
    <aside className="relative z-10 sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-card/80 px-4 py-6 backdrop-blur lg:flex">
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

      <NavLinks persona={persona} isPlatformAdmin={isPlatformAdmin} />
      <AccountFooter email={email} />
    </aside>
  );
}
