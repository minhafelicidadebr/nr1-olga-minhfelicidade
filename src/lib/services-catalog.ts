// ─────────────────────────────────────────────────────────────────────────────
// Catálogo canônico de serviços — fonte única para `/services`, propostas, etc.
// ─────────────────────────────────────────────────────────────────────────────
// Camada A: pode ser promovida antes do GO_FOR_COLLECTION.
// Camada B: somente após GO_FOR_COLLECTION e gates operacionais.
// Ref.: PLANO-KIRO-LANCAMENTO §3.
// ─────────────────────────────────────────────────────────────────────────────

export type ServiceLayer = "A" | "B";
export type ServiceStatus = "available" | "conditional";

export type Service = {
    id: string;
    code: string; // A1, A2, A3, B1, B2, B3, B4
    layer: ServiceLayer;
    status: ServiceStatus;
    title: string;
    subtitle: string;
    duration: string;
    description: string;
    deliverables: string[];
    prerequisites: string[];
    limitations: string[];
    investmentNote: string;
};

export const SERVICES: Service[] = [
    {
        id: "diagnostico-prontidao",
        code: "A1",
        layer: "A",
        status: "available",
        title: "Diagnóstico Executivo de Prontidão",
        subtitle: "Readiness & Governance",
        duration: "2–4 semanas",
        description:
            "Avaliação estruturada da maturidade organizacional frente à NR-1 psicossocial. " +
            "Mapeia gaps, riscos de implantação e entrega roteiro priorizado — sem coletar dados de trabalhadores.",
        deliverables: [
            "Mapa de maturidade NR-1 (6 eixos)",
            "Análise de gaps vs. ISO 45003 e Guia MTE 2026",
            "Mapa de stakeholders (owners, DPO, SST, jurídico)",
            "Riscos de implantação (técnicos, operacionais, regulatórios)",
            "Plano 30/60/90 dias com marcos e responsáveis",
            "Workshop executivo (apresentação + Q&A, até 2h)",
        ],
        prerequisites: [
            "Interlocutor executivo designado",
            "Organograma básico",
            "Disponibilidade de 2h/semana para entrevistas",
        ],
        limitations: [
            "Não coleta dados de trabalhadores",
            "Não produz laudo ou PGR",
            "Não afirma conformidade",
        ],
        investmentNote: "A partir de R$ 9.900 (até 200 colaboradores)",
    },
    {
        id: "sprint-governanca",
        code: "A2",
        layer: "A",
        status: "available",
        title: "Sprint de Governança e Implantação",
        subtitle: "Preparação da Avaliação Psicossocial",
        duration: "4–6 semanas",
        description:
            "Sprint intensivo para estruturar governança interna: RACI, políticas, arquitetura de dados, " +
            "plano de comunicação e readiness gate — usando dados documentais e sintéticos.",
        deliverables: [
            "Matriz RACI customizada (DPO, SST, gestores, jurídico)",
            "Política de governança de saúde mental no trabalho",
            "Arquitetura de dados (fluxo de coleta, armazenamento, acesso)",
            "Privacy readiness (checklist LGPD, bases legais)",
            "Plano de comunicação aos trabalhadores",
            "Readiness gate (critérios para abrir campanha real)",
            "Blueprint de implantação (staging → piloto → produção)",
        ],
        prerequisites: [
            "Diagnóstico de Prontidão concluído (ou equivalente)",
            "Sponsor executivo identificado",
        ],
        limitations: [
            "Não inclui coleta real de respostas",
            "Não produz campanha aberta",
            "Não emite claims de conformidade",
        ],
        investmentNote: "A partir de R$ 19.900 (até 200 colaboradores)",
    },
    {
        id: "buyer-trust",
        code: "A3",
        layer: "A",
        status: "available",
        title: "Buyer Trust & Procurement Pack",
        subtitle: "Evidence Pack para due diligence",
        duration: "1–2 semanas",
        description:
            "Pacote de evidências técnicas para procurement, jurídico e compliance: " +
            "arquitetura de dados, RLS, tenant isolation, privacidade, segurança e limitações.",
        deliverables: [
            "Arquitetura de dados documentada",
            "Matriz de segurança (RLS, tenant isolation)",
            "Documentação de privacidade e LGPD",
            "FAQ jurídico de segurança e fornecedores",
            "Evidence Pack estruturado",
        ],
        prerequisites: ["Interesse formalizado em contratação futura"],
        limitations: [
            "Não constitui certificação de segurança",
            "Não substitui auditoria independente",
        ],
        investmentNote: "A partir de R$ 7.900",
    },
    {
        id: "avaliacao-assistida",
        code: "B1",
        layer: "B",
        status: "conditional",
        title: "Avaliação Psicossocial Assistida",
        subtitle: "COPSOQ II + coleta + scoring + devolutiva",
        duration: "6–10 semanas",
        description:
            "Campanha real de coleta com instrumento aprovado, agregação protegida, scoring " +
            "por dimensão e devolutiva. Somente disponível após GO_FOR_COLLECTION.",
        deliverables: [
            "Comunicação aos trabalhadores",
            "Campanha de coleta com link e QR",
            "Agregação server-side com k-anonimato ≥5",
            "Relatório por dimensão (scoring)",
            "Devolutiva agregada",
            "Evidências de participação",
        ],
        prerequisites: [
            "Instrumento production_approved ou approved_for_pilot",
            "Licença/autorização verificada",
            "Sprint de Governança concluído",
            "Gate GO_FOR_COLLECTION aprovado",
        ],
        limitations: [
            "Depende de gates operacionais e científicos",
            "Score não é risco final (exige revisão humana)",
        ],
        investmentNote: "Sob proposta (após gate)",
    },
    {
        id: "integracao-gro",
        code: "B2",
        layer: "B",
        status: "conditional",
        title: "Integração GRO/PGR",
        subtitle: "AEP + revisão técnica + inventário + plano de ação",
        duration: "4–8 semanas",
        description:
            "Contextualização dos sinais pela AEP, revisão técnica humana, produção do inventário " +
            "de riscos e plano de ação com hierarquia de controles NR-1.",
        deliverables: [
            "Contextualização AEP (organização do trabalho)",
            "Revisão técnica com probabilidade e severidade",
            "Documento de critérios de tolerabilidade",
            "Inventário de riscos psicossociais",
            "Plano de ação com hierarquia NR-1",
            "Encaminhamento para AET quando aplicável",
        ],
        prerequisites: [
            "Avaliação Psicossocial Assistida concluída",
            "Profissional de SST/Psicólogo designado",
        ],
        limitations: [
            "Não substitui AET presencial",
            "Inventário requer assinatura de profissional habilitado",
        ],
        investmentNote: "Sob proposta",
    },
    {
        id: "transformacao-controles",
        code: "B3",
        layer: "B",
        status: "conditional",
        title: "Transformação e Controles",
        subtitle: "Implementação de medidas + eficácia",
        duration: "8–16 semanas",
        description:
            "Desenho, implementação e monitoramento das medidas de controle. Inclui acompanhamento " +
            "de eficácia e evidências para atualização do inventário.",
        deliverables: [
            "Desenho de medidas prioritárias",
            "Responsáveis e cronograma",
            "Acompanhamento de implementação",
            "Avaliação de eficácia",
            "Evidências documentadas",
        ],
        prerequisites: ["Plano de ação aprovado (B2)"],
        limitations: ["Eficácia declarada requer evidência comprovada"],
        investmentNote: "Sob proposta",
    },
    {
        id: "evolucao-reavaliacao",
        code: "B4",
        layer: "B",
        status: "conditional",
        title: "Evolução e Reavaliação",
        subtitle: "Ciclo PDCA + QBR + renovação",
        duration: "Contínuo (ciclos de 6–12 meses)",
        description:
            "Reavaliação periódica, comparação temporal, atualização de inventário, revisão do " +
            "plano de ação, QBR e renovação.",
        deliverables: [
            "Nova campanha de reavaliação",
            "Relatório comparativo temporal",
            "Atualização do inventário",
            "Revisão do plano de ação",
            "QBR (Quarterly Business Review)",
        ],
        prerequisites: ["Ao menos um ciclo B1–B3 completo"],
        limitations: ["Cada reavaliação requer novo gate de coleta"],
        investmentNote: "Sob proposta",
    },
];

export function getAvailableServices(): Service[] {
    return SERVICES.filter((s) => s.status === "available");
}

export function getConditionalServices(): Service[] {
    return SERVICES.filter((s) => s.status === "conditional");
}
