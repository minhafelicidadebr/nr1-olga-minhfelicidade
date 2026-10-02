import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, FileSignature, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, LoadingShimmer } from "@/components/ui/state";
import { listAuditEvents, verifyAuditChain } from "@/lib/audit.functions";

export const Route = createFileRoute("/_authenticated/audit")({ component: AuditPage });

type AuditEvent = {
  id: string;
  event_type: string;
  entity: string;
  created_at: string;
  hash: string;
};

type LineageRow = {
  signal_id: string;
  cycle_id: string;
  dimension_label: string;
  review_id: string | null;
  review_status: string | null;
  action_id: string | null;
  action_status: string | null;
  evidence_id: string | null;
  evidence_hash: string | null;
  effectiveness_review_id: string | null;
  effectiveness_result: string | null;
  reassessment_id: string | null;
};

function AuditPage() {
  const fetchAudit = useServerFn(listAuditEvents);
  const verifyChain = useServerFn(verifyAuditChain);
  const events = useQuery({
    queryKey: ["audit-events", "viewer"],
    queryFn: () => fetchAudit({ data: { limit: 100 } }),
    staleTime: 60_000,
  });
  const integrity = useQuery({
    queryKey: ["audit-verify", "viewer"],
    queryFn: () => verifyChain({ data: {} as never }),
    staleTime: 300_000,
  });
  const lineage = useQuery({
    queryKey: ["gro-evidence-lineage", "viewer"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gro_evidence_lineage")
        .select(
          "signal_id,cycle_id,dimension_label,review_id,review_status,action_id,action_status,evidence_id,evidence_hash,effectiveness_review_id,effectiveness_result,reassessment_id",
        )
        .order("cycle_id", { ascending: false })
        .limit(100);
      if (error) throw error;
      // View columns are all nullable in generated types; signal_id/cycle_id/dimension_label
      // come from NOT NULL psychosocial_signals columns (FROM s LEFT JOIN ...).
      return (data ?? []) as LineageRow[];
    },
    staleTime: 60_000,
  });

  const total = integrity.data?.total ?? 0;
  const broken = integrity.data?.broken ?? 0;
  const chainOk = total > 0 && broken === 0;

  return (
    <div className="px-6 py-10 sm:px-10">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Governança · evidência verificável
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Auditoria e linhagem</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Consulte a trilha de eventos e a cadeia sinal → revisão humana → ação → evidência →
          eficácia. Este painel nunca expõe respostas individuais.
        </p>
      </header>
      <IntegrityCard
        total={total}
        broken={broken}
        ok={chainOk}
        onVerify={() => integrity.refetch()}
        verifying={integrity.isFetching}
      />
      <section className="mt-8 grid gap-6 xl:grid-cols-2">
        <AuditEvents events={events.data ?? []} loading={events.isLoading} />
        <Lineage rows={lineage.data ?? []} loading={lineage.isLoading} />
      </section>
      {(events.error || lineage.error || integrity.error) && (
        <p className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          Não foi possível carregar toda a evidência. Atualize e tente novamente; nenhum dado foi
          alterado.
        </p>
      )}
    </div>
  );
}
function IntegrityCard({
  total,
  broken,
  ok,
  verifying,
  onVerify,
}: {
  total: number;
  broken: number;
  ok: boolean;
  verifying: boolean;
  onVerify: () => void;
}) {
  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {ok ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-muted-foreground" />
          )}
          <div>
            <h2 className="font-display font-semibold">Integridade da hash-chain</h2>
            <p className="text-xs text-muted-foreground">
              {total === 0
                ? "Nenhum evento registrado"
                : ok
                  ? `${total} eventos íntegros`
                  : `${broken} elos quebrados de ${total}`}
            </p>
          </div>
        </div>
        <button
          onClick={onVerify}
          disabled={verifying}
          className="rounded-full border border-border px-4 py-2 text-xs font-semibold disabled:opacity-50"
        >
          {verifying ? "Verificando…" : "Reverificar cadeia"}
        </button>
      </div>
    </section>
  );
}

function AuditEvents({ events, loading }: { events: AuditEvent[]; loading: boolean }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <h2 className="font-display text-lg font-semibold">Eventos auditados</h2>
      {loading ? (
        <LoadingShimmer rows={5} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Nenhum evento auditado"
          body="Eventos de mudanças críticas aparecerão aqui."
        />
      ) : (
        <ol className="mt-4 space-y-2">
          {events.map((event) => (
            <li key={event.id} className="rounded-xl bg-surface-1 px-3 py-2 text-xs">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-foreground">
                  {event.event_type} <span className="text-muted-foreground">· {event.entity}</span>
                </p>
                <time className="shrink-0 text-muted-foreground">
                  {new Date(event.created_at).toLocaleString("pt-BR")}
                </time>
              </div>
              <p
                className="mt-1 truncate font-mono text-[10px] text-muted-foreground"
                title={event.hash}
              >
                hash {event.hash}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Lineage({ rows, loading }: { rows: LineageRow[]; loading: boolean }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <h2 className="font-display text-lg font-semibold">Linhagem operacional</h2>
      {loading ? (
        <LoadingShimmer rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="Nenhuma linhagem disponível"
          body="A linhagem surgirá quando houver sinal congelado e fluxo operacional."
        />
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li
              key={row.signal_id}
              className="rounded-xl border border-border bg-background p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold">{row.dimension_label}</p>
                <span className="text-muted-foreground">ciclo {row.cycle_id.slice(0, 8)}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-muted-foreground sm:grid-cols-4">
                <span>revisão: {row.review_status ?? "—"}</span>
                <span>ação: {row.action_status ?? "—"}</span>
                <span>evidência: {row.evidence_id ? "anexada" : "—"}</span>
                <span>eficácia: {row.effectiveness_result ?? "—"}</span>
              </div>
              {row.evidence_hash && (
                <p className="mt-2 truncate font-mono text-[10px] text-muted-foreground">
                  artefato {row.evidence_hash}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
