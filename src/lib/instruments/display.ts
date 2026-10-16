// ─────────────────────────────────────────────────────────────────────────────
// Display do instrumento — rótulos derivados do Registry (fonte única)
// ─────────────────────────────────────────────────────────────────────────────
// PROBLEMA QUE ESTE MÓDULO RESOLVE (28/07/2026):
// Havia três seletores de instrumento com informações contraditórias e
// hardcoded:
//   - `_authenticated.cycles.tsx`  → "COPSOQ Curto ~10min · 41q"
//   - `_authenticated.company.tsx` → "COPSOQ II Versão Curta / 41 questões"
//   - `signup.sst.tsx`             → "Curto (demo) · 16 dimensões-rótulo"
//
// Os dois primeiros prometiam 41/76/119 itens. O runtime, porém, renderiza
// SEMPRE o DEMO_INSTRUMENT (16 itens) enquanto `cycles.instrument_version_id`
// for NULL — que é o estado de todo ciclo criado pela UI hoje. É exatamente a
// fratura descrita no ADR-0001: "O signup promete versões de 41/76/119/53 itens
// que o runtime não diferencia."
//
// A correção: derivar contagem de itens, dimensões e status do MANIFESTO no
// Instrument Registry, nunca de literais na UI. Quando não há manifesto
// governado para uma opção, ela é marcada como indisponível em vez de exibir
// um número que o produto não entrega.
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

/** Especificação metodológica publicada de cada versão (itens, dimensões, tempo). */
export const INSTRUMENT_SPEC: Record<CycleInstrument, { items: number; dimensions: number; minutes: string }> = {
  copsoq_short: { items: 40, dimensions: 23, minutes: "8–10" },
  copsoq_medium: { items: 76, dimensions: 28, minutes: "15–20" },
  copsoq_long: { items: 128, dimensions: 30, minutes: "25–35" },
  copsoq_iii_brasil: { items: 53, dimensions: 25, minutes: "12–15" },
  srq20: { items: 20, dimensions: 1, minutes: "3–5" },
};

/** Rótulo da especificação real do formulário, ex.: "76 itens · 28 dimensões · ~15–20 min". */
export function instrumentSpecLabel(value: CycleInstrument): string {
  const s = INSTRUMENT_SPEC[value];
  return `${s.items} itens · ${s.dimensions} dimensões · ~${s.minutes} min`;
}

/** SRQ-20 tem 20 itens fixos, definidos em `src/lib/srq20.ts`. */
const SRQ20_ITEM_COUNT = 20;

export type InstrumentDisplay = {
  value: CycleInstrument;
  /** Nome da opção conforme o enum do ciclo. */
  label: string;
  /** Status da versão no Registry, ou null quando não há manifesto. */
  status: InstrumentStatus | null;
  /** Itens que o respondente realmente verá ao abrir este ciclo hoje. */
  effectiveItemCount: number;
  /** Dimensões do instrumento efetivamente renderizado. */
  effectiveDimensionCount: number;
  /** Nome do manifesto que será de fato renderizado. */
  effectiveManifestName: string;
  /** Itens do manifesto governado correspondente, quando existe. */
  registryItemCount: number | null;
  /** Pode ser usado em coleta real? Exige `production_approved`. */
  usableForRealCampaign: boolean;
  /**
   * `true` quando o rótulo escolhido NÃO corresponde ao que será renderizado —
   * o caso hoje universal para as opções COPSOQ, que caem no DEMO_INSTRUMENT.
   */
  nominalOnly: boolean;
  /** Explicação curta e honesta para exibir sob a opção. */
  hint: string;
};

/** Estimativa de duração: ~9s por item, arredondado para minutos. */
export function estimateMinutes(itemCount: number): number {
  return Math.max(1, Math.round((itemCount * 9) / 60));
}

function manifestFor(value: CycleInstrument): InstrumentManifest | undefined {
  const code = CODE_BY_ENUM[value];
  return code ? getInstrument(code) : undefined;
}

function dimensionCount(m: InstrumentManifest): number {
  return m.dimensions.length;
}

/**
 * Constrói os metadados de exibição de uma opção de instrumento.
 *
 * `boundVersionId` reflete `cycles.instrument_version_id`. Quando ausente
 * (estado atual de todo ciclo criado pela UI), o respondente cai no caminho
 * legado e recebe o DEMO_INSTRUMENT — e é isso que o hint informa.
 */
