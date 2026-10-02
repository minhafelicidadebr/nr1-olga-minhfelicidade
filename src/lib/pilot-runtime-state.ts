// ─────────────────────────────────────────────────────────────────────────────
// Pilot runtime state — single source of truth for the frontend
// ─────────────────────────────────────────────────────────────────────────────
// Runtime state is DERIVED server-side by public.get_pilot_runtime_state(uuid)
// (migration 20260924100000). This module only maps that derived state to
// display copy — it never re-derives the state machine independently. Every
// page (banner, cockpit, pilot-activation, retention) must go through
// usePilotRuntimeState() below so there is exactly one place that decides
// what a state or blocker means to a human.
// ─────────────────────────────────────────────────────────────────────────────

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const PILOT_RUNTIME_STATES = [
  "DEMO_SYNTHETIC",
  "PILOT_PREPARATION",
  "PILOT_REQUESTED",
  "PILOT_APPROVED",
  "PILOT_READY",
  "PILOT_ACTIVE",
  "PILOT_REVOKED",
  "PILOT_CLOSED",
] as const;
export type PilotRuntimeStateName = (typeof PILOT_RUNTIME_STATES)[number];

export const BLOCKING_REASON_CODES = [
  "RETENTION_POLICY_REQUIRED",
  "INSTRUMENT_NOT_PRODUCTION_APPROVED",
  "INSTRUMENT_NOT_REAL_WORKER_APPROVED",
  "DPO_APPROVAL_REQUIRED",
  "ACTIVATION_REQUIRED",
  "CYCLE_NOT_OPEN",
] as const;
export type BlockingReasonCode = (typeof BLOCKING_REASON_CODES)[number];

export type PilotRuntimeState = {
  organization_id: string;
  cycle_id: string;
  cycle_status: string;
  data_classification: string;
  instrument_version_id: string | null;
  instrument_status: string | null;
  usage_scope: string | null;
  activation_status: string | null;
  retention_policy_present: boolean;
  response_count: number;
  k_threshold_reached: boolean;
  risk_engine: boolean;
  runtime_state: PilotRuntimeStateName;
  blocking_reasons: BlockingReasonCode[];
};

/** Mensagem de banner por estado. Nunca remove a mensagem de segurança. */
export const RUNTIME_STATE_BANNER: Record<
  PilotRuntimeStateName,
  { label: string; message: string; tone: "demo" | "preparing" | "active" | "closed" }
> = {
  DEMO_SYNTHETIC: {
    label: "DEMO SINTÉTICA",
    message:
      "Ambiente de demonstração com dados sintéticos. Não insira dados reais de trabalhadores.",
    tone: "demo",
  },
  PILOT_PREPARATION: {
    label: "PILOTO REAL — PREPARAÇÃO",
    message: "A coleta de trabalhadores permanece bloqueada.",
    tone: "preparing",
  },
  PILOT_REQUESTED: {
    label: "PILOTO REAL — PREPARAÇÃO",
    message: "A coleta de trabalhadores permanece bloqueada.",
    tone: "preparing",
  },
  PILOT_APPROVED: {
    label: "PILOTO REAL — PREPARAÇÃO",
    message: "A coleta de trabalhadores permanece bloqueada.",
    tone: "preparing",
  },
  PILOT_READY: {
    label: "PILOTO REAL — PREPARAÇÃO",
    message: "A coleta de trabalhadores permanece bloqueada.",
    tone: "preparing",
  },
  PILOT_ACTIVE: {
    label: "PILOTO REAL CONTROLADO",
    message:
      "Coleta habilitada exclusivamente para este ciclo, sob consentimento, privacidade, retenção e governança definidos.",
    tone: "active",
  },
  PILOT_REVOKED: {
    label: "COLETA ENCERRADA",
    message: "Este ciclo não aceita novas respostas.",
    tone: "closed",
  },
  PILOT_CLOSED: {
    label: "COLETA ENCERRADA",
    message: "Este ciclo não aceita novas respostas.",
    tone: "closed",
  },
};

/** Rótulo curto em português para exibição de estado (cockpit, listas). */
export const RUNTIME_STATE_LABEL: Record<PilotRuntimeStateName, string> = {
  DEMO_SYNTHETIC: "Demonstração sintética",
  PILOT_PREPARATION: "Preparação",
  PILOT_REQUESTED: "Solicitado",
  PILOT_APPROVED: "Aprovado (pendências)",
  PILOT_READY: "Pronto para ativar",
  PILOT_ACTIVE: "Ativo",
  PILOT_REVOKED: "Revogado",
  PILOT_CLOSED: "Encerrado",
};

