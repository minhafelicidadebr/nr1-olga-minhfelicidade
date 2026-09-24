import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { recordAuditEvent } from "@/lib/audit.functions";
import { flags } from "@/lib/flags";
import { SectionHeader, EmptyState, LoadingShimmer } from "@/components/ui/state";
import {
  estimateMinutes,
  instrumentShortLabel,
  listInstrumentOptions,
} from "@/lib/instruments/display";
import { COPSOQ2_BR_SHORT_VERSION_ID } from "@/lib/instruments/copsoq2-br-short";

import {
  Search,
  FileText,
  Download,
  Plus,
  Users,
  Link2,
  Layers,
  Megaphone,
  ShieldCheck,
  QrCode,
  Image as ImageIcon,
  BarChart3,
  Archive,
  Trash2,
  Clock,
  Copy,
  Check,
  X,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/cycles")({
  head: () => ({
    meta: [{ title: "Avaliações · Ciclos COPSOQ II — NR-1" }],
  }),
  component: CyclesPage,
});

type Instrument = "copsoq_short" | "copsoq_medium" | "copsoq_long" | "srq20";
type CycleRow = {
  id: string;
  organization_id: string;
  name: string;
  instrument: string;
  status: string;
  opens_at: string | null;
  closes_at: string | null;
  created_at: string;
};
type InvitationRow = {
  id: string;
  token: string;
  max_uses: number;
  uses: number;
  expires_at: string | null;
  cycle_id: string | null;
  created_at: string;
};

type StatusFilter = "active" | "archived" | "all";
type ColletaFilter = "all" | "with" | "without";

