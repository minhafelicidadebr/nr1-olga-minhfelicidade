// Catálogo canônico da jornada comercial — única fonte pública de serviços.

export type ServiceCode = "A1" | "A2" | "A3" | "B1" | "B2" | "B3" | "B4";
export type AvailableCode = "A1" | "A2" | "A3";
export type ConditionalCode = Exclude<ServiceCode, AvailableCode>;
export type ServiceLayer = "A" | "B";
export type JourneyStage = "compreender" | "preparar" | "comprovar";
export type CatalogStatus = "defined" | "conditional";

export type ServiceBase = {
  id: string;
  code: ServiceCode;
  layer: ServiceLayer;
  catalogStatus: CatalogStatus;
  title: string;
  subtitle: string;
  description: string;
  outcome: string;
  selectionCue: string;
  deliverables: readonly string[];
  prerequisites: readonly string[];
  limitations: readonly string[];
};

export type AvailableService = ServiceBase & {
  code: AvailableCode;
  layer: "A";
  catalogStatus: "defined";
  stage: JourneyStage;
  duration: string;
  referenceInvestmentCents: number;
  maxCollaborators?: number;
  commercialNote: "assisted_lead";
};

export type ConditionalService = ServiceBase & {
  code: ConditionalCode;
  layer: "B";
  catalogStatus: "conditional";
  gateNote: string;
  dataBoundary: "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.";
  commercialStatus: "gated_no_public_offer";
};

export type Service = AvailableService | ConditionalService;

export type GatedServiceView = {
  code: ConditionalCode;
  title: string;
  description: string;
  gateNote: string;
  prerequisites: readonly string[];
  limitations: readonly string[];
  dataBoundary: ConditionalService["dataBoundary"];
  commercialStatus: ConditionalService["commercialStatus"];
};

export type InvestmentSummary = {
  codes: readonly AvailableCode[];
  totalCents: number;
  label: string;
  qualification: string;
};

export const SERVICE_CODES = ["A1", "A2", "A3", "B1", "B2", "B3", "B4"] as const;

const SUM_QUALIFICATION =
  "Soma de valores “a partir”, sujeita à confirmação de escopo; não é preço fechado, promoção, desconto, economia ou média de mercado.";