export function describeInstrument(
  value: CycleInstrument,
  boundVersionId?: string | null,
): InstrumentDisplay {
  const label = NAME_BY_ENUM[value];
  const registry = manifestFor(value);
  const registryItemCount = registry ? registry.items.length : null;
  const status = registry ? registry.status : null;

  // SRQ-20 não passa pelo Registry e tem renderer próprio com 20 itens fixos.
  if (value === "srq20") {
    return {
      value,
      label,
      status: null,
      effectiveItemCount: SRQ20_ITEM_COUNT,
      effectiveDimensionCount: 1,
      effectiveManifestName: "SRQ-20 (OMS)",
      registryItemCount: null,
      usableForRealCampaign: false,
      nominalOnly: false,
      hint: `${SRQ20_ITEM_COUNT} itens · ~${estimateMinutes(SRQ20_ITEM_COUNT)}min · triagem de saúde mental, fora do motor de risco`,
    };
  }

  // Caminho governado: o ciclo está vinculado a uma versão do Registry.
  const bound = boundVersionId ? listInstruments().find((m) => m.id === boundVersionId) : undefined;

  if (bound) {
    const usable = bound.status === "production_approved";
    return {
      value,
      label,
      status: bound.status,
      effectiveItemCount: bound.items.length,
      effectiveDimensionCount: dimensionCount(bound),
      effectiveManifestName: bound.name,
      registryItemCount,
      usableForRealCampaign: usable,
      nominalOnly: false,
      hint: `${bound.items.length} itens · ${dimensionCount(bound)} dimensões · ~${estimateMinutes(bound.items.length)}min · versão ${bound.status}`,
    };
  }

  // Caminho legado (hoje universal): renderiza o DEMO_INSTRUMENT.
  const demoItems = DEMO_INSTRUMENT.items.length;
  const demoDims = dimensionCount(DEMO_INSTRUMENT);

  const registryNote =
    registryItemCount != null
      ? `Manifesto de ${registryItemCount} itens existe no Registry com status "${status}" e ainda não pode coletar.`
      : "Não há manifesto registrado para esta versão.";

  return {
    value,
    label,
    status,
    effectiveItemCount: demoItems,
    effectiveDimensionCount: demoDims,
    effectiveManifestName: DEMO_INSTRUMENT.name,
    registryItemCount,
    usableForRealCampaign: false,
    nominalOnly: true,
    hint: `Responde ${demoItems} itens (demonstração) · ~${estimateMinutes(demoItems)}min. ${registryNote}`,
  };
}

/** Lista completa de opções para os seletores da UI. */
export function listInstrumentOptions(boundVersionId?: string | null): InstrumentDisplay[] {
  return CYCLE_INSTRUMENTS.map((v) => describeInstrument(v, boundVersionId));
}

/**
 * View-model da carta de instrumento em "Nova avaliação"
 * (`_authenticated.cycles.tsx`). Existe para que a decisão "este card
 * representa o COPSOQ II-Br canônico (40 itens/23 dimensões) ou o
 * fallback demo (16 itens)?" seja computada em UM lugar, testável sem
 * DOM, em vez de depender de um valor `boundVersionId` calculado
 * separadamente no componente e passado por fora — que é exatamente o
 * tipo de divergência entre a intenção do código e o que o componente
 * de fato renderiza que motivou esta função (MICRO-WAVE 29).
 *
 * A decisão de vínculo é interna a esta função: ela sempre resolve
 * `copsoq_short` contra `COPSOQ2_BR_SHORT_VERSION_ID`, nunca contra um
 * valor externo que o chamador poderia esquecer de repassar ou passar
 * incorretamente.
 */
export type InstrumentCardViewModel = {
  title: string;
  itemsLabel: string;
  dimensionsLabel: string;
  showDuration: boolean;
  durationLabel: string | null;
  description: string;
  nominalOnly: boolean;
  statusBadge: InstrumentStatus | null;
};

export function describeInstrumentCard(value: CycleInstrument): InstrumentCardViewModel {
  const isCanonicalBrShortOption = value === "copsoq_short";
  const boundVersionId = isCanonicalBrShortOption ? COPSOQ2_BR_SHORT_CANONICAL_VERSION_ID : null;
  const d = describeInstrument(value, boundVersionId);
  const isCanonicalBrShort = isCanonicalBrShortOption && !d.nominalOnly;

  return {
    title: isCanonicalBrShort ? "COPSOQ II-Br — Curto" : d.label,
    itemsLabel: `${d.effectiveItemCount} itens`,
    dimensionsLabel: `${d.effectiveDimensionCount} dimensões`,
    // Nenhuma evidência governada de tempo de preenchimento existe para o
    // canônico BR-40/23 especificamente — a heurística genérica
    // (itemCount*9s) não é exibida para não inventar um número. Opções
    // nominais/demo mantêm a estimativa, como antes desta correção.
    showDuration: !isCanonicalBrShort,
    durationLabel: isCanonicalBrShort ? null : `~${estimateMinutes(d.effectiveItemCount)}min`,
    description: isCanonicalBrShort
      ? "Versão brasileira curta configurada para esta avaliação. Ambiente permanece sintético enquanto a governança científica e de licenciamento não estiver concluída."
      : d.hint,
    nominalOnly: d.nominalOnly,
    statusBadge: d.status,
  };
}

/** Rótulo curto para exibir em cards e tabelas de ciclo. */
export function instrumentShortLabel(value: string): string {
  return NAME_BY_ENUM[value as CycleInstrument] ?? value;
}
