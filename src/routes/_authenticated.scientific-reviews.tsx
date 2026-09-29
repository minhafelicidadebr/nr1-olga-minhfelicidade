// SCIENTIFIC_REVIEW_LINKS (SRL-1) — platform-admin backoffice.
// Authorization is enforced by the database (platform-admin check inside
// each RPC); this page only shows/hides UI. Never promotes the instrument
// or activates a pilot as a side effect of registering an approval.
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Check, Copy, ShieldAlert, X } from "lucide-react";
import { amIPlatformAdmin } from "@/lib/leads.functions";
import {
  createScientificReviewInvite,
  listScientificReviewState,
  registerScientificReviewSubmission,
  revokeScientificReviewInvite,
  type ScientificReviewState,
} from "@/lib/scientific-review-links.functions";
import {
  useInstrumentPromotionEligibility,
  INSTRUMENT_BLOCKER_LABEL,
} from "@/lib/pilot-runtime-state";
import {
  COPSOQ2_BR_SHORT_REVIEW_PACKET,
  humanizeReleaseHash,
} from "@/lib/instruments/copsoq2-br-review-packet";
import {
  getMethodologicalRationaleState,
  registerMethodologicalRationale,
  listLicenseDecisionHistory,
  recordLicenseDecision,
  type LicenseDecisionStatus,
} from "@/lib/scientific-governance.functions";

export const Route = createFileRoute("/_authenticated/scientific-reviews")({
  component: ScientificReviewsPage,
});

const QUALIFICATION_LABELS: Record<string, string> = {
  occupational_health_researcher: "Pesquisador(a) em saúde ocupacional",
  psychometrics_specialist: "Especialista em psicometria",
  licensed_psychologist: "Psicólogo(a)",
  other_scientific_qualification: "Outra qualificação científica",
};

const DECISION_LABELS: Record<string, string> = {
  approved: "Aprovado",
  request_changes: "Solicitou ajustes",
  rejected: "Não aprovado",
};

const REVIEW_CHECKLIST_LABELS = [
  { key: "structure_40_23", label: "Estrutura 40/23 fundamentada" },
  { key: "items_match_version", label: "Itens correspondem à versão apresentada" },
  { key: "item_dimension_mapping", label: "Item → dimensão adequado" },
  { key: "scale_coding", label: "Escalas/codificação coerentes" },
  { key: "interpretation_limits", label: "Limites de interpretação adequados" },
  { key: "no_automatic_gro_conversion", label: "Ausência de conversão automática em GRO adequada" },
] as const;

const CHECK_VALUE_LABELS: Record<string, string> = {
  adequate: "Adequado",
  needs_adjustment: "Requer ajuste",
  not_adequate: "Não adequado",
};

function humanStatus(row: ScientificReviewState): string {
  if (row.registered_approval_id) return "Aprovado e registrado";
  if (row.revoked_at) return "Revogado";
  if (row.decision === "rejected") return "Não aprovado";
  if (row.decision === "request_changes") return "Solicitou ajustes";
  if (row.submitted_at) return "Enviado";
  if (new Date(row.expires_at) < new Date()) return "Expirado";
  return "Aguardando revisão";
}

