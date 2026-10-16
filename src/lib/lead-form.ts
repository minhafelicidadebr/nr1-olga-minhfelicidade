export const LEAD_SOURCES = ["services_page", "landing_institucional", "como_funciona"] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export type LeadInput = {
  email: string;
  organizationName: string;
  headcount: string;
  sector: string;
  consent: boolean;
  source: string;
};

export type ValidatedLead = {
  email: string;
  organizationName: string | null;
  headcount: number | null;
  sector: string | null;
  source: LeadSource;
};

export type LeadValidationError = {
  field: keyof LeadInput;
  message: string;
};

export function validateLeadInput(
  input: LeadInput,
): { ok: true; value: ValidatedLead } | { ok: false; error: LeadValidationError } {
  const email = input.email.trim();
  if (!email || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: { field: "email", message: "Informe um e-mail válido." } };
  }

  const organizationName = input.organizationName.trim();
  if (organizationName.length > 200) {
    return {
      ok: false,
      error: { field: "organizationName", message: "A organização deve ter até 200 caracteres." },
    };
  }

  const sector = input.sector.trim();
  if (sector.length > 120) {
    return {
      ok: false,
      error: { field: "sector", message: "O setor deve ter até 120 caracteres." },
    };
  }

  const rawHeadcount = input.headcount.trim();
  let headcount: number | null = null;
  if (rawHeadcount) {
    if (!/^\d+$/.test(rawHeadcount)) {
      return {
        ok: false,
        error: { field: "headcount", message: "Informe um número inteiro de 0 a 1.000.000." },
      };
    }
    const parsed = Number(rawHeadcount);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000) {
      return {
        ok: false,
        error: { field: "headcount", message: "Informe um número inteiro de 0 a 1.000.000." },
      };
    }
    headcount = parsed;
  }

  if (!input.consent) {
    return {
      ok: false,
      error: {
        field: "consent",
        message: "É necessário consentir com o uso dos dados para prosseguir.",
      },
    };
  }

  if (!LEAD_SOURCES.includes(input.source as LeadSource)) {
    return { ok: false, error: { field: "source", message: "Origem do formulário inválida." } };
  }

  return {
    ok: true,
    value: {
      email,
      organizationName: organizationName || null,
      headcount,
      sector: sector || null,
      source: input.source as LeadSource,
    },
  };
}