/** Mapa de motivo de bloqueio -> explicação acionável em português. */
export const BLOCKING_REASON_LABEL: Record<BlockingReasonCode, string> = {
  RETENTION_POLICY_REQUIRED: "Anexe uma política de retenção ao contrato de ativação.",
  INSTRUMENT_NOT_PRODUCTION_APPROVED:
    "O instrumento ainda não está aprovado para produção (production_approved).",
  INSTRUMENT_NOT_REAL_WORKER_APPROVED:
    "O instrumento ainda não está aprovado para uso com trabalhadores reais.",
  DPO_APPROVAL_REQUIRED: "Aguardando aprovação de um usuário com papel DPO.",
  ACTIVATION_REQUIRED: "A ativação explícita ainda não foi executada; a coleta está bloqueada.",
  CYCLE_NOT_OPEN: "O ciclo não está aberto (draft/open) para coleta.",
};

export type ReadinessItemStatus = "READY" | "PENDING" | "BLOCKED" | "NOT_CONFIGURED";

export type ReadinessItem = {
  key: string;
  label: string;
  status: ReadinessItemStatus;
};

/**
 * Deriva a checklist visual de prontidão a partir do MESMO estado retornado
 * por get_pilot_runtime_state. Nunca inventa conclusão no frontend — cada
 * item aqui é uma leitura direta de um campo já persistido/derivado no banco.
 */
export function deriveReadinessChecklist(state: PilotRuntimeState): ReadinessItem[] {
  const hasActivation = state.activation_status !== null;
  return [
    { key: "organization", label: "Organização", status: "READY" },
    { key: "cycle", label: "Ciclo", status: state.cycle_status === "open" ? "READY" : "PENDING" },
    {
      key: "instrument",
      label: "Instrumento",
      status:
        state.instrument_status === "production_approved" &&
        state.usage_scope === "real_worker_approved"
          ? "READY"
          : state.instrument_version_id
            ? "PENDING"
            : "NOT_CONFIGURED",
    },
    {
      key: "retention",
      label: "Política de retenção",
      status: state.retention_policy_present ? "READY" : "NOT_CONFIGURED",
    },
    {
      key: "consent",
      label: "Consentimento",
      status: hasActivation ? "READY" : "NOT_CONFIGURED",
    },
    {
      key: "privacy",
      label: "Aviso de privacidade",
      status: hasActivation ? "READY" : "NOT_CONFIGURED",
    },
    {
      key: "approval",
      label: "Aprovação DPO",
      status:
        state.activation_status === "approved" || state.activation_status === "activated"
          ? "READY"
          : state.activation_status === "requested"
            ? "PENDING"
            : "NOT_CONFIGURED",
    },
  ];
}

/** Uma única ação contextual — nunca várias CTAs competindo. */
export function nextBestAction(state: PilotRuntimeState): string {
  switch (state.runtime_state) {
    case "DEMO_SYNTHETIC":
      return "Nenhuma ação de piloto real pendente neste ciclo sintético.";
    case "PILOT_PREPARATION":
      return "Solicite o contrato de ativação do piloto.";
    case "PILOT_REQUESTED":
      return "Aguardando aprovação DPO.";
    case "PILOT_APPROVED":
      if (!state.retention_policy_present) return "Configure uma política de retenção.";
      if (state.instrument_status !== "production_approved")
        return "Conclua a aprovação de produção do instrumento.";
      if (state.usage_scope !== "real_worker_approved")
        return "Conclua a aprovação para uso com trabalhador real do instrumento.";
      return "Revise as pendências restantes.";
    case "PILOT_READY":
      return "Piloto pronto para ativação — aguardando autorização humana explícita.";
    case "PILOT_ACTIVE":
      return "Coleta ativa. Nenhuma ação de preparação pendente.";
    case "PILOT_REVOKED":
    case "PILOT_CLOSED":
      return "Ciclo encerrado para coleta real.";
    default:
      return "—";
  }
}

