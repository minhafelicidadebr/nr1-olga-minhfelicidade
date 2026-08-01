// ─────────────────────────────────────────────────────────────────────────────
// Ciclo de vida da organização — estados do funil comercial
// ─────────────────────────────────────────────────────────────────────────────
// Ref.: PLANO-KIRO-LANCAMENTO §5 (Arquitetura dos Estados · Organização).
// A transição é feita server-side. O frontend consulta e exibe; nunca transita
// diretamente (exceto criação de lead via formulário público).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Estados do funil comercial de uma organização.
 * Ordenados pela progressão natural. Cada estado tem seu predecessor válido.
 */
export const ORG_STATES = [
    "lead",
    "qualified",
    "proposal_issued",
    "contract_pending",
    "contracted",
    "payment_pending",
    "entitled",
    "workspace_provisioned",
    "onboarding",
    "operational",
    "suspended",
    "terminated",
] as const;

export type OrgState = (typeof ORG_STATES)[number];

/** Transições permitidas (from → to[]). */
const TRANSITIONS: Record<OrgState, OrgState[]> = {
    lead: ["qualified", "terminated"],
    qualified: ["proposal_issued", "terminated"],
    proposal_issued: ["contract_pending", "qualified", "terminated"],
    contract_pending: ["contracted", "proposal_issued", "terminated"],
    contracted: ["payment_pending", "terminated"],
    payment_pending: ["entitled", "contracted", "terminated"],
    entitled: ["workspace_provisioned"],
    workspace_provisioned: ["onboarding"],
    onboarding: ["operational"],
    operational: ["suspended", "terminated"],
    suspended: ["operational", "terminated"],
    terminated: [], // estado final
};

export function canTransition(from: OrgState, to: OrgState): boolean {
    return TRANSITIONS[from]?.includes(to) ?? false;
}

export function nextStates(current: OrgState): OrgState[] {
    return TRANSITIONS[current] ?? [];
}

/** Label humano para exibição no backoffice. */
const LABELS: Record<OrgState, string> = {
    lead: "Lead",
    qualified: "Qualificado",
    proposal_issued: "Proposta enviada",
    contract_pending: "Contrato pendente",
    contracted: "Contratado",
    payment_pending: "Pagamento pendente",
    entitled: "Entitled",
    workspace_provisioned: "Workspace provisionado",
    onboarding: "Onboarding",
    operational: "Operacional",
    suspended: "Suspenso",
    terminated: "Encerrado",
};

export function orgStateLabel(state: OrgState): string {
    return LABELS[state] ?? state;
}

/** Badge de cor para exibição. */
export function orgStateBadgeClass(state: OrgState): string {
    switch (state) {
        case "lead":
        case "qualified":
            return "bg-blue-100 text-blue-800";
        case "proposal_issued":
        case "contract_pending":
            return "bg-amber-100 text-amber-800";
        case "contracted":
        case "payment_pending":
            return "bg-purple-100 text-purple-800";
        case "entitled":
        case "workspace_provisioned":
        case "onboarding":
            return "bg-primary/10 text-primary";
        case "operational":
            return "bg-green-100 text-green-800";
        case "suspended":
            return "bg-orange-100 text-orange-800";
        case "terminated":
            return "bg-red-100 text-red-800";
        default:
            return "bg-muted text-muted-foreground";
    }
}
