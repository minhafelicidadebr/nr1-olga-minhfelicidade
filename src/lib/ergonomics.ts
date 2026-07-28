// ─────────────────────────────────────────────────────────────────────────────
// Ergonomia AEP/AET — checklist NR-17 (Onda 15)
// ─────────────────────────────────────────────────────────────────────────────
// Fecha o gap conhecido do Índice de Maturidade NR-1: o eixo "Ergonomia AEP/AET"
// estava com valor fixo (20) porque não havia dado de origem. Este módulo
// oferece uma autoavaliação estruturada baseada na NR-17 (Ergonomia) e no
// Guia MTE 2026, cujo resultado alimenta o eixo de forma data-driven.
//
// IMPORTANTE — escopo e limitações:
// - Isto é uma AUTOAVALIAÇÃO de prontidão documental/organizacional, NÃO uma
//   Análise Ergonômica do Trabalho (AET) nem uma Avaliação Ergonômica
//   Preliminar (AEP). AEP/AET exigem profissional habilitado e observação
//   direta do posto de trabalho.
// - O score indica maturidade de gestão ergonômica, não conformidade.
// - Ref.: NR-17 (Portaria MTP 423/2021), Guia MTE 2026, ISO 45003 §6.1.2.
// ─────────────────────────────────────────────────────────────────────────────

/** Prefixo reservado usado em `org_controls.custom_label` para persistir itens. */
export const NR17_PREFIX = "NR17:";

/** Peso relativo do item dentro do eixo. */
export type ErgoWeight = 1 | 2 | 3;

export type ErgoItem = {
  key: string;
  label: string;
  help: string;
  /** Blocos da NR-17 / Guia MTE. */
  block: "aep" | "aet" | "organizacao" | "mobiliario" | "ambiente" | "gestao";
  weight: ErgoWeight;
};

export const ERGO_BLOCKS: Record<ErgoItem["block"], { label: string; hint: string }> = {
  aep: {
    label: "Avaliação Ergonômica Preliminar (AEP)",
    hint: "NR-17 item 17.3.2 — identificação inicial de riscos",
  },
  aet: {
    label: "Análise Ergonômica do Trabalho (AET)",
    hint: "NR-17 item 17.3.3 — aprofundamento quando a AEP indica",
  },
  organizacao: {
    label: "Organização do trabalho",
    hint: "NR-17 item 17.6 — ritmo, pausas, metas",
  },
  mobiliario: {
    label: "Mobiliário e equipamentos",
    hint: "NR-17 itens 17.4 e 17.5 — posto de trabalho",
  },
  ambiente: {
    label: "Condições ambientais",
    hint: "NR-17 item 17.8 — ruído, temperatura, iluminação",
  },
  gestao: {
    label: "Gestão e integração",
    hint: "Integração ao PGR e ao plano de ação",
  },
};

/**
 * Catálogo de itens da autoavaliação. Ordenado por bloco.
 * Pesos: 3 = requisito estruturante, 2 = importante, 1 = complementar.
 */
export const ERGO_ITEMS: ErgoItem[] = [
  // AEP — estruturante
  {
    key: "aep_realizada",
    label: "AEP realizada e documentada",
    help: "Avaliação Ergonômica Preliminar concluída para os postos de trabalho, com registro escrito.",
    block: "aep",
    weight: 3,
  },
  {
    key: "aep_profissional",
    label: "AEP conduzida por profissional habilitado",
    help: "Responsável técnico identificado (ergonomista, engenheiro ou médico do trabalho).",
    block: "aep",
    weight: 2,
  },
  {
    key: "aep_cobertura",
    label: "AEP cobre todos os setores/funções",
    help: "Nenhum grupo de trabalhadores ficou fora do escopo da avaliação.",
    block: "aep",
    weight: 2,
  },
  // AET
  {
    key: "aet_criterio",
    label: "Critério de disparo da AET definido",
    help: "Está documentado quando uma AEP obriga o aprofundamento em AET (NR-17 17.3.3).",
    block: "aet",
    weight: 3,
  },
  {
    key: "aet_realizada",
    label: "AET realizada onde indicada",
    help: "Onde a AEP apontou necessidade, a Análise Ergonômica do Trabalho foi executada.",
    block: "aet",
    weight: 2,
  },
  // Organização do trabalho
  {
    key: "org_pausas",
    label: "Pausas e alternância de postura previstas",
    help: "Regime de pausas formalizado para atividades repetitivas ou com sobrecarga postural.",
    block: "organizacao",
    weight: 2,
  },
  {
    key: "org_ritmo",
    label: "Ritmo e metas compatíveis com a capacidade",
    help: "Metas de produção revisadas considerando carga física e cognitiva.",
    block: "organizacao",
    weight: 2,
  },
  {
    key: "org_jornada",
    label: "Jornada e escalas avaliadas ergonomicamente",
    help: "Turnos, horas extras e trabalho noturno considerados na avaliação de risco.",
    block: "organizacao",
    weight: 1,
  },
  // Mobiliário
  {
    key: "mob_posto",
    label: "Postos de trabalho adequados e ajustáveis",
    help: "Mesa, cadeira e apoios atendendo NR-17 itens 17.4/17.5.",
    block: "mobiliario",
    weight: 2,
  },
  {
    key: "mob_equipamento",
    label: "Equipamentos e ferramentas adequados",
    help: "Ferramentas dimensionadas para reduzir esforço e vibração.",
    block: "mobiliario",
    weight: 1,
  },
  // Ambiente
  {
    key: "amb_iluminacao",
    label: "Iluminação avaliada e adequada",
    help: "Níveis de iluminância medidos conforme NBR ISO/CIE 8995-1.",
    block: "ambiente",
    weight: 1,
  },
  {
    key: "amb_ruido_temp",
    label: "Ruído e temperatura dentro do conforto",
    help: "Condições térmicas e acústicas avaliadas para as atividades desempenhadas.",
    block: "ambiente",
    weight: 1,
  },
  // Gestão
  {
    key: "gestao_pgr",
    label: "Achados ergonômicos integrados ao PGR",
    help: "Riscos ergonômicos constam do inventário de riscos e do plano de ação.",
    block: "gestao",
    weight: 3,
  },
  {
    key: "gestao_participacao",
    label: "Participação dos trabalhadores na avaliação",
    help: "Trabalhadores e CIPA(A) foram consultados durante a AEP/AET.",
    block: "gestao",
    weight: 2,
  },
  {
    key: "gestao_revisao",
    label: "Revisão periódica programada",
    help: "Reavaliação definida (mínimo anual ou a cada mudança relevante).",
    block: "gestao",
    weight: 2,
  },
];

