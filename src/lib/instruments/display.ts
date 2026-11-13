// ─────────────────────────────────────────────────────────────────────────────
// Display do instrumento — rótulos derivados do Registry (fonte única)
// ─────────────────────────────────────────────────────────────────────────────
// O ciclo diferencia três coisas que não podem ser misturadas na interface:
//   1. especificação nominal de um manifesto versionado;
//   2. formulário que o ciclo está vinculado a renderizar;
//   3. a amostra sintética de 16 itens usada pelo caminho demo/teste.
// Nenhuma duração é estimada aqui sem fonte metodológica versionada.
// ─────────────────────────────────────────────────────────────────────────────

import { DEMO_INSTRUMENT } from "./demo-instrument";
import { getInstrument, listInstruments } from "./registry";
import type { InstrumentManifest, InstrumentStatus } from "./types";
import { COPSOQ2_BR_SHORT_VERSION_ID as COPSOQ2_BR_SHORT_CANONICAL_VERSION_ID } from "./copsoq2-br-short";

/** Valores do enum `cycle_instrument` no banco. */
export const CYCLE_INSTRUMENTS = [
  "copsoq_short",
  "copsoq_medium",
  "copsoq_long",
  "copsoq_iii_brasil",
  "srq20",
] as const;
export type CycleInstrument = (typeof CYCLE_INSTRUMENTS)[number];

/**
 * Mapeamento enum do banco → `code` do manifesto no Registry.
 * `null` significa que ainda não existe manifesto registrado para a opção.
 */
const CODE_BY_ENUM: Record<CycleInstrument, string | null> = {
  copsoq_short: "copsoq2_curto_pt_v1",
  copsoq_medium: "copsoq2_medio_pt_v1",
  copsoq_long: null,
  copsoq_iii_brasil: null,
  srq20: null, // SRQ-20 é instrumento separado, fora do Registry (ADR-0003 §3)
};

/** Rótulo humano da opção do enum. */
const NAME_BY_ENUM: Record<CycleInstrument, string> = {
  copsoq_short: "COPSOQ II — Curto",
  copsoq_medium: "COPSOQ II — Médio",
  copsoq_long: "COPSOQ II — Longo",
  copsoq_iii_brasil: "COPSOQ III — Brasil",
  srq20: "SRQ-20 · OMS",
};

/** Formulário que será efetivamente renderizado pelo ciclo. */
export type RenderedInstrumentForm = "governed_manifest" | "synthetic_16_item_sample" | "srq20";

/** Itens de SRQ-20 vêm da lista versionada em `src/lib/srq20.ts`. */
const SRQ20_ITEM_COUNT = 20;

export type InstrumentDisplay = {
  value: CycleInstrument;
  /** Nome da opção conforme o enum do ciclo. */
  label: string;
  /** Status da versão nominal no Registry, ou null quando não há manifesto. */
  status: InstrumentStatus | null;
  /** Especificação nominal do manifesto correspondente ao enum. */
  nominalItemCount: number | null;
  nominalDimensionCount: number | null;
  nominalManifestName: string | null;
  /** Itens que o formulário efetivamente renderiza ao abrir este ciclo. */
  effectiveItemCount: number;
  /** Dimensões do formulário efetivamente renderizado. */
  effectiveDimensionCount: number;
  /** Nome do manifesto/formulário que será de fato renderizado. */
  effectiveManifestName: string;
  /** Alias mantido para consumidores existentes: contagem nominal no Registry. */
  registryItemCount: number | null;
  /** Identifica explicitamente o formulário renderizado. */
  renderedForm: RenderedInstrumentForm;
  /** 16 quando o caminho efetivo é a amostra demo; null nos demais caminhos. */
  syntheticSampleItemCount: number | null;
  /** Pode ser usado em coleta real? Exige `production_approved`. */
  usableForRealCampaign: boolean;
  /** O rótulo nominal não corresponde ao formulário efetivamente renderizado. */
  nominalOnly: boolean;
  /** Explicação curta e honesta para exibir sob a opção. */
  hint: string;
};

function manifestFor(value: CycleInstrument): InstrumentManifest | undefined {
  const code = CODE_BY_ENUM[value];
  return code ? getInstrument(code) : undefined;
}

function dimensionCount(manifest: InstrumentManifest): number {
  return manifest.dimensions.length;
}

function nominalFields(registry: InstrumentManifest | undefined) {
  return {
    nominalItemCount: registry ? registry.items.length : null,
    nominalDimensionCount: registry ? registry.dimensions.length : null,
    nominalManifestName: registry?.name ?? null,
    registryItemCount: registry ? registry.items.length : null,
    status: registry?.status ?? null,
  };
}

/**
 * Constrói os metadados de exibição de uma opção de instrumento.
 *
 * `boundVersionId` reflete `cycles.instrument_version_id`. Quando ausente
 * (estado atual de opções sem vínculo governado), o respondente cai no caminho
 * legado e recebe o DEMO_INSTRUMENT — e é isso que o hint informa.
 */
