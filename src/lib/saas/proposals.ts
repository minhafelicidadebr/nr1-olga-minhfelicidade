// ─────────────────────────────────────────────────────────────────────────────
// Propostas comerciais — modelo versionado
// ─────────────────────────────────────────────────────────────────────────────
// Ref.: PLANO-KIRO-LANCAMENTO §6 Onda 1 (Contrato e cobrança).
// A proposta é um artefato versionado vinculado a um lead ou organização.
// Enquanto não houver e-sign integrado, serve como registro de intenção.
// ─────────────────────────────────────────────────────────────────────────────

import type { Service } from "../services-catalog";

export type ProposalStatus = "draft" | "sent" | "accepted" | "declined" | "expired";

export type ProposalLineItem = {
    serviceId: string;
    serviceCode: string;
    title: string;
    investmentCents: number;
    note?: string;
};

export type Proposal = {
    id: string;
    version: number;
    /** Lead ou organização vinculada. */
    leadId?: string;
    organizationId?: string;
    /** Dados do cliente. */
    clientName: string;
    clientEmail: string;
    clientOrg: string;
    clientHeadcount?: number;
    clientSector?: string;
    /** Itens da proposta. */
    items: ProposalLineItem[];
    /** Valor total em centavos BRL. */
    totalCents: number;
    /** Condições de pagamento. */
    paymentTerms: string;
    /** Validade em dias. */
    validityDays: number;
    /** Status. */
    status: ProposalStatus;
    /** Datas. */
    createdAt: string;
    sentAt?: string;
    acceptedAt?: string;
    /** Referência contratual após aceite. */
    contractRef?: string;
};

/** Cria um item de proposta a partir de um serviço do catálogo. */
export function serviceToLineItem(
    service: Service,
    investmentCents: number,
    note?: string,
): ProposalLineItem {
    return {
        serviceId: service.id,
        serviceCode: service.code,
        title: service.title,
        investmentCents,
        note,
    };
}

/** Calcula o total de uma proposta. */
export function proposalTotal(items: ProposalLineItem[]): number {
    return items.reduce((sum, i) => sum + i.investmentCents, 0);
}

/** Formata valor em centavos para BRL. */
export function formatBRL(cents: number): string {
    if (cents === 0) return "Sob consulta";
    return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: 0,
    }).format(cents / 100);
}
