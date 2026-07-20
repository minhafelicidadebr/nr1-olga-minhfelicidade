import { getPlan, type PlanFeatures, type PlanLimits, type PlanCode } from "./plans";

// ─────────────────────────────────────────────────────────────────────────────
// Entitlements (Onda 4) — resolução fail-closed de direitos por assinatura.
// ─────────────────────────────────────────────────────────────────────────────
// Um direito só existe se a assinatura estiver em estado que o autorize
// (trial/active). Estados problemáticos (past_due/canceled/paused) travam os
// recursos. Ref.: PLANO §8.3 (entitlement) e §3.7.
// ─────────────────────────────────────────────────────────────────────────────

export const SUBSCRIPTION_STATUS = ["trial", "active", "past_due", "paused", "canceled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUS)[number];

export type Entitlements = {
  planCode: PlanCode;
  active: boolean;
  limits: PlanLimits;
  features: PlanFeatures;
  reason: string;
};

const LOCKED_LIMITS: PlanLimits = { maxActiveCycles: 0, maxHeadcount: 0, maxEstablishments: 0 };
const LOCKED_FEATURES: PlanFeatures = {
  documents: false,
  ai: false,
  benchmark: false,
  executiveDashboard: false,
  apiAccess: false,
};

/** Estados que autorizam uso pleno do plano. */
function statusAuthorizes(status: SubscriptionStatus): boolean {
  return status === "trial" || status === "active";
}

/**
 * Resolve os direitos efetivos. Fail-closed: qualquer estado não autorizado
 * (ou desconhecido) trava recursos e limites.
 */
export function resolveEntitlements(planCode: string, status: string): Entitlements {
  const plan = getPlan(planCode);
  const s = (SUBSCRIPTION_STATUS as readonly string[]).includes(status)
    ? (status as SubscriptionStatus)
    : "canceled"; // desconhecido = travado

  if (!statusAuthorizes(s)) {
    return {
      planCode: plan.code,
      active: false,
      limits: LOCKED_LIMITS,
      features: LOCKED_FEATURES,
      reason: `Assinatura em estado "${s}" — recursos bloqueados.`,
    };
  }
  return {
    planCode: plan.code,
    active: true,
    limits: plan.limits,
    features: plan.features,
    reason: "Assinatura ativa.",
  };
}

/** Verifica se um recurso está habilitado no entitlement. */
export function hasFeature(ent: Entitlements, feature: keyof PlanFeatures): boolean {
  return ent.active && ent.features[feature] === true;
}

/**
 * Verifica se uma nova unidade de uso cabe no limite. `current` é o uso atual;
 * retorna false (fail-closed) se o entitlement estiver inativo.
 */
export function withinLimit(ent: Entitlements, limit: keyof PlanLimits, current: number): boolean {
  if (!ent.active) return false;
  return current < ent.limits[limit];
}
