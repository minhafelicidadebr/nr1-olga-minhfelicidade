// ─────────────────────────────────────────────────────────────────────────────
// Fronteira de EFEITOS COLATERAIS REAIS — Track S
// ─────────────────────────────────────────────────────────────────────────────
// Ponto ÚNICO pelo qual o aplicativo pode disparar algo que sai do sistema:
// e-mail, SMS/WhatsApp, cobrança, webhook de cliente, integração corporativa.
//
// Por que existir, se o banco já tem `assert_real_side_effect_allowed()`:
// as duas camadas protegem coisas diferentes. A do banco impede que um TENANT
// sintético origine efeito real. Esta impede que um AMBIENTE de demonstração
// origine efeito real — inclusive por caminho que nem passe pelo banco (um
// webhook recebido, uma chamada de API externa, um envio direto de e-mail).
// Num backend de demonstração as duas condições coincidem; num ambiente
// híbrido futuro, não coincidiriam, e é justamente aí que a redundância paga.
//
// FAIL-CLOSED: sem configuração, com configuração inválida, ou em qualquer
// estágio que não seja `producao` com liberação explícita, o efeito é negado.
// ─────────────────────────────────────────────────────────────────────────────

import {
  environmentClass,
  environmentClassFrom,
  externalEffectsAllowed,
  externalEffectsAllowedFrom,
  type EnvSource,
} from "@/lib/flags";

/** Canais de efeito colateral real reconhecidos. */
export const EXTERNAL_EFFECT_CHANNELS = [
  "email",
  "sms",
  "whatsapp",
  "billing_charge",
  "customer_webhook",
  "corporate_integration",
] as const;

export type ExternalEffectChannel = (typeof EXTERNAL_EFFECT_CHANNELS)[number];

export class ExternalEffectBlockedError extends Error {
  readonly channel: ExternalEffectChannel;
  readonly environment: string;

  constructor(channel: ExternalEffectChannel, environment: string) {
    super(
      `external_effect_blocked: canal "${channel}" negado no ambiente ${environment}. ` +
        "Efeitos reais exigem PRODUCTION com FLAG_EXTERNAL_EFFECTS=true.",
    );
    this.name = "ExternalEffectBlockedError";
    this.channel = channel;
    this.environment = environment;
  }
}

/** Versão injetável de `isExternalEffectAllowed` (testabilidade). */
export function isExternalEffectAllowedFrom(env: EnvSource): boolean {
  return externalEffectsAllowedFrom(env);
}

/** O ambiente corrente permite efeitos colaterais reais? */
export function isExternalEffectAllowed(): boolean {
  return externalEffectsAllowed();
}

/**
 * Versão injetável de `assertExternalEffectAllowed`. Lança
 * `ExternalEffectBlockedError` quando o ambiente não permite o efeito.
 */
export function assertExternalEffectAllowedFrom(
  env: EnvSource,
  channel: ExternalEffectChannel,
): void {
  if (!externalEffectsAllowedFrom(env)) {
    throw new ExternalEffectBlockedError(channel, environmentClassFrom(env));
  }
}

/**
 * Guarda a ser chamada IMEDIATAMENTE antes de qualquer efeito real. Lança se o
 * ambiente não permitir — deliberadamente uma exceção, e não um `false`
 * silencioso, para que um call site que esqueça de checar o retorno não
 * dispare o efeito por omissão.
 */
export function assertExternalEffectAllowed(channel: ExternalEffectChannel): void {
  if (!externalEffectsAllowed()) {
    throw new ExternalEffectBlockedError(channel, environmentClass());
  }
}
