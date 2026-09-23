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

export function usePilotRuntimeState(cycleId: string | undefined) {
  return useQuery({
    queryKey: ["pilot-runtime-state", cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)("get_pilot_runtime_state", {
        _cycle_id: cycleId,
      });
      if (error) throw error;
      const row = (data ?? [])[0] as PilotRuntimeState | undefined;
      return row ?? null;
    },
    staleTime: 30_000,
  });
}
