// Propostas comerciais — modelo interno versionado.
// Valores de referência de serviços assistidos vêm do catálogo canônico.

import type { AvailableService } from "../services-catalog";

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
  leadId?: string;
  organizationId?: string;
  clientName: string;
  clientEmail: string;
  clientOrg: string;
  clientHeadcount?: number;
  clientSector?: string;
  items: ProposalLineItem[];
  totalCents: number;
  paymentTerms: string;
  validityDays: number;
  status: ProposalStatus;
  createdAt: string;
  sentAt?: string;
  acceptedAt?: string;
  contractRef?: string;
};

/** Cria um item interno usando o valor de referência do catálogo. */
export function serviceToLineItem(service: AvailableService, note?: string): ProposalLineItem {
  return {
    serviceId: service.id,
    serviceCode: service.code,
    title: service.title,
    investmentCents: service.referenceInvestmentCents,
    note,
  };
}

export function proposalTotal(items: ProposalLineItem[]): number {
  return items.reduce((sum, item) => sum + item.investmentCents, 0);
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}
