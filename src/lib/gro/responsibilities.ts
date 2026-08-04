// ─────────────────────────────────────────────────────────────────────────────
// GRO — Responsabilidades e papéis
// ─────────────────────────────────────────────────────────────────────────────
// Ref.: PLANO-KIRO-LANCAMENTO §6 Onda 2 + NR-1 (participação e responsabilidades).
// ─────────────────────────────────────────────────────────────────────────────

export type GRORole =
    | "sponsor"
    | "gro_owner"
    | "sst"
    | "ergonomista"
    | "dpo"
    | "juridico"
    | "cipa"
    | "rh"
    | "metodologista"
    | "suporte";

export type GROResponsibility = {
    id?: string;
    role: GRORole;
    personName?: string;
    personEmail?: string;
    notes?: string;
    confirmedAt?: string;
};

export const GRO_ROLE_META: Record<
    GRORole,
    { label: string; description: string; required: boolean }
> = {
    sponsor: {
        label: "Sponsor executivo",
        description: "Alta administração que aprova e apoia o GRO formalmente.",
        required: true,
    },
    gro_owner: {
        label: "Responsável pelo GRO",
        description: "Coordena o processo de gestão de riscos psicossociais.",
        required: true,
    },
    sst: {
        label: "Profissional de SST",
        description: "Engenheiro/Técnico de Segurança ou Médico do Trabalho responsável.",
        required: true,
    },
    ergonomista: {
        label: "Ergonomista / AEP",
        description: "Responsável pela Avaliação Ergonômica Preliminar (NR-17).",
        required: false,
    },
    dpo: {
        label: "DPO / Privacidade",
        description: "Controlador de dados LGPD, Art. 5º VI.",
        required: true,
    },
    juridico: {
        label: "Jurídico",
        description: "Revisão de termos, contratos e conformidade regulatória.",
        required: false,
    },
    cipa: {
        label: "CIPA / Representação",
        description: "Representante dos trabalhadores para consulta e participação.",
        required: false,
    },
    rh: {
        label: "Recursos Humanos",
        description: "Apoio na comunicação interna, logística de campanha e dados de RH.",
        required: false,
    },
    metodologista: {
        label: "Metodologista",
        description: "Psicólogo ou especialista responsável pela análise técnica do instrumento.",
        required: false,
    },
    suporte: {
        label: "Ponto focal de suporte",
        description: "Atende dúvidas dos trabalhadores durante a campanha.",
        required: false,
    },
};

export const REQUIRED_ROLES = Object.entries(GRO_ROLE_META)
    .filter(([, meta]) => meta.required)
    .map(([role]) => role as GRORole);

/** Verifica se todas as responsabilidades obrigatórias estão confirmadas. */
export function isReadinessComplete(
    responsibilities: GROResponsibility[],
): { complete: boolean; missing: GRORole[] } {
    const confirmed = new Set(
        responsibilities
            .filter((r) => r.personName && r.personName.trim().length > 0)
            .map((r) => r.role),
    );
    const missing = REQUIRED_ROLES.filter((r) => !confirmed.has(r));
    return { complete: missing.length === 0, missing };
}
