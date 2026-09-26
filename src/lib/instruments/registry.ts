import { InstrumentManifestSchema, type InstrumentManifest } from "./types";
import { DEMO_INSTRUMENT } from "./demo-instrument";
import { COPSOQ2_CURTO_PT } from "./copsoq2-curto-pt";
import { COPSOQ2_MEDIO_PT } from "./copsoq2-medio-pt";
import { COPSOQ2_BR_SHORT } from "./copsoq2-br-short";
import { flags } from "@/lib/flags";

// ─────────────────────────────────────────────────────────────────────────────
// Instrument Registry (Onda 1) — resolução e gate de aprovação.
// ─────────────────────────────────────────────────────────────────────────────
// Fonte da verdade in-memory por enquanto (será espelhada no banco quando o
// instrumento real for licenciado). Todo manifesto é validado pelo schema.
// ─────────────────────────────────────────────────────────────────────────────

const MANIFESTS: InstrumentManifest[] = [
  DEMO_INSTRUMENT,
  COPSOQ2_CURTO_PT,
  COPSOQ2_MEDIO_PT,
  COPSOQ2_BR_SHORT,
];

/** Valida um manifesto contra o schema; lança em caso de inconsistência. */
export function validateManifest(m: unknown): InstrumentManifest {
  return InstrumentManifestSchema.parse(m);
}

/** Retorna um manifesto pelo code, ou undefined. */
export function getInstrument(code: string): InstrumentManifest | undefined {
  return MANIFESTS.find((m) => m.code === code);
}

/** Lista todos os manifestos registrados. */
export function listInstruments(): InstrumentManifest[] {
  return [...MANIFESTS];
}

/**
 * Registra um novo manifesto no Registry in-memory. Valida `m` contra o
 * schema antes de adicionar (propaga o erro de `validateManifest` se
 * inválido). Lança erro claro se já existir um manifesto com o mesmo `id`,
 * para evitar registro acidental duplicado silencioso — quem quiser
 * substituir uma versão existente deve fazer isso explicitamente (fora do
 * escopo desta função).
 */
export function registerInstrument(m: InstrumentManifest): void {
  const validated = validateManifest(m);
  if (MANIFESTS.some((existing) => existing.id === validated.id)) {
    throw new Error(`instrument_already_registered: id "${validated.id}" já existe no Registry.`);
  }
  MANIFESTS.push(validated);
}

/**
 * Resolve um manifesto pelo id de versão (`InstrumentManifest.id`). Nunca
 * lança e nunca retorna um fallback silencioso (ex.: `DEMO_INSTRUMENT`)
 * quando não encontrado — retorna `undefined` nesse caso (Property 9).
 */
export function getInstrumentByVersionId(versionId: string): InstrumentManifest | undefined {
  return MANIFESTS.find((m) => m.id === versionId);
}

/**
 * Lógica compartilhada do gate de coleta real: só permite usar um manifesto
 * em campanha real se ele estiver `production_approved` E a flag de
 * campanhas reais estiver ligada. Fail-closed. Ref.: ADR-0001, PLANO §3.2.
 *
 * `identifier` é usado apenas para compor as mensagens de erro (é o `code`
 * ao ser chamado por `assertUsableForRealCampaign`, ou o `versionId` ao ser
 * chamado por `assertVersionUsableForRealCampaign`).
 */
function assertGateConditions(
  m: InstrumentManifest | undefined,
  identifier: string,
): InstrumentManifest {
  if (!m) throw new Error(`instrument_not_found: ${identifier}`);
  if (m.status !== "production_approved") {
    throw new Error(
      `instrument_not_approved: "${identifier}" está com status "${m.status}". ` +
        "Apenas versões production_approved podem coletar dados reais (ADR-0001).",
    );
  }
  if (!flags.realCampaigns) {
    throw new Error("real_campaigns_disabled: coleta real desabilitada nesta etapa (Onda 0).");
  }
  return m;
}

/**
 * Gate de coleta real: só permite usar um instrumento em campanha real se ele
 * estiver `production_approved` E a flag de campanhas reais estiver ligada.
 * Fail-closed. Ref.: ADR-0001, PLANO §3.2.
 */
export function assertUsableForRealCampaign(code: string): InstrumentManifest {
  return assertGateConditions(getInstrument(code), code);
}

/**
 * Mesmo gate de `assertUsableForRealCampaign`, mas resolvendo o manifesto por
 * `instrument_version_id` (via `getInstrumentByVersionId`) em vez de por
 * `code`. Usado pelo binding ciclo→versão (Requirement 5.5).
 */
export function assertVersionUsableForRealCampaign(versionId: string): InstrumentManifest {
  return assertGateConditions(getInstrumentByVersionId(versionId), versionId);
}

/** Instrumento padrão de demonstração. */
export const DEMO_INSTRUMENT_CODE = DEMO_INSTRUMENT.code;