function CyclesPage() {
  const qc = useQueryClient();
  const audit = useServerFn(recordAuditEvent);

  const [showCreate, setShowCreate] = useState(false);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [colletaFilter, setColletaFilter] = useState<ColletaFilter>("all");

  const { data: cycles, isLoading } = useQuery({
    queryKey: ["cycles", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cycles")
        .select("id, organization_id, name, instrument, status, opens_at, closes_at, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CycleRow[];
    },
  });

  const { data: invitations } = useQuery({
    queryKey: ["invitations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invitations")
        .select("id, token, max_uses, uses, expires_at, cycle_id, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as InvitationRow[];
    },
  });

  // Aggregate RPC — `responses` nega SELECT direto por RLS (anti-correlação).
  const { data: responsesByCycle } = useQuery({
    queryKey: ["responses", "by_cycle"],
    queryFn: async () => {
      const { data, error } = await (
        supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: Error | null }>
      )("cycle_response_counts");
      if (error) throw error;
      const map = new Map<string, number>();
      ((data as { cycle_id: string; n_responses: number }[] | null) ?? []).forEach((r) => {
        map.set(r.cycle_id, r.n_responses);
      });
      return map;
    },
  });

  const stalledCount = useMemo(() => {
    // ciclos abertos sem respostas há +7d (heurística: created_at antigo e 0 respostas)
    if (!cycles) return 0;
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    return cycles.filter(
      (c) =>
        c.status === "open" &&
        (responsesByCycle?.get(c.id) ?? 0) === 0 &&
        new Date(c.created_at).getTime() < cutoff,
    ).length;
  }, [cycles, responsesByCycle]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (cycles ?? []).filter((c) => {
      if (term && !c.name.toLowerCase().includes(term)) return false;
      const isArchived = c.status === "archived";
      if (statusFilter === "active" && isArchived) return false;
      if (statusFilter === "archived" && !isArchived) return false;
      const responses = responsesByCycle?.get(c.id) ?? 0;
      if (colletaFilter === "with" && responses === 0) return false;
      if (colletaFilter === "without" && responses > 0) return false;
      return true;
    });
  }, [cycles, q, statusFilter, colletaFilter, responsesByCycle]);

  const counts = useMemo(() => {
    const all = cycles ?? [];
    const active = all.filter((c) => c.status !== "archived").length;
    const archived = all.filter((c) => c.status === "archived").length;
    const withR = all.filter((c) => (responsesByCycle?.get(c.id) ?? 0) > 0).length;
    return { active, archived, all: all.length, withR, withoutR: all.length - withR };
  }, [cycles, responsesByCycle]);

  const archiveMut = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase
        .from("cycles")
        .update({ status: archived ? "archived" : "open" })
        .eq("id", id);
      if (error) throw error;
      try {
        await audit({
          data: {
            event_type: archived ? "cycle.archived" : "cycle.reopened",
            entity: "cycles",
            entity_id: id,
            payload: { archived },
          },
        });
      } catch {
        /* non-fatal */
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cycles"] }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cycles").delete().eq("id", id);
      if (error) throw error;
      try {
        await audit({
          data: { event_type: "cycle.deleted", entity: "cycles", entity_id: id, payload: {} },
        });
      } catch {
        /* non-fatal */
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cycles"] }),
  });

  const invitationMut = useMutation({
    mutationFn: async (cycle: CycleRow) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada. Entre novamente.");
      const token = crypto.randomUUID().replaceAll("-", "");
      const expiresAt = cycle.closes_at
        ? new Date(`${cycle.closes_at}T23:59:59Z`).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await supabase.from("invitations").insert({
        organization_id: cycle.organization_id,
        cycle_id: cycle.id,
        token,
        max_uses: 500,
        expires_at: expiresAt,
        created_by: user.id,
      });
      if (error) throw error;
      try {
        await audit({
          data: {
            event_type: "invitation.created",
            entity: "invitations",
            payload: { cycle_id: cycle.id, max_uses: 500, expires_at: expiresAt },
          },
        });
      } catch {
        /* non-fatal */
      }
      return token;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invitations"] }),
  });

  return (
    <div className="px-6 py-10 sm:px-10 animate-fade-in">
      <SectionHeader
        eyebrow="Avaliações · NR-1"
        title="Avaliações"
        subtitle="Gerencie suas pesquisas de riscos psicossociais — cada avaliação é um ciclo COPSOQ auditável com k-anonimato ≥ 5."
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/executive"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground transition hover:border-primary/40"
            >
              <BarChart3 className="h-3.5 w-3.5" /> Resumo Consolidado
            </Link>
            <span
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-border bg-secondary px-4 py-2 text-xs font-semibold text-muted-foreground opacity-70"
              title="Indisponível no modo sintético"
            >
              <Download className="h-3.5 w-3.5" /> Importar Planilha · indisponível
            </span>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-elegant"
            >
              <Plus className="h-3.5 w-3.5" /> {showCreate ? "Fechar" : "Nova Avaliação"}
            </button>
          </div>
        }
      />

      {stalledCount > 0 && (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/5 px-4 py-3 animate-fade-in">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-foreground">
              {stalledCount} {stalledCount === 1 ? "avaliação parada" : "avaliações paradas"}
            </p>
            <p className="text-xs text-muted-foreground">
              Sem nenhuma resposta há mais de 7 dias. Reenvie o link, distribua o QR ou arquive se
              não for mais aplicável.
            </p>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="mt-6">
          <NewCyclePanel onDone={() => setShowCreate(false)} />
        </div>
      )}
      {invitationMut.isError && (
        <p className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Não foi possível gerar o convite. Verifique sua permissão e tente novamente.
        </p>
      )}

      {/* Filtros — busca + pílulas */}
      <div className="mt-6 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por título da avaliação ou nome da empresa…"
            className="w-full rounded-full border border-border bg-card py-3 pl-11 pr-10 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
          />
          {q && (
            <button
              onClick={() => setQ("")}
              aria-label="Limpar busca"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <FilterGroup
            label="Status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as StatusFilter)}
            options={[
              { v: "active", l: `Ativas (${counts.active})` },
              { v: "archived", l: `Arquivadas (${counts.archived})` },
              { v: "all", l: `Todas (${counts.all})` },
            ]}
          />
          <FilterGroup
            label="Coleta"
            value={colletaFilter}
            onChange={(v) => setColletaFilter(v as ColletaFilter)}
            options={[
              { v: "all", l: `Todas (${counts.all})` },
              { v: "with", l: `Com respostas (${counts.withR})` },
              { v: "without", l: `Sem respostas (${counts.withoutR})` },
            ]}
          />
        </div>
      </div>

      {/* Lista de cards */}
      <div className="mt-6 space-y-3">
        {isLoading ? (
          <LoadingShimmer rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={q ? "Nada encontrado" : "Nenhuma avaliação ainda"}
            body={
              q
                ? "Ajuste o termo ou remova os filtros."
                : "Clique em Nova Avaliação para iniciar seu primeiro ciclo COPSOQ II."
            }
            cta={q ? undefined : { onClick: () => setShowCreate(true), label: "Nova avaliação" }}
          />
        ) : (
          filtered.map((c) => {
            const responses = responsesByCycle?.get(c.id) ?? 0;
            const invite = invitations?.find((i) => i.cycle_id === c.id);
            return (
              <AvaliacaoCard
                key={c.id}
                cycle={c}
                responses={responses}
                inviteToken={invite?.token ?? null}
                onArchive={() => archiveMut.mutate({ id: c.id, archived: c.status !== "archived" })}
                onDelete={() => {
                  if (confirm("Excluir avaliação e todas as respostas? Ação irreversível.")) {
                    deleteMut.mutate(c.id);
                  }
                }}
                onCreateInvitation={() => invitationMut.mutate(c)}
                invitationPending={invitationMut.isPending}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/*  Card por avaliação — chips estilo print                         */
/* ---------------------------------------------------------------- */
function AvaliacaoCard({
  cycle,
  responses,
  inviteToken,
  onArchive,
  onDelete,
  onCreateInvitation,
  invitationPending,
}: {
  cycle: CycleRow;
  responses: number;
  inviteToken: string | null;
  onArchive: () => void;
  onDelete: () => void;
  onCreateInvitation: () => void;
  invitationPending: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const min = 5; // mínimo de liberação agregada k=5 respondentes
  const pct = Math.min(100, Math.round((responses / min) * 100));
  const link =
    inviteToken && typeof window !== "undefined"
      ? `${window.location.origin}/respond/${inviteToken}`
      : null;
  const isArchived = cycle.status === "archived";

  async function copyLink() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article
      className={`group rounded-2xl border p-5 shadow-soft transition hover:shadow-elegant ${
        isArchived ? "border-dashed border-border bg-surface-1 opacity-80" : "border-border bg-card"
      }`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            {cycle.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center rounded bg-primary/10 px-2 py-0.5 font-semibold uppercase tracking-widest text-primary">
              {instrumentShortLabel(cycle.instrument)}
            </span>
            <span className="font-mono text-muted-foreground">ID: {cycle.id.slice(0, 12)}</span>
          </div>
          {responses > 0 && responses < min && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-warning/40 bg-warning/5 px-3 py-1 text-[11px] text-warning">
              ⚠ {responses}/{min} ({pct}%) — mínimo de liberação agregada {min}, faltam{" "}
              {min - responses}
            </div>
          )}
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Chip
          icon={Users}
          tone="teal"
          label={`${responses} ${responses === 1 ? "resposta" : "respostas"}`}
        />
        {link ? (
          <>
            <ChipButton icon={Link2} tone="warning" onClick={copyLink}>
              {copied ? "Copiado!" : "Link Geral"}
              {copied ? <Check className="ml-1 h-3 w-3" /> : <Copy className="ml-1 h-3 w-3" />}
            </ChipButton>
          </>
        ) : (
          <ChipButton icon={Link2} tone="warning" onClick={onCreateInvitation}>
            {invitationPending ? "Gerando…" : "Gerar convite"}
          </ChipButton>
        )}
        <ChipLink icon={Layers} tone="gold" to="/company">
          Setores
        </ChipLink>
        <ChipLink icon={Megaphone} tone="danger" to="/documents">
          Comunicado (rascunho)
        </ChipLink>
        <ChipLink icon={FileText} tone="info" to="/documents">
          Metodologia (rascunho)
        </ChipLink>
        <ChipLink icon={ShieldCheck} tone="green" to="/controls">
          Controles
        </ChipLink>
        <ChipDisabled icon={QrCode} label="QR Geral" hint="Em breve" />
        <ChipDisabled icon={ImageIcon} label="Logo" hint="Em breve" />
        <Link
          to="/executive"
          className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-1.5 text-xs font-semibold text-background transition hover:opacity-90"
        >
          Ver Resultados <BarChart3 className="h-3 w-3" />
        </Link>
      </div>

      <footer className="mt-4 flex items-center justify-end gap-1.5 border-t border-border pt-3">
        <button
          type="button"
          onClick={onArchive}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-transparent p-1.5 text-warning transition hover:bg-warning/10"
          aria-label={isArchived ? "Reativar" : "Arquivar"}
          title={isArchived ? "Reativar" : "Arquivar"}
        >
          <Archive className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-transparent p-1.5 text-destructive transition hover:bg-destructive/10"
          aria-label="Excluir"
          title="Excluir"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </footer>
    </article>
  );
}

/* -------- Chips -------- */
type ChipTone = "teal" | "warning" | "gold" | "danger" | "info" | "green" | "muted";
const chipCls: Record<ChipTone, string> = {
  teal: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30",
  warning: "bg-warning/15 text-warning border-warning/40",
  gold: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40",
  danger: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/40",
  info: "bg-info/15 text-info border-info/40",
  green: "bg-success/15 text-success border-success/40",
  muted: "bg-secondary text-muted-foreground border-border",
};

function Chip({ icon: Icon, tone, label }: { icon: typeof Users; tone: ChipTone; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${chipCls[tone]}`}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}
function ChipButton({
  icon: Icon,
  tone,
  onClick,
  children,
}: {
  icon: typeof Users;
  tone: ChipTone;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition hover:brightness-110 ${chipCls[tone]}`}
    >
      <Icon className="h-3 w-3" />
      {children}
    </button>
  );
}
function ChipLink({
  icon: Icon,
  tone,
  to,
  children,
}: {
  icon: typeof Users;
  tone: ChipTone;
  to: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition hover:brightness-110 ${chipCls[tone]}`}
    >
      <Icon className="h-3 w-3" />
      {children}
    </Link>
  );
}
function ChipDisabled({
  icon: Icon,
  label,
  hint,
}: {
  icon: typeof Users;
  label: string;
  hint?: string;
}) {
  return (
    <span
      title={hint}
      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground opacity-70"
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

function FilterGroup<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { v: T; l: string }[];
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}:
      </span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const active = o.v === value;
          return (
            <button
              key={o.v}
              type="button"
              onClick={() => onChange(o.v)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-foreground hover:border-primary/40"
              }`}
            >
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/*  Painel Nova Avaliação (colapsável)                             */
/* ---------------------------------------------------------------- */
function NewCyclePanel({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [instrument, setInstrument] = useState<Instrument>("copsoq_short");
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: async () => {
      setError(null);
      const syntheticDemo = !flags.realCampaigns;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user!.id)
        .maybeSingle();
      if (!profile?.organization_id)
        throw new Error("Sua conta ainda não tem organização vinculada.");
      // FAIL-CLOSED binding (ADR-0001): the selected instrument's identity
      // must be explicit on the row it's actually saved with — never derived
      // from a separate hardcoded branch that could silently disagree with
      // what the user picked. Only "copsoq_short" has a governed, DB-backed
      // canonical version today (COPSOQ2_BR_SHORT_VERSION_ID, 40 items/23
      // dimensions, in_review/synthetic_only). Any other selection has no
      // governed version to bind to, so instrument_version_id stays null —
      // which correctly falls back to the demo instrument (display.ts) and
      // is never silently presented as the canonical Brazilian instrument.
      const instrumentVersionId =
        instrument === "copsoq_short" ? COPSOQ2_BR_SHORT_VERSION_ID : null;
      const { error: insErr } = await supabase.from("cycles").insert(
        syntheticDemo
          ? {
              organization_id: profile.organization_id,
              name,
              instrument,
              instrument_version_id: instrumentVersionId,
              data_classification: "synthetic",
              opens_at: opensAt || null,
              closes_at: closesAt || null,
              created_by: user!.id,
            }
          : {
              organization_id: profile.organization_id,
              name,
              instrument,
              instrument_version_id: instrumentVersionId,
              opens_at: opensAt || null,
              closes_at: closesAt || null,
              created_by: user!.id,
            },
      );
      if (insErr) throw insErr;
    },
    onSuccess: () => {
      setName("");
      setOpensAt("");
      setClosesAt("");
      qc.invalidateQueries({ queryKey: ["cycles"] });
      onDone();
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <section className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 to-card p-6 shadow-soft animate-fade-in">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">Nova avaliação</h2>
          <p className="text-xs text-muted-foreground">
            Defina o instrumento COPSOQ e a janela de coleta.
          </p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Nome do ciclo
          </span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Avaliação NR-1 · Q1 2026"
            className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />
        </label>
        <div>
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Instrumento
          </span>
          {/* Opções derivadas do Instrument Registry — nunca de contagens
              hardcoded. Antes esta lista prometia 41q/76q/119q, mas o
              respondente sempre recebe o DEMO_INSTRUMENT enquanto o ciclo não
              estiver vinculado a uma versão governada (ADR-0001). */}
          <div className="grid gap-2 sm:grid-cols-2">
            {listInstrumentOptions(
              // "copsoq_short" is what the create mutation below actually
              // binds to COPSOQ2_BR_SHORT_VERSION_ID (see instrumentVersionId
              // in the mutation). Passing that same binding here means this
              // card shows the real 40-item/23-dimension canonical instead
              // of silently falling back to DEMO_INSTRUMENT's 16-item
              // metadata — the exact contradiction this fix closes.
              instrument === "copsoq_short" ? COPSOQ2_BR_SHORT_VERSION_ID : null,
            )
              .filter((opt) => flags.realCampaigns || opt.value === "copsoq_short")
              .map((opt) => {
                const active = instrument === (opt.value as Instrument);
                // Only the canonical BR Short binding has objective evidence
                // for item/dimension counts. No governed completion-time
                // estimate exists for it, so the generic itemCount*9s
                // heuristic is not shown here — it would be an invented
                // number, not sourced evidence. Nominal/demo options keep
                // their own estimate, since that heuristic already applied
                // there before this fix.
                const showsCanonicalBrShort = opt.value === "copsoq_short" && !opt.nominalOnly;
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => setInstrument(opt.value as Instrument)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-display text-sm font-semibold ${active ? "text-primary" : "text-foreground"}`}
                      >
                        {showsCanonicalBrShort ? "COPSOQ II-Br — Curto" : opt.label}
                      </span>
                      <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                        {opt.effectiveItemCount} itens · {opt.effectiveDimensionCount} dimensões
                        {!showsCanonicalBrShort &&
                          ` · ~${estimateMinutes(opt.effectiveItemCount)}min`}
                      </span>
                      {opt.nominalOnly && (
                        <span className="rounded-full bg-warning/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-warning">
                          rótulo nominal
                        </span>
                      )}
                      {opt.status && (
                        <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          {opt.status}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-[10px] leading-relaxed text-muted-foreground">
                      {showsCanonicalBrShort
                        ? "Versão brasileira curta configurada para esta avaliação. Ambiente permanece sintético enquanto a governança científica e de licenciamento não estiver concluída."
                        : opt.hint}
                    </span>
                  </button>
                );
              })}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            {flags.realCampaigns
              ? "Nenhuma versão do COPSOQ está production_approved — falta licença e revisão científica independente (ADR-0001)."
              : "Modo demo: o ciclo será criado como synthetic com o COPSOQ II-Br SHORT canônico; campanhas reais permanecem bloqueadas."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Abre em
            </span>
            <input
              type="date"
              value={opensAt}
              onChange={(e) => setOpensAt(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Fecha em
            </span>
            <input
              type="date"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
          </label>
        </div>
        {error && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}
        <button
          type="submit"
          disabled={create.isPending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
        >
          {create.isPending ? "Criando…" : "Criar avaliação"} →
        </button>
      </form>
    </section>
  );
}

// `labelInstrument` local foi removido: caía em "COPSOQ II — MÉDIA" para
// qualquer enum não previsto (inclusive `copsoq_iii_brasil`), rotulando errado.
// A fonte única agora é `instrumentShortLabel` em `@/lib/instruments/display`.