/** Soma total dos pesos do catálogo — denominador do score. */
export const ERGO_MAX_WEIGHT = ERGO_ITEMS.reduce((s, i) => s + i.weight, 0);

export type ErgoScore = {
  /** 0–100, ponderado por peso dos itens marcados. */
  score: number;
  checkedCount: number;
  totalCount: number;
  checkedWeight: number;
  maxWeight: number;
  /** Itens estruturantes (peso 3) ainda não atendidos. */
  criticalGaps: ErgoItem[];
  /** Score por bloco, para visualização. */
  byBlock: Array<{
    block: ErgoItem["block"];
    label: string;
    checked: number;
    total: number;
    score: number;
  }>;
};

/**
 * Calcula o score do eixo Ergonomia a partir das chaves marcadas.
 * Puro e determinístico. Chaves desconhecidas são ignoradas.
 */
export function scoreErgonomics(checkedKeys: Iterable<string>): ErgoScore {
  const checked = new Set(checkedKeys);
  const known = ERGO_ITEMS.filter((i) => checked.has(i.key));
  const checkedWeight = known.reduce((s, i) => s + i.weight, 0);
  const score = ERGO_MAX_WEIGHT === 0 ? 0 : Math.round((checkedWeight / ERGO_MAX_WEIGHT) * 100);

  const criticalGaps = ERGO_ITEMS.filter((i) => i.weight === 3 && !checked.has(i.key));

  const blocks = Object.keys(ERGO_BLOCKS) as ErgoItem["block"][];
  const byBlock = blocks.map((block) => {
    const items = ERGO_ITEMS.filter((i) => i.block === block);
    const done = items.filter((i) => checked.has(i.key));
    const maxW = items.reduce((s, i) => s + i.weight, 0);
    const doneW = done.reduce((s, i) => s + i.weight, 0);
    return {
      block,
      label: ERGO_BLOCKS[block].label,
      checked: done.length,
      total: items.length,
      score: maxW === 0 ? 0 : Math.round((doneW / maxW) * 100),
    };
  });

  return {
    score,
    checkedCount: known.length,
    totalCount: ERGO_ITEMS.length,
    checkedWeight,
    maxWeight: ERGO_MAX_WEIGHT,
    criticalGaps,
    byBlock,
  };
}

/** Converte um `custom_label` de org_controls na chave do item, ou null. */
export function parseErgoLabel(customLabel: string | null | undefined): string | null {
  if (!customLabel) return null;
  if (!customLabel.startsWith(NR17_PREFIX)) return null;
  const key = customLabel.slice(NR17_PREFIX.length).trim();
  return ERGO_ITEMS.some((i) => i.key === key) ? key : null;
}

/** Monta o `custom_label` a persistir para uma chave de item. */
export function toErgoLabel(key: string): string {
  return `${NR17_PREFIX}${key}`;
}

/** Rótulo qualitativo do nível de maturidade ergonômica. */
export function ergoLevelLabel(score: number): string {
  if (score >= 85) return "Consolidada";
  if (score >= 68) return "Gerenciada";
  if (score >= 50) return "Estruturada";
  if (score >= 30) return "Emergente";
  return "Inicial";
}
