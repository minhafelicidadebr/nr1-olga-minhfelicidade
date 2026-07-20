// ─────────────────────────────────────────────────────────────────────────────
// SaaS Control Plane — catálogo de planos (Onda 4)
// ─────────────────────────────────────────────────────────────────────────────
// Preços são ILUSTRATIVOS e o billing NÃO está ativo (flags.billing = false por
// padrão). O self-service de assinatura só é liberado após os gates da Onda 6.
// Ref.: PLANO §8 (Fundação SaaS) e §2.3 (self-service condicionado).
// ─────────────────────────────────────────────────────────────────────────────

export type PlanCode = "trial" | "essencial" | "profissional" | "enterprise";

export type PlanFeatures = {
  documents: boolean; // geração de documentos de apoio (rascunho)
  ai: boolean; // assistente Sra. EstratégIA
  benchmark: boolean; // benchmark setorial
  executiveDashboard: boolean; // dashboard executivo 180°
  apiAccess: boolean; // acesso a API (Onda 6)
};

export type PlanLimits = {
  maxActiveCycles: number;
  maxHeadcount: number;
  maxEstablishments: number;
};

export type Plan = {
  code: PlanCode;
  name: string;
  /** Preço mensal ilustrativo em centavos de BRL (0 = sem cobrança). */
  monthlyPriceCents: number;
  limits: PlanLimits;
  features: PlanFeatures;
  /** Rótulo de aviso quando o billing não está ativo. */
  note: string;
};

const NO_FEATURES: PlanFeatures = {
  documents: false,
  ai: false,
  benchmark: false,
  executiveDashboard: false,
  apiAccess: false,
};

const ILUSTRATIVO = "Preço ilustrativo; billing não ativo nesta etapa.";

export const PLANS: Record<PlanCode, Plan> = {
  trial: {
    code: "trial",
    name: "Trial (demo sintética)",
    monthlyPriceCents: 0,
    limits: { maxActiveCycles: 1, maxHeadcount: 50, maxEstablishments: 1 },
    features: { ...NO_FEATURES, documents: true, ai: true },
    note: "Uso restrito a demonstração com dados sintéticos.",
  },
  essencial: {
    code: "essencial",
    name: "Essencial",
    monthlyPriceCents: 49900,
    limits: { maxActiveCycles: 3, maxHeadcount: 200, maxEstablishments: 2 },
    features: { ...NO_FEATURES, documents: true, ai: true, benchmark: true },
    note: ILUSTRATIVO,
  },
  profissional: {
    code: "profissional",
    name: "Profissional",
    monthlyPriceCents: 129900,
    limits: { maxActiveCycles: 10, maxHeadcount: 1000, maxEstablishments: 10 },
    features: {
      documents: true,
      ai: true,
      benchmark: true,
      executiveDashboard: true,
      apiAccess: false,
    },
    note: ILUSTRATIVO,
  },
  enterprise: {
    code: "enterprise",
    name: "Enterprise",
    monthlyPriceCents: 0, // sob contrato
    limits: { maxActiveCycles: 1000, maxHeadcount: 100000, maxEstablishments: 1000 },
    features: {
      documents: true,
      ai: true,
      benchmark: true,
      executiveDashboard: true,
      apiAccess: true,
    },
    note: "Preço sob contrato; billing não ativo nesta etapa.",
  },
};

export function getPlan(code: string): Plan {
  return PLANS[(code as PlanCode) in PLANS ? (code as PlanCode) : "trial"];
}
