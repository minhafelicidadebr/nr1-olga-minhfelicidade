// Sino de notificações in-app — agrega alertas derivados (sem tabela nova).
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Bell, AlertTriangle, CalendarClock, ShieldCheck, CheckCircle2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { verifyAuditChain } from "@/lib/audit.functions";

type Notice = {
  id: string;
  tone: "danger" | "warn" | "info" | "success";
  icon: typeof AlertTriangle;
  title: string;
  body: string;
  to?: string;
};

function daysUntil(iso: string | null | undefined) {
  if (!iso) return Infinity;
  const d = new Date(iso).getTime();
  return Math.round((d - Date.now()) / 86400000);
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(JSON.parse(localStorage.getItem("nr1.notif.dismissed") ?? "[]"));
    } catch {
      return new Set();
    }
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const { data: actions } = useQuery({
    queryKey: ["notif", "actions"],
    queryFn: async () => {
      const { data } = await supabase
        .from("action_items")
        .select("id, title, due_date, status")
        .neq("status", "concluida")
        .order("due_date", { ascending: true })
        .limit(50);
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const { data: cycles } = useQuery({
    queryKey: ["notif", "cycles"],
    queryFn: async () => {
      const { data } = await supabase
        .from("cycles")
        .select("id, name, status, opens_at, closes_at")
        .in("status", ["draft", "open"])
        .order("created_at", { ascending: false })
        .limit(20);
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const verify = useServerFn(verifyAuditChain);
  const { data: chain } = useQuery({
    queryKey: ["notif", "chain"],
    queryFn: () => verify({ data: {} as never }),
    staleTime: 5 * 60_000,
  });

  const notices = useMemo<Notice[]>(() => {
    const out: Notice[] = [];
    (actions ?? []).forEach((a: any) => {
      const d = daysUntil(a.due_date);
      if (d < 0)
        out.push({
          id: `action-late-${a.id}`,
          tone: "danger",
          icon: AlertTriangle,
          title: "Ação vencida",
          body: `${a.title} · ${Math.abs(d)}d de atraso`,
          to: "/actions",
        });
      else if (d <= 7 && a.due_date)
        out.push({
          id: `action-due-${a.id}`,
          tone: "warn",
          icon: CalendarClock,
          title: "Ação vence em breve",
          body: `${a.title} · em ${d}d`,
          to: "/actions",
        });
    });
    (cycles ?? []).forEach((c: any) => {
      const dc = daysUntil(c.closes_at);
      if (c.status === "open" && dc >= 0 && dc <= 7)
        out.push({
          id: `cycle-close-${c.id}`,
          tone: "warn",
          icon: CalendarClock,
          title: "Ciclo encerra em breve",
          body: `${c.name} · em ${dc}d`,
          to: "/cycles",
        });
      const dO = daysUntil(c.opens_at);
      if (c.status === "draft" && dO >= 0 && dO <= 7)
        out.push({
          id: `cycle-open-${c.id}`,
          tone: "info",
          icon: CalendarClock,
          title: "Ciclo abre em breve",
          body: `${c.name} · em ${dO}d`,
          to: "/cycles",
        });
    });
    if (chain && chain.broken > 0)
      out.push({
        id: "chain-broken",
        tone: "danger",
        icon: ShieldCheck,
        title: "Trilha de auditoria comprometida",
        body: `${chain.broken} evento(s) com hash inválido de ${chain.total}.`,
        to: "/dashboard",
      });
    return out.filter((n) => !dismissed.has(n.id));
  }, [actions, cycles, chain, dismissed]);

  const count = notices.length;
  const danger = notices.some((n) => n.tone === "danger");

  function dismiss(id: string) {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    try {
      localStorage.setItem("nr1.notif.dismissed", JSON.stringify([...next]));
    } catch {
      /**/
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notificações (${count})`}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground transition hover:bg-secondary"
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span
            className={`absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold text-white ${danger ? "bg-rose-500" : "bg-primary"}`}
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-2xl border border-border bg-card shadow-elegant animate-fade-in">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Notificações</p>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              {count} ativas
            </span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {count === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="text-sm font-medium text-foreground">Tudo em dia</p>
                <p className="text-xs text-muted-foreground">
                  Sem ações vencidas, ciclos críticos ou alertas de trilha.
                </p>
              </div>
            ) : (
              notices.slice(0, 20).map((n) => {
                const Icon = n.icon;
                const toneCls =
                  n.tone === "danger"
                    ? "text-rose-600 bg-rose-50 dark:bg-rose-950/40"
                    : n.tone === "warn"
                      ? "text-amber-600 bg-amber-50 dark:bg-amber-950/40"
                      : n.tone === "success"
                        ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                        : "text-primary bg-primary/10";
                return (
                  <div
                    key={n.id}
                    className="group flex items-start gap-3 border-b border-border/60 px-4 py-3 last:border-0 hover:bg-secondary/40"
                  >
                    <div
                      className={`grid h-8 w-8 flex-none place-items-center rounded-lg ${toneCls}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                      {n.to && (
                        <Link
                          to={n.to}
                          onClick={() => setOpen(false)}
                          className="mt-1 inline-block text-[11px] font-semibold text-primary hover:underline"
                        >
                          Abrir →
                        </Link>
                      )}
                    </div>
                    <button
                      onClick={() => dismiss(n.id)}
                      aria-label="Dispensar"
                      className="rounded-md p-1 text-muted-foreground opacity-0 transition hover:bg-secondary hover:text-foreground group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          {count > 0 && (
            <div className="border-t border-border px-4 py-2 text-right">
              <button
                onClick={() => {
                  const all = new Set(dismissed);
                  notices.forEach((n) => all.add(n.id));
                  setDismissed(all);
                  try {
                    localStorage.setItem("nr1.notif.dismissed", JSON.stringify([...all]));
                  } catch {
                    /**/
                  }
                }}
                className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
              >
                Marcar todas como lidas
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
