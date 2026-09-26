import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  createMembershipInvite,
  listMembershipInvites,
  type MembershipInvite,
} from "@/lib/membership.functions";
import {
  Copy,
  Share2,
  Building2,
  Users,
  X,
  Check,
  Plus,
  Save,
  Sparkles,
  Trash2,
  MapPin,
} from "lucide-react";
import { estimateMinutes, listInstrumentOptions } from "@/lib/instruments/display";

// Setores tradicionais comuns em empresas brasileiras — clique para adicionar.
const SECTOR_PRESETS = [
  "Administrativo",
  "Comercial / Vendas",
  "Marketing",
  "Recursos Humanos",
  "Financeiro",
  "Contabilidade",
  "Jurídico",
  "Compras / Suprimentos",
  "TI / Tecnologia",
  "Operações",
  "Produção",
  "Logística / Expedição",
  "Atendimento ao Cliente",
  "Engenharia",
  "Manutenção",
  "Qualidade",
  "SST / Segurança do Trabalho",
  "Saúde Ocupacional",
  "P&D / Inovação",
  "Diretoria / Liderança",
  "Projetos / PMO",
  "Almoxarifado",
] as const;

type Search = { welcome?: string; code?: string };

export const Route = createFileRoute("/_authenticated/company")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    welcome: typeof s.welcome === "string" ? s.welcome : undefined,
    code: typeof s.code === "string" ? s.code : undefined,
  }),
  component: CompanyPage,
});

type Org = {
  id: string;
  name: string;
  cnpj: string | null;
  sector: string | null;
  headcount: number;
  sectors: string[];
  invite_code: string | null;
  instrument: "copsoq_short" | "copsoq_medium" | "copsoq_long" | "copsoq_iii_brasil";
};

// As opções e suas contagens vêm do Instrument Registry (ADR-0001), não de
// literais aqui. A versão anterior desta lista prometia 41/76/118/51 questões,
// mas o respondente sempre recebe o instrumento de demonstração enquanto
// nenhuma versão estiver `production_approved` e vinculada ao ciclo.
const INSTRUMENT_OPTIONS = listInstrumentOptions().filter((o) => o.value !== "srq20");

