import { PLANS } from "./plans";

/** A proposal simulation only: never used for billing or entitlement decisions. */
export const PROPOSED_ANNUAL_DISCOUNT = 0.15;
export type ServicePlanCode = "essencial" | "profissional" | "enterprise";
export type PricingPeriod = "monthly" | "annual";

export function simulatePlanPrice(code: ServicePlanCode, period: PricingPeriod) {
  const monthly = PLANS[code].monthlyPriceCents;
  const annual = Math.round(monthly * 12 * (1 - PROPOSED_ANNUAL_DISCOUNT));
  return {
    monthlyEquivalentCents: period === "annual" ? Math.round(annual / 12) : monthly,
    annualTotalCents: annual,
    annualSavingsCents: monthly * 12 - annual,
  };
}

export function formatBRL(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export const SERVICE_PLAN_STORIES = [
  { code: "essencial", cue: "Para estruturar o primeiro ciclo", result: "Organize o começo. Preserve a continuidade.", description: "Uma base de documentos e assistência por IA para apoiar a preparação da sua operação." },
  { code: "profissional", cue: "Para coordenar uma operação ampliada", result: "Conecte a operação à decisão executiva.", description: "Mais capacidade por ciclo e visão executiva para organizações com múltiplas unidades." },
  { code: "enterprise", cue: "Para dimensionar operações complexas", result: "Alinhe escala, escopo e governança.", description: "Uma proposta dimensionada ao porte, à estrutura e aos requisitos da organização." },
] as const;