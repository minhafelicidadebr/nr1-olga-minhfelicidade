import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SectionHeader, LoadingShimmer, EmptyState } from "@/components/ui/state";
import {
  GRO_ROLE_META,
  REQUIRED_ROLES,
  isReadinessComplete,
  type GROResponsibility,
  type GRORole,
} from "@/lib/gro/responsibilities";
import { CheckCircle2, Circle, Plus, Trash2, AlertTriangle, Users, Shield } from "lucide-react";

export const Route = createFileRoute("/_authenticated/readiness")({
  component: ReadinessPage,
});

type Tab = "responsibilities" | "units" | "preliminary" | "participation";

function ReadinessPage() {
  const [tab, setTab] = useState<Tab>("responsibilities");

  return (
    <div className="px-6 py-10 sm:px-10 animate-fade-in">
      <SectionHeader
        eyebrow="Prontidão GRO · NR-1"
        title="Planejamento do GRO"
        subtitle="Configure responsabilidades, levantamento preliminar e plano de participação dos trabalhadores antes de abrir a campanha."
      />

      {/* Tabs */}
      <div className="mt-6 flex gap-1 overflow-x-auto rounded-xl border border-border bg-muted/30 p-1">
        {(
          [
            { key: "responsibilities", label: "Responsabilidades" },
            { key: "units", label: "Unidades e Escopo" },
            { key: "preliminary", label: "Levantamento Preliminar" },
            { key: "participation", label: "Participação" },
          ] as { key: Tab; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
              tab === t.key
                ? "bg-background shadow text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "responsibilities" && <ResponsibilitiesTab />}
        {tab === "units" && <UnitsReadinessTab />}
        {tab === "preliminary" && <PreliminaryRisksTab />}
        {tab === "participation" && <ParticipationTab />}
      </div>
    </div>
  );
}

// ── Aba 1: Responsabilidades ────────────────────────────────────────────────
function ResponsibilitiesTab() {
  const qc = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const { data: p } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", data.user!.id)
        .maybeSingle();
      return p;
    },
  });

  const orgId = profile?.organization_id;

  const { data: rows, isLoading } = useQuery({
    queryKey: ["gro-resp", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase
        .from("gro_responsibilities")
        .select("*")
        .eq("organization_id", orgId!);
      return (data ?? []) as Array<{
        id: string;
        role: string;
        person_name: string | null;
        person_email: string | null;
        notes: string | null;
      }>;
    },
  });

  const upsert = useMutation({
    mutationFn: async (r: {
      role: GRORole;
      personName: string;
      personEmail: string;
      notes: string;
    }) => {
      await supabase.from("gro_responsibilities").upsert(
        {
          organization_id: orgId!,
          role: r.role,
          person_name: r.personName || null,
          person_email: r.personEmail || null,
          notes: r.notes || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,role" },
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gro-resp", orgId] }),
  });

  const responsibilities: GROResponsibility[] = (rows ?? []).map((r) => ({
    id: r.id,
    role: r.role as GRORole,
    personName: r.person_name ?? "",
    personEmail: r.person_email ?? "",
    notes: r.notes ?? "",
  }));

  const { complete, missing } = isReadinessComplete(responsibilities);

  if (isLoading) return <LoadingShimmer />;

  return (
    <div className="space-y-4">
      <div
        className={`rounded-xl border p-3 text-sm ${complete ? "border-green-300 bg-green-50 text-green-800" : "border-amber-300 bg-amber-50 text-amber-800"}`}
      >
        {complete ? (
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Todas as responsabilidades obrigatórias estão
            preenchidas.
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Faltam responsáveis:{" "}
            {missing.map((r) => GRO_ROLE_META[r].label).join(", ")}.
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(GRO_ROLE_META) as GRORole[]).map((role) => {
          const meta = GRO_ROLE_META[role];
          const existing = responsibilities.find((r) => r.role === role);
          return (
            <RoleCard
              key={role}
              role={role}
              meta={meta}
              existing={existing}
              onSave={(personName, personEmail, notes) =>
                upsert.mutate({ role, personName, personEmail, notes })
              }
            />
          );
        })}
      </div>
    </div>
  );
}

function RoleCard({
  role,
  meta,
  existing,
  onSave,
}: {
  role: GRORole;
  meta: { label: string; description: string; required: boolean };
  existing?: GROResponsibility;
  onSave: (name: string, email: string, notes: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(existing?.personName ?? "");
  const [email, setEmail] = useState(existing?.personEmail ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const filled = existing?.personName?.trim();

  return (
    <div
      className={`rounded-xl border p-4 ${filled ? "border-border bg-card" : meta.required ? "border-amber-200 bg-amber-50/40" : "border-border/50 bg-card/60"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            {filled ? (
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="text-sm font-semibold text-foreground">{meta.label}</span>
            {meta.required && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                Obrigatório
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{meta.description}</p>
          {filled && !editing && (
            <p className="mt-1 text-xs font-medium text-foreground">
              {existing!.personName}
              {existing!.personEmail ? ` · ${existing!.personEmail}` : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing(!editing)}
          className="text-xs text-primary hover:underline shrink-0"
        >
          {editing ? "Cancelar" : filled ? "Editar" : "Preencher"}
        </button>
      </div>

      {editing && (
        <div className="mt-3 space-y-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo *"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail"
            type="email"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => {
              onSave(name, email, notes);
              setEditing(false);
            }}
            className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            Salvar
          </button>
        </div>
      )}
    </div>
  );
}

// ── Aba 2: Unidades e Escopo ────────────────────────────────────────────────
function UnitsReadinessTab() {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const { data: p } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", data.user!.id)
        .maybeSingle();
      return p;
    },
  });
  const orgId = profile?.organization_id;

  const { data: units, isLoading } = useQuery({
    queryKey: ["units-readiness", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase
        .from("units")
        .select("id,name,responsible_name,responsible_email,activity_description,headcount")
        .eq("organization_id", orgId!)
        .order("name");
      return data ?? [];
    },
  });

  const updateUnit = useMutation({
    mutationFn: async (u: {
      id: string;
      responsible_name: string;
      responsible_email: string;
      activity_description: string;
      headcount: string;
    }) => {
      await supabase
        .from("units")
        .update({
          responsible_name: u.responsible_name || null,
          responsible_email: u.responsible_email || null,
          activity_description: u.activity_description || null,
          headcount: u.headcount ? Number(u.headcount) : undefined,
        })
        .eq("id", u.id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["units-readiness", orgId] }),
  });

  if (isLoading) return <LoadingShimmer />;
  if (!units?.length)
    return (
      <EmptyState
        icon={Users}
        title="Nenhuma unidade cadastrada"
        body="Cadastre unidades na página Empresa antes de mapear o escopo."
      />
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Preencha o responsável GRO, atividade e headcount de cada unidade para compor o escopo da
        avaliação.
      </p>
      {units.map((u) => (
        <UnitReadinessCard
          key={u.id}
          unit={u}
          onSave={(payload) => updateUnit.mutate({ id: u.id, ...payload })}
        />
      ))}
    </div>
  );
}

function UnitReadinessCard({
  unit,
  onSave,
}: {
  unit: {
    id: string;
    name: string;
    responsible_name?: string | null;
    responsible_email?: string | null;
    activity_description?: string | null;
    headcount?: number | null;
  };
  onSave: (payload: {
    responsible_name: string;
    responsible_email: string;
    activity_description: string;
    headcount: string;
  }) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [resp, setResp] = useState(unit.responsible_name ?? "");
  const [email, setEmail] = useState(unit.responsible_email ?? "");
  const [activity, setActivity] = useState(unit.activity_description ?? "");
  const [hc, setHc] = useState(unit.headcount?.toString() ?? "");

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-sm text-foreground">{unit.name}</p>
          {unit.responsible_name && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {unit.responsible_name}
              {unit.headcount ? ` · ${unit.headcount} trabalhadores` : ""}
            </p>
          )}
          {unit.activity_description && (
            <p className="text-xs text-muted-foreground">{unit.activity_description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing(!editing)}
          className="text-xs text-primary hover:underline shrink-0"
        >
          {editing ? "Cancelar" : unit.responsible_name ? "Editar" : "Preencher"}
        </button>
      </div>
      {editing && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            value={resp}
            onChange={(e) => setResp(e.target.value)}
            placeholder="Responsável GRO"
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail"
            type="email"
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            placeholder="Descrição das atividades"
            className="col-span-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={hc}
            onChange={(e) => setHc(e.target.value)}
            placeholder="Nº trabalhadores elegíveis"
            type="number"
            min={1}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => {
              onSave({
                responsible_name: resp,
                responsible_email: email,
                activity_description: activity,
                headcount: hc,
              });
              setEditing(false);
            }}
            className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            Salvar
          </button>
        </div>
      )}
    </div>
  );
}

// ── Aba 3: Levantamento Preliminar ──────────────────────────────────────────
function PreliminaryRisksTab() {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const { data: p } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", data.user!.id)
        .maybeSingle();
      return p;
    },
  });
  const orgId = profile?.organization_id;

  const [showForm, setShowForm] = useState(false);
  const [desc, setDesc] = useState("");
  const [source, setSource] = useState("observacao");
  const [action, setAction] = useState("");

  const { data: risks, isLoading } = useQuery({
    queryKey: ["prelim-risks", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase
        .from("preliminary_risks")
        .select("*")
        .eq("organization_id", orgId!)
        .order("identified_at", { ascending: false });
      return data ?? [];
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      await supabase.from("preliminary_risks").insert({
        organization_id: orgId!,
        description: desc,
        source,
        immediate_action: action || null,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prelim-risks", orgId] });
      setDesc("");
      setSource("observacao");
      setAction("");
      setShowForm(false);
    },
  });

  const close = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("preliminary_risks").update({ status: "action_taken" }).eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["prelim-risks", orgId] }),
  });

  const SOURCES = [
    { v: "observacao", l: "Observação direta" },
    { v: "entrevista", l: "Entrevista" },
    { v: "documento", l: "Análise documental" },
    { v: "indicador", l: "Indicador (absenteísmo, CAT…)" },
  ];

  if (isLoading) return <LoadingShimmer />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Registre riscos evidentes que requerem medida imediata — sem aguardar a campanha de
          questionário.
        </p>
        <button
          type="button"
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Registrar risco
        </button>
      </div>

      {showForm && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Descreva o risco ou perigo identificado *"
            rows={3}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {SOURCES.map((s) => (
              <option key={s.v} value={s.v}>
                {s.l}
              </option>
            ))}
          </select>
          <input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="Medida imediata tomada ou planejada"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!desc.trim()}
              onClick={() => add.mutate()}
              className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-border px-4 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!risks?.length && (
        <EmptyState
          icon={Shield}
          title="Nenhum risco preliminar registrado"
          body="Registre riscos evidentes identificados antes da campanha."
        />
      )}

      {risks?.map((r) => (
        <div
          key={r.id}
          className={`rounded-xl border p-4 ${r.status === "open" ? "border-amber-200 bg-amber-50/40" : "border-green-200 bg-green-50/40"}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">{r.description}</p>
              {r.immediate_action && (
                <p className="mt-1 text-xs text-muted-foreground">Medida: {r.immediate_action}</p>
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">
                {SOURCES.find((s) => s.v === r.source)?.l ?? r.source} ·{" "}
                {new Date(r.identified_at).toLocaleDateString("pt-BR")}
              </p>
            </div>
            {r.status === "open" && (
              <button
                type="button"
                onClick={() => close.mutate(r.id)}
                className="shrink-0 rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-200"
              >
                Marcar ação tomada
              </button>
            )}
            {r.status !== "open" && (
              <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">
                Ação tomada
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Aba 4: Plano de Participação ────────────────────────────────────────────
function ParticipationTab() {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const { data: p } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", data.user!.id)
        .maybeSingle();
      return p;
    },
  });
  const orgId = profile?.organization_id;

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState("reuniao");
  const [plannedDate, setPlannedDate] = useState("");
  const [participants, setParticipants] = useState("");
  const [notes, setNotes] = useState("");

  const CHANNELS = [
    { v: "reuniao", l: "Reunião de equipe" },
    { v: "cipa", l: "Consulta à CIPA" },
    { v: "grupo_focal", l: "Grupo focal" },
    { v: "formulario", l: "Formulário/pesquisa" },
    { v: "outro", l: "Outro canal" },
  ];

  const { data: plans, isLoading } = useQuery({
    queryKey: ["participation-plans", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase
        .from("participation_plans")
        .select("*")
        .eq("organization_id", orgId!)
        .order("planned_date", { ascending: true });
      return data ?? [];
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      await supabase.from("participation_plans").insert({
        organization_id: orgId!,
        title,
        channel,
        planned_date: plannedDate || null,
        participants: participants || null,
        notes: notes || null,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["participation-plans", orgId] });
      setTitle("");
      setChannel("reuniao");
      setPlannedDate("");
      setParticipants("");
      setNotes("");
      setShowForm(false);
    },
  });

  const markDone = useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .from("participation_plans")
        .update({ status: "done", actual_date: new Date().toISOString().slice(0, 10) })
        .eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["participation-plans", orgId] }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("participation_plans").delete().eq("id", id);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["participation-plans", orgId] }),
  });

  if (isLoading) return <LoadingShimmer />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Planeje e registre evidências de participação dos trabalhadores (NR-1 1.5.4.4.2).
        </p>
        <button
          type="button"
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Nova ação
        </button>
      </div>

      {showForm && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da ação de participação *"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              {CHANNELS.map((c) => (
                <option key={c.v} value={c.v}>
                  {c.l}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <input
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            placeholder="Participantes (grupos, cargos, nº de pessoas)"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!title.trim()}
              onClick={() => add.mutate()}
              className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-border px-4 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!plans?.length && (
        <EmptyState
          icon={Users}
          title="Nenhuma ação de participação planejada"
          body="Evidências de participação são exigidas pela NR-1 e valoradas pelo fiscal."
        />
      )}

      {plans?.map((p) => (
        <div
          key={p.id}
          className={`rounded-xl border p-4 ${p.status === "done" ? "border-green-200 bg-green-50/30" : "border-border bg-card"}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                  {CHANNELS.find((c) => c.v === p.channel)?.l ?? p.channel}
                </span>
                <p className="text-sm font-medium text-foreground">{p.title}</p>
                {p.status === "done" && (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">
                    Realizada
                  </span>
                )}
              </div>
              {p.planned_date && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Previsto: {new Date(p.planned_date).toLocaleDateString("pt-BR")}
                </p>
              )}
              {p.participants && (
                <p className="text-xs text-muted-foreground">Participantes: {p.participants}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              {p.status !== "done" && (
                <button
                  type="button"
                  onClick={() => markDone.mutate(p.id)}
                  className="rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-200"
                >
                  Marcar realizada
                </button>
              )}
              <button
                type="button"
                onClick={() => del.mutate(p.id)}
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