function CompanyPage() {
  const search = Route.useSearch();
  const qc = useQueryClient();
  const [showWelcome, setShowWelcome] = useState(search.welcome === "1");

  const { data: org, isLoading } = useQuery({
    queryKey: ["company"],
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("organization_id")
        .maybeSingle();
      if (!profile?.organization_id) return null;
      const { data, error } = await supabase
        .from("organizations")
        .select("id, name, cnpj, sector, headcount, sectors, invite_code, instrument")
        .eq("id", profile.organization_id)
        .single();
      if (error) throw error;
      return data as Org;
    },
  });

  const { data: memberCount } = useQuery({
    queryKey: ["company-members", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const { count } = await supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("organization_id", org!.id);
      return count ?? 0;
    },
  });

  const membershipListFn = useServerFn(listMembershipInvites);
  const membershipCreateFn = useServerFn(createMembershipInvite);
  const { data: membershipInvites } = useQuery({
    queryKey: ["membership-invites", org?.id],
    enabled: !!org?.id,
    queryFn: () => membershipListFn({ data: { organizationId: org!.id } }),
  });
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "dpo" | "manager" | "viewer">("manager");
  const [inviteDays, setInviteDays] = useState(7);
  const membershipCreate = useMutation({
    mutationFn: () =>
      membershipCreateFn({
        data: {
          organizationId: org!.id,
          email: inviteEmail.trim(),
          role: inviteRole,
          expiresDays: inviteDays,
        },
      }),
    onSuccess: () => {
      setInviteEmail("");
      qc.invalidateQueries({ queryKey: ["membership-invites", org?.id] });
    },
  });

  const [name, setName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [sector, setSector] = useState("");
  const [headcount, setHeadcount] = useState<number>(0);
  const [sectors, setSectors] = useState<string[]>([]);
  const [newSector, setNewSector] = useState("");
  const [instrument, setInstrument] = useState<Org["instrument"]>("copsoq_medium");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!org) return;
    setName(org.name);
    setCnpj(org.cnpj ?? "");
    setSector(org.sector ?? "");
    setHeadcount(org.headcount ?? 0);
    setSectors(org.sectors ?? []);
    setInstrument(org.instrument);
  }, [org]);

  const save = useMutation({
    mutationFn: async () => {
      if (!org) return;
      const { error } = await supabase
        .from("organizations")
        .update({
          name,
          cnpj: cnpj || null,
          sector: sector || null,
          headcount,
          sectors,
          instrument,
        })
        .eq("id", org.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["company"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    },
  });

  const code = org?.invite_code ?? search.code ?? "";

  function copyCode() {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function shareCode() {
    if (!code) return;
    const url = `${window.location.origin}/signup/collaborator?code=${code}`;
    if (navigator.share) {
      navigator
        .share({ title: "Código de convite Felicidade NR-1", text: code, url })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  function addSector(label?: string) {
    const s = (label ?? newSector).trim();
    if (!s) return;
    if (sectors.includes(s)) return;
    const next = [...sectors, s];
    setSectors(next);
    setNewSector("");
    // Auto-save imediato ao clicar em uma tag pré-definida — UX sem fricção.
    if (org && label) {
      supabase
        .from("organizations")
        .update({ sectors: next })
        .eq("id", org.id)
        .then(() => {
          qc.invalidateQueries({ queryKey: ["company"] });
          setSaved(true);
          setTimeout(() => setSaved(false), 1500);
        });
    }
  }

  function removeSector(s: string) {
    const next = sectors.filter((x) => x !== s);
    setSectors(next);
    if (org) {
      supabase
        .from("organizations")
        .update({ sectors: next })
        .eq("id", org.id)
        .then(() => {
          qc.invalidateQueries({ queryKey: ["company"] });
        });
    }
  }

  if (isLoading) return <div className="px-6 py-10 text-sm text-muted-foreground">Carregando…</div>;
  if (!org)
    return (
      <div className="px-6 py-10 text-sm text-muted-foreground">
        Sua conta ainda não está vinculada a uma organização.
      </div>
    );

  const availablePresets = SECTOR_PRESETS.filter((p) => !sectors.includes(p));
  const visibleMembershipInvites = (membershipInvites ?? []) as MembershipInvite[];

  return (
    <div className="px-6 py-10 sm:px-10">
      {showWelcome && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-success/40 bg-success/10 p-4">
          <Check className="mt-0.5 h-5 w-5 text-success" />
          <div className="flex-1">
            <p className="font-display font-semibold text-foreground">
              Bem-vindo(a) à Felicidade NR-1!
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Sua organização foi criada. Compartilhe o código abaixo com gestores e colaboradores
              para começarem a participar da avaliação COPSOQ.
            </p>
          </div>
          <button
            onClick={() => setShowWelcome(false)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Configurar Empresa
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
          Gerencie os dados da organização e convide colaboradores
        </h1>
      </header>

      {/* Invite code card */}
      <section className="mt-8 rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-6 shadow-soft">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-display text-base font-semibold text-foreground">
              🔑 Código de Convite
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Compartilhe com gestores e colaboradores para ingressar na plataforma
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={copyCode}
              className="rounded-xl border border-border bg-card p-2 text-foreground transition hover:bg-secondary"
              title="Copiar"
            >
              {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              onClick={shareCode}
              className="rounded-xl border border-border bg-card p-2 text-foreground transition hover:bg-secondary"
              title="Compartilhar"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-4 rounded-2xl border border-border bg-background p-6 text-center">
          <p className="font-display text-4xl font-bold tracking-[0.4em] text-primary">{code}</p>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> {memberCount ?? 0} membro(s) vinculado(s)
          </span>
          <span>Compartilhe este código para vincular novos membros</span>
        </div>
      </section>

      {/* Membership invites */}
      <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-foreground">Convites nominais</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Convide gestores e administradores por e-mail com papel, validade e uso único. O
              servidor confirma a permissão do owner/admin antes de criar o convite.
            </p>
          </div>
          <Users className="h-4 w-4 text-primary" />
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            membershipCreate.mutate();
          }}
        >
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            placeholder="pessoa@empresa.com"
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
            aria-label="E-mail do convidado"
          />
          <select
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
            aria-label="Papel do convidado"
          >
            <option value="manager">Gestor</option>
            <option value="admin">Administrador</option>
            <option value="dpo">DPO</option>
            <option value="viewer">Visualizador</option>
          </select>
          <select
            value={inviteDays}
            onChange={(event) => setInviteDays(Number(event.target.value))}
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
            aria-label="Validade do convite"
          >
            {[1, 7, 14, 30].map((days) => (
              <option key={days} value={days}>
                {days}d
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={membershipCreate.isPending || !inviteEmail.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {membershipCreate.isPending ? "Criando…" : "Criar convite"}
          </button>
        </form>
        {membershipCreate.error && (
          <p className="mt-3 text-xs text-destructive">
            Não foi possível criar o convite. Verifique sua permissão e os dados informados.
          </p>
        )}
        <div className="mt-5 space-y-2">
          {visibleMembershipInvites.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum convite nominal pendente.</p>
          ) : (
            visibleMembershipInvites.map((invite) => {
              const inviteLink = `${typeof window !== "undefined" ? window.location.origin : ""}/accept-invite?token=${encodeURIComponent(invite.token)}`;
              return (
                <div
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-foreground">{invite.email}</p>
                    <p className="text-muted-foreground">
                      {invite.role} · expira{" "}
                      {new Date(invite.expires_at).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(inviteLink)}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 font-semibold text-foreground hover:bg-secondary"
                  >
                    <Copy className="h-3 w-3" /> Copiar link
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Company data */}
      <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
        <div className="mb-4 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          <h2 className="font-display font-semibold text-foreground">Dados da Empresa</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Inp label="Razão Social" value={name} onChange={setName} />
          <Inp label="CNPJ" value={cnpj} onChange={setCnpj} placeholder="00.000.000/0001-00" />
          <Inp label="Setor" value={sector} onChange={setSector} placeholder="Bem-Estar" />
          <Inp
            label="Número estimado de colaboradores"
            type="number"
            value={String(headcount)}
            onChange={(v) => setHeadcount(Number(v) || 0)}
            hint="Funcionários que responderão ao questionário COPSOQ"
          />
        </div>
      </section>

      {/* Sectors */}
      <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h2 className="font-display font-semibold text-foreground">Setores da Empresa</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Os colaboradores e gestores selecionarão um destes setores ao se cadastrar.
        </p>

        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Setores ativos ({sectors.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {sectors.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary shadow-soft"
              >
                <Check className="h-3 w-3" /> {s}
                <button
                  onClick={() => removeSector(s)}
                  className="ml-0.5 text-primary/70 transition hover:text-destructive"
                  title="Remover"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {sectors.length === 0 && (
              <span className="text-xs text-muted-foreground">
                Nenhum setor ativo — escolha abaixo ou cadastre um novo.
              </span>
            )}
          </div>
        </div>

        {availablePresets.length > 0 && (
          <div className="mt-5 rounded-2xl border border-dashed border-border bg-background/60 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              <Sparkles className="h-3 w-3 text-primary" /> Sugestões — clique para adicionar
              instantaneamente
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {availablePresets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => addSector(p)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-foreground transition hover:border-primary hover:bg-primary/5 hover:text-primary"
                >
                  <Plus className="h-3 w-3" /> {p}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <input
            value={newSector}
            onChange={(e) => setNewSector(e.target.value)}
            onKeyDown={(e) =>
              e.key === "Enter" && (e.preventDefault(), addSector(newSector.trim()))
            }
            placeholder="Cadastrar setor personalizado…"
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />
          <button
            type="button"
            onClick={() => addSector(newSector.trim())}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Adicionar
          </button>
        </div>
      </section>

      {/* Units (recortes) */}
      <UnitsSection orgId={org?.id ?? null} />

      {/* Instrument selection */}
      <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
        <h2 className="font-display font-semibold text-foreground">Questionário Aplicado</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Selecione o instrumento que será aplicado aos colaboradores. Esta escolha define a base
          metodológica dos scores psicométricos.
        </p>
        <ul className="mt-4 space-y-3">
          {INSTRUMENT_OPTIONS.map((opt) => {
            const active = instrument === (opt.value as Org["instrument"]);
            return (
              <li key={opt.value}>
                <button
                  type="button"
                  onClick={() => setInstrument(opt.value as Org["instrument"])}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-primary bg-primary/5 shadow-soft"
                      : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`grid h-5 w-5 place-items-center rounded-full border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                      >
                        {active ? "✓" : ""}
                      </span>
                      <p className="font-display text-sm font-semibold text-foreground">
                        {opt.label}
                      </p>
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
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {opt.effectiveItemCount} itens · ~{estimateMinutes(opt.effectiveItemCount)}min
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{opt.hint}</p>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          As contagens acima refletem o que o trabalhador realmente responde hoje. Nenhuma versão do
          COPSOQ está <code>production_approved</code> — depende de licença e revisão científica
          independente (ADR-0001).
        </p>
      </section>

      <div className="sticky bottom-4 mt-6 flex items-center justify-end gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-elegant backdrop-blur">
        {saved && <span className="text-xs text-success">✓ Salvo</span>}
        {save.error && (
          <span className="text-xs text-destructive">{(save.error as Error).message}</span>
        )}
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant disabled:opacity-50"
        >
          <Save className="h-4 w-4" /> {save.isPending ? "Salvando…" : "Salvar Configurações"}
        </button>
      </div>
    </div>
  );
}

function Inp({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
      />
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/*  UnitsSection — CRUD de unidades (recortes) para coleta e heatmap          */
/* -------------------------------------------------------------------------- */

type UnitRow = { id: string; name: string; headcount: number; created_at: string };

function UnitsSection({ orgId }: { orgId: string | null }) {
  const qc = useQueryClient();
  const [newName, setNewName] = useState("");
  const [newHc, setNewHc] = useState<number>(10);

  const { data: units, isLoading } = useQuery({
    queryKey: ["units", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("units")
        .select("id, name, headcount, created_at")
        .eq("organization_id", orgId!)
        .order("name");
      if (error) throw error;
      return (data ?? []) as UnitRow[];
    },
  });

  const addUnit = useMutation({
    mutationFn: async () => {
      if (!orgId || !newName.trim()) return;
      const { error } = await supabase.from("units").insert({
        organization_id: orgId,
        name: newName.trim(),
        headcount: newHc,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNewName("");
      setNewHc(10);
      qc.invalidateQueries({ queryKey: ["units"] });
    },
  });

  const removeUnit = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("units").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["units"] }),
  });

  const totalHc = (units ?? []).reduce((s, u) => s + u.headcount, 0);

  if (!orgId) return null;

  return (
    <section className="mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <h2 className="font-display font-semibold text-foreground">Unidades (Recortes)</h2>
        </div>
        <span className="text-xs text-muted-foreground">
          {units?.length ?? 0} unidade(s) · {totalHc.toLocaleString("pt-BR")} colaboradores
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Cada unidade é um recorte para o heatmap e a análise por grupo. O k-anonimato (≥ 5
        respondentes) é preservado automaticamente por recorte.
      </p>

      {/* List */}
      {isLoading ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl border border-border bg-background"
            />
          ))}
        </div>
      ) : (units ?? []).length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nenhuma unidade cadastrada. Adicione abaixo para segmentar a coleta por grupo.
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-2xl border border-border bg-background">
          {(units ?? []).map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-foreground">{u.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {u.headcount.toLocaleString("pt-BR")} colaboradores
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (
                    confirm(
                      `Remover unidade "${u.name}"? Dados de risco vinculados serão mantidos, mas sem rótulo de unidade.`,
                    )
                  ) {
                    removeUnit.mutate(u.id);
                  }
                }}
                className="rounded-full border border-border p-1.5 text-muted-foreground transition hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                aria-label="Remover"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Add form */}
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[200px]">
          <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            Nome da unidade
          </span>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addUnit.mutate();
              }
            }}
            placeholder="Ex.: Matriz São Paulo, Filial Campinas…"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />
        </label>
        <label className="w-32">
          <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            Headcount
          </span>
          <input
            type="number"
            min={1}
            value={String(newHc)}
            onChange={(e) => setNewHc(Number(e.target.value) || 1)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
          />
        </label>
        <button
          type="button"
          onClick={() => addUnit.mutate()}
          disabled={!newName.trim() || addUnit.isPending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {addUnit.isPending ? "Adicionando…" : "Adicionar"}
        </button>
      </div>
      {addUnit.isError && (
        <p className="mt-2 text-xs text-destructive">{(addUnit.error as Error).message}</p>
      )}
    </section>
  );
}