function ScientificReviewsPage() {
  const qc = useQueryClient();
  const amAdminFn = useServerFn(amIPlatformAdmin);
  const { data: adminCheck, isLoading: checkingAdmin } = useQuery({
    queryKey: ["platform-admin"],
    queryFn: () => amAdminFn(),
  });
  const isAdmin = adminCheck?.isAdmin === true;

  const instrumentVersionId = COPSOQ2_BR_SHORT_REVIEW_PACKET.instrumentVersionId;
  const releaseHash = COPSOQ2_BR_SHORT_REVIEW_PACKET.releaseHash;
  const eligibility = useInstrumentPromotionEligibility(isAdmin ? instrumentVersionId : null);

  const listFn = useServerFn(listScientificReviewState);
  const { data: rows, isLoading: loadingRows } = useQuery({
    queryKey: ["scientific-review-state", instrumentVersionId],
    queryFn: () => listFn({ data: { instrumentVersionId } }),
    enabled: isAdmin,
  });

  const approvedCount = rows?.filter((r) => r.registered_approval_id !== null).length ?? 0;

  // ── GOVERNANÇA DO INSTRUMENTO — rationale metodológico + licença ─────────
  const rationaleStateFn = useServerFn(getMethodologicalRationaleState);
  const { data: rationaleState, isLoading: loadingRationale } = useQuery({
    queryKey: ["methodological-rationale-state", instrumentVersionId],
    queryFn: () => rationaleStateFn({ data: { instrumentVersionId } }),
    enabled: isAdmin,
  });

  const licenseHistoryFn = useServerFn(listLicenseDecisionHistory);
  const { data: licenseHistory, isLoading: loadingLicense } = useQuery({
    queryKey: ["license-decision-history", instrumentVersionId],
    queryFn: () => licenseHistoryFn({ data: { instrumentVersionId } }),
    enabled: isAdmin,
  });
  const currentLicense = licenseHistory?.find((d) => !d.superseded_at) ?? null;

  const registerRationaleFn = useServerFn(registerMethodologicalRationale);
  const registerRationale = useMutation({
    mutationFn: (input: { version: string; reference: string }) =>
      registerRationaleFn({
        data: {
          instrumentVersionId,
          version: input.version,
          reference: input.reference,
          expectedReleaseHash: releaseHash,
          confirm: true,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["methodological-rationale-state", instrumentVersionId] });
      qc.invalidateQueries({ queryKey: ["instrument-promotion-eligibility", instrumentVersionId] });
    },
  });

  const recordLicenseFn = useServerFn(recordLicenseDecision);
  const recordLicense = useMutation({
    mutationFn: (input: {
      status: LicenseDecisionStatus;
      evidenceReference?: string;
      notes?: string;
    }) =>
      recordLicenseFn({
        data: {
          instrumentVersionId,
          status: input.status,
          evidenceReference: input.evidenceReference,
          notes: input.notes,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["license-decision-history", instrumentVersionId] });
      qc.invalidateQueries({ queryKey: ["instrument-promotion-eligibility", instrumentVersionId] });
    },
  });

  const [showCreate, setShowCreate] = useState(false);
  const [justCreatedLink, setJustCreatedLink] = useState<string | null>(null);

  const createFn = useServerFn(createScientificReviewInvite);
  const create = useMutation({
    mutationFn: (input: {
      reviewerNameHint?: string;
      reviewerAffiliationHint?: string;
      expiresInDays: number;
    }) => createFn({ data: { instrumentVersionId, ...input } }),
    onSuccess: (result) => {
      const url = `${window.location.origin}/scientific-review/${result.raw_token}`;
      setJustCreatedLink(url);
      setShowCreate(false);
      qc.invalidateQueries({ queryKey: ["scientific-review-state", instrumentVersionId] });
    },
  });

  const revokeFn = useServerFn(revokeScientificReviewInvite);
  const revoke = useMutation({
    mutationFn: (inviteId: string) => revokeFn({ data: { inviteId } }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["scientific-review-state", instrumentVersionId] }),
  });

  const registerFn = useServerFn(registerScientificReviewSubmission);
  const register = useMutation({
    mutationFn: (submissionId: string) => registerFn({ data: { submissionId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scientific-review-state", instrumentVersionId] });
      qc.invalidateQueries({
        queryKey: ["instrument-promotion-eligibility", instrumentVersionId],
      });
    },
  });

  if (checkingAdmin) {
    return <div className="p-8 text-sm text-muted-foreground">Verificando permissões…</div>;
  }
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <h1 className="font-display text-xl font-semibold text-foreground">Acesso restrito</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Esta área é exclusiva de administradores da plataforma.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          Backoffice · plataforma
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Revisões científicas
        </h1>
      </header>

      <section className="mt-6">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Governança do instrumento
        </h2>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          <RationaleCard
            state={rationaleState ?? null}
            isLoading={loadingRationale}
            releaseHash={releaseHash}
            onRegister={(input) => registerRationale.mutate(input)}
            isPending={registerRationale.isPending}
            error={(registerRationale.error as Error | null)?.message ?? null}
          />
          <LicenseCard
            currentLicense={currentLicense}
            isLoading={loadingLicense}
            onRecord={(input) => recordLicense.mutate(input)}
            isPending={recordLicense.isPending}
            error={(recordLicense.error as Error | null)?.message ?? null}
          />
          <ReviewsSummaryCard approvedCount={approvedCount} />
        </div>

        {eligibility.data && (
          <div className="mt-4 rounded-xl border border-dashed border-border p-3">
            {eligibility.data.eligible ? (
              <p className="text-sm font-medium text-success">Pronto para gate de promoção</p>
            ) : (
              <div className="text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">Pendências para elegibilidade:</p>
                <ul className="mt-1 space-y-1">
                  {eligibility.data.blockers.map((code) => (
                    <li key={code}>
                      • {INSTRUMENT_BLOCKER_LABEL[code].reason} Responsável:{" "}
                      {INSTRUMENT_BLOCKER_LABEL[code].resolver}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              {COPSOQ2_BR_SHORT_REVIEW_PACKET.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {COPSOQ2_BR_SHORT_REVIEW_PACKET.questionCount} questões ·{" "}
              {COPSOQ2_BR_SHORT_REVIEW_PACKET.dimensionCount} dimensões · versão{" "}
              {COPSOQ2_BR_SHORT_REVIEW_PACKET.version}
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            Aprovações registradas: {approvedCount} de 2
          </span>
        </div>

        <div className="mt-4">
          {!showCreate ? (
            <button
              onClick={() => {
                setShowCreate(true);
                setJustCreatedLink(null);
              }}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Criar convite de revisão
            </button>
          ) : (
            <CreateInvitePanel
              onCreate={(input) => create.mutate(input)}
              isPending={create.isPending}
              error={(create.error as Error | null)?.message ?? null}
              onCancel={() => setShowCreate(false)}
            />
          )}
        </div>

        {justCreatedLink && (
          <div className="mt-4 rounded-xl border border-primary/40 bg-primary/5 p-4">
            <p className="text-sm font-semibold text-foreground">Link de revisão criado</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-background px-2 py-1.5 text-xs">
                {justCreatedLink}
              </code>
              <button
                onClick={() => navigator.clipboard.writeText(justCreatedLink)}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden /> Copiar link
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Por segurança, este token não será exibido novamente.
            </p>
          </div>
        )}
      </section>

      <section className="mt-6">
        {loadingRows && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {rows && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum convite criado ainda.</p>
        )}
        {rows && rows.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Revisor</th>
                  <th className="px-4 py-3">Instituição</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expira em</th>
                  <th className="px-4 py-3">Hash</th>
                  <th className="px-4 py-3">Decisão</th>
                  <th className="px-4 py-3">Governança</th>
                  <th className="px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <ReviewRow
                    key={row.invite_id}
                    row={row}
                    onRevoke={() => revoke.mutate(row.invite_id)}
                    onRegister={() => register.mutate(row.submission_id!)}
                    revokePending={revoke.isPending}
                    registerPending={register.isPending}
                    registerError={(register.error as Error | null)?.message ?? null}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function CreateInvitePanel({
  onCreate,
  isPending,
  error,
  onCancel,
}: {
  onCreate: (input: {
    reviewerNameHint?: string;
    reviewerAffiliationHint?: string;
    expiresInDays: number;
  }) => void;
  isPending: boolean;
  error: string | null;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [expiresInDays, setExpiresInDays] = useState(14);

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border bg-secondary/30 p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs">
          Nome do revisor (opcional)
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
        <label className="text-xs">
          Instituição (opcional)
          <input
            value={affiliation}
            onChange={(e) => setAffiliation(e.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
        <label className="text-xs">
          Validade (dias)
          <input
            type="number"
            min={1}
            max={30}
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
          />
        </label>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <button
          onClick={() =>
            onCreate({
              reviewerNameHint: name.trim() || undefined,
              reviewerAffiliationHint: affiliation.trim() || undefined,
              expiresInDays,
            })
          }
          disabled={isPending}
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {isPending ? "Criando…" : "Criar convite"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function ReviewRow({
  row,
  onRevoke,
  onRegister,
  revokePending,
  registerPending,
  registerError,
}: {
  row: ScientificReviewState;
  onRevoke: () => void;
  onRegister: () => void;
  revokePending: boolean;
  registerPending: boolean;
  registerError: string | null;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const hashMatches = row.current_release_hash === row.invite_release_hash;
  const canRevoke = !row.submitted_at && !row.revoked_at;
  const canRegister = row.decision === "approved" && !row.registered_approval_id && hashMatches;

  return (
    <tr className="hover:bg-muted/30 align-top">
      <td className="px-4 py-3 font-medium text-foreground">
        {row.reviewer_external_name ?? row.reviewer_name_hint ?? "—"}
      </td>
      <td className="px-4 py-3">
        {row.reviewer_external_affiliation ?? row.reviewer_affiliation_hint ?? "—"}
      </td>
      <td className="px-4 py-3">{humanStatus(row)}</td>
      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
        {new Date(row.expires_at).toLocaleDateString("pt-BR")}
      </td>
      <td className="px-4 py-3">
        {hashMatches ? (
          <span className="inline-flex items-center gap-1 text-xs text-success">
            <Check className="h-3.5 w-3.5" aria-hidden /> atual
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-destructive">
            <X className="h-3.5 w-3.5" aria-hidden /> desatualizado
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        {row.decision ? DECISION_LABELS[row.decision] : "—"}
        {row.reviewer_qualification_category && (
          <p className="text-[11px] text-muted-foreground">
            {QUALIFICATION_LABELS[row.reviewer_qualification_category]}
          </p>
        )}
      </td>
      <td className="px-4 py-3">
        {row.registered_approval_id ? (
          <span className="text-xs text-success">Registrado</span>
        ) : (
          <span className="text-xs text-muted-foreground">Não registrado</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col items-start gap-2">
          {canRevoke && (
            <button
              onClick={onRevoke}
              disabled={revokePending}
              className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Revogar
            </button>
          )}
          {canRegister && !confirmOpen && (
            <button
              onClick={() => setConfirmOpen(true)}
              className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
            >
              Registrar aprovação científica
            </button>
          )}
          {canRegister && confirmOpen && (
            <div className="w-96 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="flex items-center gap-1 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Confirmar registro
              </p>
              <p className="mt-1">
                Você está registrando esta decisão como evidência científica oficial para esta
                versão do instrumento.
              </p>

              <p className="mt-3 font-semibold">Checklist científico (6 critérios)</p>
              <dl className="mt-1 space-y-0.5">
                {REVIEW_CHECKLIST_LABELS.map(({ key, label }) => (
                  <div key={key} className="flex justify-between gap-2">
                    <span>{label}</span>
                    <span className="font-medium">
                      {row.review_checks?.[key]
                        ? (CHECK_VALUE_LABELS[row.review_checks[key]] ?? row.review_checks[key])
                        : "—"}
                    </span>
                  </div>
                ))}
              </dl>

              <dl className="mt-3 space-y-0.5">
                <div>Decisão: {row.decision ? DECISION_LABELS[row.decision] : "—"}</div>
                {row.justification && <div>Justificativa: {row.justification}</div>}
                <div>Revisor: {row.reviewer_external_name}</div>
                <div>Afiliação: {row.reviewer_external_affiliation}</div>
                <div>
                  Qualificação:{" "}
                  {row.reviewer_qualification_category
                    ? QUALIFICATION_LABELS[row.reviewer_qualification_category]
                    : "—"}
                </div>
                <div>Referência de qualificação: {row.qualification_evidence_reference}</div>
                <div>
                  Confirmação de vinculação:{" "}
                  {row.attestation_confirmed ? `Sim — ${row.attestation_name}` : "Não"}
                </div>
                <div className="font-mono">Hash: {row.invite_release_hash}</div>
              </dl>
              {registerError && <p className="mt-2 text-destructive">{registerError}</p>}
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => {
                    onRegister();
                    setConfirmOpen(false);
                  }}
                  disabled={registerPending}
                  className="rounded-full bg-primary px-3 py-1 font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Confirmar registro
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-full border border-border px-3 py-1 font-semibold"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

// ── GOVERNANÇA DO INSTRUMENTO — cards ───────────────────────────────────────
// Read-only state is always sourced from the server (getMethodologicalRationaleState
// / listLicenseDecisionHistory), never only from the mutation's own response —
// a page reload must show the same persisted state.

const LICENSE_STATUS_LABELS: Record<LicenseDecisionStatus, string> = {
  PENDING: "Pendente",
  PERMITTED: "Permitida",
  RESTRICTED: "Restrita",
  NOT_PERMITTED: "Não permitida",
};

function RationaleCard({
  state,
  isLoading,
  releaseHash,
  onRegister,
  isPending,
  error,
}: {
  state: {
    governance_document_id: string | null;
    version: string | null;
    status: string | null;
    reference: string | null;
    effective_at: string | null;
    release_hash: string | null;
  } | null;
  isLoading: boolean;
  releaseHash: string;
  onRegister: (input: { version: string; reference: string }) => void;
  isPending: boolean;
  error: string | null;
}) {
  const [showForm, setShowForm] = useState(false);
  const [version, setVersion] = useState("");
  const [reference, setReference] = useState("");
  const hasRationale = !!state?.governance_document_id && state.status === "published";

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <h3 className="font-display text-sm font-semibold text-foreground">Rationale metodológico</h3>
      {isLoading ? (
        <p className="mt-2 text-xs text-muted-foreground">Carregando…</p>
      ) : hasRationale ? (
        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
          <div>
            Status: <span className="font-medium text-success">Publicado</span>
          </div>
          <div>Versão: {state?.version}</div>
          <div>Hash: {humanizeReleaseHash(state?.release_hash ?? releaseHash)}</div>
          <div className="truncate">Referência: {state?.reference}</div>
        </dl>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          Status: <span className="font-medium text-destructive">Não registrado</span>
        </p>
      )}

      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="mt-3 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          Registrar rationale metodológico
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded-xl border border-dashed border-border bg-secondary/30 p-3">
          <label className="block text-xs">
            Versão
            <input
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
            />
          </label>
          <label className="block text-xs">
            Referência
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
              placeholder="evidence://..."
            />
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={() => {
                onRegister({ version: version.trim(), reference: reference.trim() });
                setShowForm(false);
              }}
              disabled={isPending || !version.trim() || !reference.trim()}
              className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {isPending ? "Registrando…" : "Confirmar"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full border border-border px-3 py-1 text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LicenseCard({
  currentLicense,
  isLoading,
  onRecord,
  isPending,
  error,
}: {
  currentLicense: {
    id: string;
    status: LicenseDecisionStatus;
    evidence_reference: string | null;
    notes: string | null;
    decision_at: string;
  } | null;
  isLoading: boolean;
  onRecord: (input: {
    status: LicenseDecisionStatus;
    evidenceReference?: string;
    notes?: string;
  }) => void;
  isPending: boolean;
  error: string | null;
}) {
  const [showForm, setShowForm] = useState(false);
  // PERMITTED must never be pre-selected — the default is the neutral,
  // information-gathering status.
  const [status, setStatus] = useState<LicenseDecisionStatus>("PENDING");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [notes, setNotes] = useState("");
  const requiresEvidence = status !== "PENDING";

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <h3 className="font-display text-sm font-semibold text-foreground">Licença / autorização</h3>
      {isLoading ? (
        <p className="mt-2 text-xs text-muted-foreground">Carregando…</p>
      ) : currentLicense ? (
        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
          <div>
            Status atual:{" "}
            <span className="font-medium text-foreground">
              {LICENSE_STATUS_LABELS[currentLicense.status]}
            </span>
          </div>
          <div className="truncate">Evidência: {currentLicense.evidence_reference ?? "—"}</div>
          {currentLicense.notes && <div className="truncate">Notas: {currentLicense.notes}</div>}
        </dl>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Nenhuma decisão registrada ainda.</p>
      )}

      {!showForm ? (
        <button
          onClick={() => setShowForm(true)}
          className="mt-3 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          Registrar decisão de licença
        </button>
      ) : (
        <div className="mt-3 space-y-2 rounded-xl border border-dashed border-border bg-secondary/30 p-3">
          <label className="block text-xs">
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LicenseDecisionStatus)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
            >
              <option value="PENDING">Pendente</option>
              <option value="PERMITTED">Permitida</option>
              <option value="RESTRICTED">Restrita</option>
              <option value="NOT_PERMITTED">Não permitida</option>
            </select>
          </label>
          <label className="block text-xs">
            Evidência {requiresEvidence && <span className="text-destructive">*</span>}
            <input
              value={evidenceReference}
              onChange={(e) => setEvidenceReference(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
              placeholder="evidence://..."
            />
          </label>
          <label className="block text-xs">
            Notas (opcional)
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
            />
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={() => {
                onRecord({
                  status,
                  evidenceReference: evidenceReference.trim() || undefined,
                  notes: notes.trim() || undefined,
                });
                setShowForm(false);
              }}
              disabled={isPending || (requiresEvidence && !evidenceReference.trim())}
              className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {isPending ? "Registrando…" : "Confirmar"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full border border-border px-3 py-1 text-xs font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReviewsSummaryCard({ approvedCount }: { approvedCount: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
      <h3 className="font-display text-sm font-semibold text-foreground">Revisões científicas</h3>
      <p className="mt-2 text-xs text-muted-foreground">
        Aprovações registradas:{" "}
        <span className="font-medium text-foreground">{approvedCount} de 2</span>
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Gerencie convites e registre aprovações na seção abaixo.
      </p>
    </div>
  );
}