export const CATALOG = {
  A1: {
    id: "diagnostico-prontidao",
    code: "A1",
    layer: "A",
    catalogStatus: "defined",
    stage: "compreender",
    title: "Compreender",
    subtitle: "Diagnóstico Executivo de Prontidão",
    description:
      "Diagnóstico executivo para tornar visíveis o ponto de partida, as lacunas de governança e as dependências de implantação, sem coletar dados reais de trabalhadores.",
    outcome: "Mapa de prontidão e roteiro priorizado para a próxima decisão.",
    selectionCue: "Comece aqui quando a organização ainda precisa entender seu ponto de partida.",
    deliverables: [
      "Mapa executivo de prontidão e lacunas",
      "Mapa de responsáveis e partes interessadas",
      "Riscos e dependências de implantação",
      "Roteiro priorizado com marcos e responsáveis",
      "Síntese executiva para decisão",
    ],
    prerequisites: [
      "Interlocutor executivo designado",
      "Organograma ou visão equivalente da organização",
      "Disponibilidade para entrevistas e leitura documental",
    ],
    limitations: [
      "Não coleta dados reais de trabalhadores",
      "Não produz diagnóstico individual, laudo ou PGR",
      "Não afirma conformidade nem substitui avaliação profissional",
    ],
    duration: "2–4 semanas",
    referenceInvestmentCents: 990000,
    maxCollaborators: 200,
    commercialNote: "assisted_lead",
  },
  A2: {
    id: "sprint-governanca",
    code: "A2",
    layer: "A",
    catalogStatus: "defined",
    stage: "preparar",
    title: "Preparar",
    subtitle: "Sprint de Governança e Implantação",
    description:
      "Sprint assistido para organizar responsáveis, decisões, arquitetura documental e critérios de prontidão usando informações documentais e demonstração sintética.",
    outcome: "Governança, arquitetura e readiness gate organizados para a próxima decisão.",
    selectionCue:
      "Avance quando A1 ou evidência equivalente já tiver sido validada em qualificação assistida.",
    deliverables: [
      "Matriz de responsáveis e decisões",
      "Arquitetura documental e fluxo de acesso",
      "Checklist de privacidade e controles a validar",
      "Plano de comunicação e decisões pendentes",
      "Readiness gate com critérios explícitos",
    ],
    prerequisites: [
      "A1 concluído ou evidência equivalente validada em qualificação assistida",
      "Sponsor executivo identificado",
      "Disponibilidade dos responsáveis pelas decisões",
    ],
    limitations: [
      "Não inclui coleta real de respostas",
      "Não abre campanha nem habilita uso real",
      "Não emite claims de conformidade",
    ],
    duration: "4–6 semanas",
    referenceInvestmentCents: 1990000,
    maxCollaborators: 200,
    commercialNote: "assisted_lead",
  },
  A3: {
    id: "buyer-trust",
    code: "A3",
    layer: "A",
    catalogStatus: "defined",
    stage: "comprovar",
    title: "Comprovar",
    subtitle: "Buyer Trust & Procurement Pack",
    description:
      "Complemento documental para diligência de procurement, compras, jurídico e compliance, com evidências organizadas, controles descritos e limitações declaradas.",
    outcome: "Pacote de evidências organizado para apoiar uma diligência responsável.",
    selectionCue:
      "Adicione quando procurement, jurídico ou compliance precisarem avaliar a solução.",
    deliverables: [
      "Arquitetura e fluxos documentados",
      "Matriz de controles e limites conhecidos",
      "Documentação de privacidade e segurança disponível",
      "FAQ de diligência para áreas de controle",
      "Pacote de evidências com referências internas",
    ],
    prerequisites: [
      "Escopo de diligência formalizado",
      "Interlocutores de compras, jurídico ou compliance disponíveis",
    ],
    limitations: [
      "Não constitui certificação de segurança",
      "Não substitui auditoria independente ou parecer jurídico",
      "Não libera fases condicionadas nem coleta dados reais",
    ],
    duration: "1–2 semanas",
    referenceInvestmentCents: 790000,
    commercialNote: "assisted_lead",
  },
  B1: {
    id: "avaliacao-assistida",
    code: "B1",
    layer: "B",
    catalogStatus: "conditional",
    title: "Avaliação Psicossocial Assistida",
    subtitle: "Fase condicionada",
    description:
      "Continuidade condicionada para avaliação agregada, somente depois da documentação dos gates operacionais e científicos aplicáveis.",
    outcome: "Fase futura sujeita a liberação documentada.",
    selectionCue: "Não é uma oferta pública nesta etapa.",
    deliverables: [],
    prerequisites: [
      "Gate operacional e científico documentado",
      "Instrumento, licença e revisão humana verificados antes de qualquer uso",
      "Decisão formal de liberação",
    ],
    limitations: [
      "Não há preço, prazo ou contratação publicados",
      "Não há coleta real autorizada nesta jornada",
      "Qualquer futura operação dependerá de revisão humana e escopo aprovado",
    ],
    gateNote:
      "B1 permanece gated por requisitos operacionais e científicos. Não há preço nem CTA de contratação antes de uma liberação documentada.",
    dataBoundary:
      "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.",
    commercialStatus: "gated_no_public_offer",
  },
  B2: {
    id: "integracao-gro",
    code: "B2",
    layer: "B",
    catalogStatus: "conditional",
    title: "Integração de governança e riscos",
    subtitle: "Fase condicionada",
    description:
      "Continuidade futura para contextualização e revisão técnica, dependente dos gates anteriores e da definição de responsáveis habilitados.",
    outcome: "Fase futura sujeita a liberação documentada.",
    selectionCue: "Não é uma oferta pública nesta etapa.",
    deliverables: [],
    prerequisites: [
      "Gates operacionais e científicos anteriores concluídos",
      "Responsabilidade técnica definida fora da demonstração",
      "Decisão formal de liberação",
    ],
    limitations: [
      "Não há preço, prazo ou contratação publicados",
      "Não substitui avaliação ou assinatura profissional",
      "Não aceita dados reais nesta jornada pública",
    ],
    gateNote:
      "B2 depende de gates operacionais e científicos e não possui oferta comercial pública antes de liberação documentada.",
    dataBoundary:
      "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.",
    commercialStatus: "gated_no_public_offer",
  },
  B3: {
    id: "transformacao-controles",
    code: "B3",
    layer: "B",
    catalogStatus: "conditional",
    title: "Transformação e controles",
    subtitle: "Fase condicionada",
    description:
      "Possível continuidade para apoiar decisões de controle, somente após gates, escopo e responsabilidade operacional documentados.",
    outcome: "Fase futura sujeita a liberação documentada.",
    selectionCue: "Não é uma oferta pública nesta etapa.",
    deliverables: [],
    prerequisites: [
      "Decisões e gates anteriores documentados",
      "Escopo e responsáveis definidos",
      "Liberação operacional e científica vigente",
    ],
    limitations: [
      "Não há preço, prazo ou contratação publicados",
      "Não promete eficácia ou resultado",
      "Não aceita dados reais nesta jornada pública",
    ],
    gateNote:
      "B3 permanece condicionado a gates operacionais e científicos; não há preço ou CTA de contratação publicado.",
    dataBoundary:
      "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.",
    commercialStatus: "gated_no_public_offer",
  },
  B4: {
    id: "evolucao-reavaliacao",
    code: "B4",
    layer: "B",
    catalogStatus: "conditional",
    title: "Evolução e reavaliação",
    subtitle: "Fase condicionada",
    description:
      "Possível continuidade para reavaliação, dependente de gates, evidência operacional e escopo aprovado para cada ciclo.",
    outcome: "Fase futura sujeita a liberação documentada.",
    selectionCue: "Não é uma oferta pública nesta etapa.",
    deliverables: [],
    prerequisites: [
      "Ciclo anterior liberado e documentado",
      "Revisão operacional e científica vigente",
      "Nova decisão formal de escopo",
    ],
    limitations: [
      "Não há preço, prazo ou contratação publicados",
      "Não há renovação ou disponibilidade presumida",
      "Não aceita dados reais nesta jornada pública",
    ],
    gateNote:
      "B4 permanece condicionado a gates operacionais e científicos; não há preço ou CTA de contratação publicado.",
    dataBoundary:
      "Demonstração somente com dados sintéticos; não inserir dados reais de trabalhadores.",
    commercialStatus: "gated_no_public_offer",
  },
} satisfies Record<ServiceCode, Service>;