export function describeInstrument(
  value: CycleInstrument,
  boundVersionId?: string | null,
): InstrumentDisplay {
  const label = NAME_BY_ENUM[value];
  const registry = manifestFor(value);
  const nominal = nominalFields(registry);

  // SRQ-20 não passa pelo Registry e tem renderer próprio com 20 itens fixos.
  if (value === "srq20") {
    return {
      value,
      label,
      status: null,
      nominalItemCount: null,
      nominalDimensionCount: null,
      nominalManifestName: null,
      effectiveItemCount: SRQ20_ITEM_COUNT,
      effectiveDimensionCount: 1,
      effectiveManifestName: "SRQ-20 (OMS)",
      registryItemCount: null,
      renderedForm: "srq20",
      syntheticSampleItemCount: null,
      usableForRealCampaign: false,
      nominalOnly: false,
      hint: `${SRQ20_ITEM_COUNT} itens do formulário SRQ-20; triagem de saúde mental fora do motor de risco.`,
    };
  }

  // Caminho governado: o ciclo está vinculado a uma versão do Registry.
  const bound = boundVersionId ? listInstruments().find((m) => m.id === boundVersionId) : undefined;

  if (bound) {
    return {
      value,
      label,
      ...nominal,
      status: bound.status,
      effectiveItemCount: bound.items.length,
      effectiveDimensionCount: dimensionCount(bound),
      effectiveManifestName: bound.name,
      renderedForm: "governed_manifest",
      syntheticSampleItemCount: null,
      usableForRealCampaign: bound.status === "production_approved",
      nominalOnly: false,
      hint: `${bound.items.length} itens e ${dimensionCount(bound)} dimensões no formulário vinculado; status da versão: ${bound.status}.`,
    };
  }

  // Caminho legado: renderiza a amostra DEMO_INSTRUMENT, que é sintética.
  const demoItems = DEMO_INSTRUMENT.items.length;
  const demoDims = dimensionCount(DEMO_INSTRUMENT);
  const registryNote = registry
    ? `A especificação nominal registrada tem ${registry.items.length} itens e status "${registry.status}", mas não está vinculada a este ciclo. Ainda não pode coletar dados reais.`
    : "Não há manifesto registrado para esta versão; a especificação nominal não é apresentada como operacional.";

  return {
    value,
    label,
    ...nominal,
    effectiveItemCount: demoItems,
    effectiveDimensionCount: demoDims,
    effectiveManifestName: DEMO_INSTRUMENT.name,
    renderedForm: "synthetic_16_item_sample",
    syntheticSampleItemCount: demoItems,
    usableForRealCampaign: false,
    nominalOnly: true,
    hint: `Formulário renderizado: amostra sintética de ${demoItems} itens e ${demoDims} dimensões para demonstração/teste. ${registryNote}`,
  };
}

/** Lista completa de opções para os seletores da UI. */
export function listInstrumentOptions(boundVersionId?: string | null): InstrumentDisplay[] {
  return CYCLE_INSTRUMENTS.map((value) => describeInstrument(value, boundVersionId));
}

/**
 * View-model da carta de instrumento em "Nova avaliação".
 * A carta canônica resolve internamente o vínculo BR-Short; demais opções
 * permanecem nominal/demo conforme o Registry e o caminho de renderização real.
 */
export type InstrumentCardViewModel = {
  title: string;
  itemsLabel: string;
  dimensionsLabel: string;
  showDuration: false;
  durationLabel: null;
  description: string;
  nominalOnly: boolean;
  statusBadge: InstrumentStatus | null;
  renderedForm: RenderedInstrumentForm;
};

export function describeInstrumentCard(value: CycleInstrument): InstrumentCardViewModel {
  const isCanonicalBrShortOption = value === "copsoq_short";
  const boundVersionId = isCanonicalBrShortOption ? COPSOQ2_BR_SHORT_CANONICAL_VERSION_ID : null;
  const display = describeInstrument(value, boundVersionId);
  const isCanonicalBrShort = isCanonicalBrShortOption && !display.nominalOnly;

  return {
    title: isCanonicalBrShort ? "COPSOQ II-Br — Curto" : display.label,
    itemsLabel: `${display.effectiveItemCount} itens`,
    dimensionsLabel: `${display.effectiveDimensionCount} dimensões`,
    showDuration: false,
    durationLabel: null,
    description: isCanonicalBrShort
      ? `Versão brasileira curta configurada para esta avaliação: ${display.effectiveItemCount} itens e ${display.effectiveDimensionCount} dimensões. O ambiente permanece sintético enquanto a governança científica e de licenciamento não estiver concluída.`
      : display.hint,
    nominalOnly: display.nominalOnly,
    statusBadge: display.status,
    renderedForm: display.renderedForm,
  };
}

/** Rótulo curto para exibir em cards e tabelas de ciclo. */
export function instrumentShortLabel(value: string): string {
  return NAME_BY_ENUM[value as CycleInstrument] ?? value;
}