export function usePilotRuntimeState(cycleId: string | undefined) {
  return useQuery({
    queryKey: ["pilot-runtime-state", cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_pilot_runtime_state", {
        // Non-null: `enabled: !!cycleId` guarantees queryFn only runs with an id.
        _cycle_id: cycleId!,
      });
      if (error) throw error;
      // Generated RETURNS TABLE row is all non-null `string`; PilotRuntimeState
      // is more accurate (nullable instrument/activation columns, literal unions).
      const row = (data ?? [])[0] as PilotRuntimeState | undefined;
      return row ?? null;
    },
    staleTime: 30_000,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Instrument scientific/methodological/licensing eligibility
// ─────────────────────────────────────────────────────────────────────────────
// Read-only mirror of public.is_instrument_promotion_eligible(uuid) (migration
// 20260928100000). This never re-derives eligibility — it only labels the
// exact blocker codes the database already returns, in Portuguese, with who
// resolves each one. GRANT EXECUTE is authenticated (not platform-admin-only)
// because eligibility is safe to read; only the write RPCs
// (record_scientific_approval / record_license_decision /
// promote_instrument_governance) are platform-admin-gated server-side.
// ─────────────────────────────────────────────────────────────────────────────

export const INSTRUMENT_BLOCKER_CODES = [
  "INSTRUMENT_VERSION_NOT_FOUND",
  "RELEASE_HASH_MISMATCH",
  "INSUFFICIENT_SCIENTIFIC_APPROVALS",
  "STALE_SCIENTIFIC_APPROVALS",
  "METHODOLOGICAL_RATIONALE_REQUIRED",
  "LICENSE_DECISION_REQUIRED",
  "LICENSE_NOT_PERMITTED",
] as const;
export type InstrumentBlockerCode = (typeof INSTRUMENT_BLOCKER_CODES)[number];

export type InstrumentEligibility = {
  eligible: boolean;
  blockers: InstrumentBlockerCode[];
};

/** Motivo de bloqueio de governança científica -> explicação + quem resolve. */
export const INSTRUMENT_BLOCKER_LABEL: Record<
  InstrumentBlockerCode,
  { reason: string; resolver: string }
> = {
  INSTRUMENT_VERSION_NOT_FOUND: {
    reason: "A versão do instrumento vinculada ao ciclo não foi encontrada.",
    resolver: "Equipe de engenharia/plataforma.",
  },
  RELEASE_HASH_MISMATCH: {
    reason: "O instrumento não tem um hash de origem autoritativo registrado.",
    resolver: "Equipe de engenharia/plataforma.",
  },
  INSUFFICIENT_SCIENTIFIC_APPROVALS: {
    reason: "Faltam pelo menos 2 aprovações científicas independentes para a versão atual.",
    resolver: "Revisores científicos independentes (plataforma).",
  },
  STALE_SCIENTIFIC_APPROVALS: {
    reason:
      "Existem aprovações científicas registradas, mas vinculadas a uma versão anterior do instrumento.",
    resolver:
      "Revisores científicos independentes (plataforma) — novas aprovações para a versão atual.",
  },
  METHODOLOGICAL_RATIONALE_REQUIRED: {
    reason: "Falta a justificativa metodológica publicada para esta versão do instrumento.",
    resolver: "Responsável científico da plataforma.",
  },
  LICENSE_DECISION_REQUIRED: {
    reason: "Ainda não há decisão de licenciamento registrada para este instrumento.",
    resolver: "Responsável jurídico/licenciamento da plataforma.",
  },
  LICENSE_NOT_PERMITTED: {
    reason: "A decisão de licenciamento registrada não permite uso (restrita ou não permitida).",
    resolver: "Responsável jurídico/licenciamento da plataforma.",
  },
};

export function useInstrumentPromotionEligibility(instrumentVersionId: string | null) {
  return useQuery({
    queryKey: ["instrument-promotion-eligibility", instrumentVersionId],
    enabled: !!instrumentVersionId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_instrument_promotion_eligible", {
        // Non-null: `enabled: !!instrumentVersionId` guarantees queryFn only runs with an id.
        _instrument_version_id: instrumentVersionId!,
      });
      if (error) throw error;
      // Generated row types `blockers` as `string[]`; narrow to the known blocker codes.
      const row = (data ?? [])[0] as InstrumentEligibility | undefined;
      return row ?? null;
    },
    staleTime: 30_000,
  });
}
