// ─────────────────────────────────────────────────────────────────────────────
// GO_FOR_COLLECTION gate — checklist formal antes de abrir campanha real
// ─────────────────────────────────────────────────────────────────────────────
// Ref.: PLANO-KIRO-LANCAMENTO §6 Onda 3 (Gate de coleta).
// A campanha somente pode ser aprovada quando TODOS os itens abaixo estiverem
// satisfeitos. A verificação é fail-closed: item não-comprovado = bloqueado.
// ─────────────────────────────────────────────────────────────────────────────

export type GateItemStatus = "pass" | "fail" | "not_evaluated";

export type GateItem = {
  id: string;
  category: "instrument" | "privacy" | "operational" | "governance" | "technical";
  label: string;
  description: string;
  status: GateItemStatus;
  evidence?: string;
  evaluatedAt?: string;
};

export type CollectionGateResult = {
  passed: boolean;
  items: GateItem[];
  passCount: number;
  failCount: number;
  notEvaluatedCount: number;
  evaluatedAt: string;
};

/** Os 18 itens do gate GO_FOR_COLLECTION (Plano §6 Onda 3). */
export const COLLECTION_GATE_ITEMS: Omit<GateItem, "status" | "evidence" | "evaluatedAt">[] = [
  // Instrumento
  {
    id: "G01",
    category: "instrument",
    label: "Instrumento production_approved ou approved_for_pilot",
    description: "Manifesto no Registry com status aprovado e approvals científicos suficientes.",
  },
  {
    id: "G02",
    category: "instrument",
    label: "Autorização/licença verificada",
    description: "Recibo jurídico do NRCWE ou Universidade de Aveiro confirmando uso autorizado.",
  },
  {
    id: "G03",
    category: "instrument",
    label: "Scoring aprovado com fixtures",
    description: "Golden tests passam contra os fixtures registrados no manifesto.",
  },
  {
    id: "G04",
    category: "instrument",
    label: "Revisão metodológica concluída",
    description: "Metodologista confirmou adequação do instrumento ao público-alvo.",
  },

  // Privacidade
  {
    id: "G05",
    category: "privacy",
    label: "Anti-correlação ativa",
    description: "Convite separado da resposta, nenhuma identidade na resposta.",
  },
  {
    id: "G06",
    category: "privacy",
    label: "K-anonimato ≥5 implementado",
    description: "Grupos com menos de 5 respondentes são suprimidos.",
  },
  {
    id: "G07",
    category: "privacy",
    label: "Rate limit e idempotência",
    description: "submit_response com rate limit e dedup por token.",
  },
  {
    id: "G08",
    category: "privacy",
    label: "Payload estrito (whitelist)",
    description: "Resposta aceita somente campos do schema, server-side.",
  },
  {
    id: "G09",
    category: "privacy",
    label: "Retenção e purge definidos",
    description: "Política de retenção documentada, purge automatizado ou manual comprovado.",
  },

  // Operacional
  {
    id: "G10",
    category: "operational",
    label: "Responsável técnico designado",
    description: "Profissional SST/Psicólogo identificado e confirmado.",
  },
  {
    id: "G11",
    category: "operational",
    label: "Plano de comunicação aprovado",
    description: "Comunicado aos trabalhadores revisado e pronto para divulgação.",
  },
  {
    id: "G12",
    category: "operational",
    label: "Suporte ao respondente",
    description: "Canal de dúvidas ativo durante a campanha.",
  },
  {
    id: "G13",
    category: "operational",
    label: "Plano de incidente (privacy)",
    description: "Procedimento documentado para incidente de privacidade.",
  },

  // Governança
  {
    id: "G14",
    category: "governance",
    label: "RLS e tenant isolation testados",
    description: "Teste cross-tenant confirma isolamento no banco.",
  },
  {
    id: "G15",
    category: "governance",
    label: "Staging comprovado",
    description: "Build + migrations + E2E rodaram em ambiente isolado.",
  },
  {
    id: "G16",
    category: "governance",
    label: "Backup/restore testado",
    description: "Restore de backup do banco validado em ambiente descartável.",
  },

  // Técnico
  {
    id: "G17",
    category: "technical",
    label: "Audit chain íntegra",
    description: "verifyAuditChain() retorna valid=true em produção.",
  },
  {
    id: "G18",
    category: "technical",
    label: "Decisão formal documentada",
    description: "Ata/registro de decisão GO assinado pelo sponsor.",
  },
];

/**
 * Avalia o gate de coleta com base nos itens já avaliados.
 * Itens sem evidência são tratados como `not_evaluated` (fail-closed).
 */
export function evaluateCollectionGate(
  evaluations: Partial<
    Record<string, { status: GateItemStatus; evidence?: string; evaluatedAt?: string }>
  >,
): CollectionGateResult {
  const items: GateItem[] = COLLECTION_GATE_ITEMS.map((template) => {
    const eval_ = evaluations[template.id];
    return {
      ...template,
      status: eval_?.status ?? "not_evaluated",
      evidence: eval_?.evidence,
      evaluatedAt: eval_?.evaluatedAt,
    };
  });

  const passCount = items.filter((i) => i.status === "pass").length;
  const failCount = items.filter((i) => i.status === "fail").length;
  const notEvaluatedCount = items.filter((i) => i.status === "not_evaluated").length;

  return {
    passed: passCount === items.length,
    items,
    passCount,
    failCount,
    notEvaluatedCount,
    evaluatedAt: new Date().toISOString(),
  };
}

/** Categorias para renderização agrupada. */
export const GATE_CATEGORIES = [
  { key: "instrument", label: "Instrumento e Ciência", icon: "🔬" },
  { key: "privacy", label: "Privacidade e Anti-correlação", icon: "🔒" },
  { key: "operational", label: "Operacional", icon: "⚙️" },
  { key: "governance", label: "Governança", icon: "🛡️" },
  { key: "technical", label: "Técnico", icon: "🔧" },
] as const;