export const SERVICES_BY_CODE: Readonly<Record<ServiceCode, Service>> = CATALOG;
export const SERVICES: readonly Service[] = SERVICE_CODES.map((code) => CATALOG[code]);

export function getDefinedLayerAServices(): readonly AvailableService[] {
  return SERVICES.filter((service): service is AvailableService => service.layer === "A");
}

export function getConditionalServices(): readonly ConditionalService[] {
  return SERVICES.filter((service): service is ConditionalService => service.layer === "B");
}

export function findServiceByCode(code: string): Service | undefined {
  return SERVICE_CODES.includes(code as ServiceCode) ? CATALOG[code as ServiceCode] : undefined;
}

export function getServiceByCode(code: AvailableCode): AvailableService;
export function getServiceByCode(code: ServiceCode): Service;
export function getServiceByCode(code: ServiceCode): Service {
  const service = CATALOG[code];
  if (!service) throw new RangeError(`Código de serviço ausente no catálogo: ${code}`);
  return service;
}

export function formatReferenceInvestment(service: AvailableService): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
  }).format(service.referenceInvestmentCents / 100);
}

export function toGatedServiceView(service: ConditionalService): GatedServiceView {
  return {
    code: service.code,
    title: service.title,
    description: service.description,
    gateNote: service.gateNote,
    prerequisites: service.prerequisites,
    limitations: service.limitations,
    dataBoundary: service.dataBoundary,
    commercialStatus: service.commercialStatus,
  };
}

export function getJourneyInvestmentSummary(): readonly InvestmentSummary[] {
  const a1 = getServiceByCode("A1");
  const a2 = getServiceByCode("A2");
  const a3 = getServiceByCode("A3");

  return [
    {
      codes: ["A1", "A2"],
      totalCents: a1.referenceInvestmentCents + a2.referenceInvestmentCents,
      label: "A1 + A2",
      qualification: SUM_QUALIFICATION,
    },
    {
      codes: ["A1", "A2", "A3"],
      totalCents:
        a1.referenceInvestmentCents + a2.referenceInvestmentCents + a3.referenceInvestmentCents,
      label: "A1 + A2 + A3",
      qualification: SUM_QUALIFICATION,
    },
  ];
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}
