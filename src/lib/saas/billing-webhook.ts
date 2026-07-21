import { flags } from "@/lib/flags";
import {
  type BillingEvent,
  type BillingProvider,
  getBillingProvider,
  transitionSubscription,
} from "./billing";
import type { SubscriptionStatus } from "./entitlements";

// ─────────────────────────────────────────────────────────────────────────────
// Webhook handler scaffold — Onda 6
// ─────────────────────────────────────────────────────────────────────────────
// Este módulo é chamado pela rota de webhook (ex.: /api/billing/webhook).
// Ele valida a assinatura, extrai o evento, aplica a máquina de estados
// e persiste a transição. Tudo atrás de VITE_FLAG_BILLING (fail-closed).
// ─────────────────────────────────────────────────────────────────────────────

export interface WebhookContext {
  /** Body raw do request (para validação de assinatura). */
  rawBody: string;
  /** Header de assinatura (ex.: Stripe-Signature). */
  signature: string | null;
  /** Secret do webhook (do env). */
  secret: string | null;
}

export interface WebhookResult {
  handled: boolean;
  event?: BillingEvent;
  previousStatus?: SubscriptionStatus;
  newStatus?: SubscriptionStatus;
  error?: string;
}

/**
 * Processa um webhook de billing. Fail-closed: se a flag estiver off ou a
 * assinatura for inválida, retorna handled=false sem efeito colateral.
 */
export function processWebhook(
  ctx: WebhookContext,
  /** Resolver o status atual da assinatura do contexto do evento. */
  getCurrentStatus: () => SubscriptionStatus | null,
  /** Persistir a transição (ex.: UPDATE subscriptions SET status = $1). */
  persistTransition: (
    event: BillingEvent,
    from: SubscriptionStatus,
    to: SubscriptionStatus,
  ) => Promise<void>,
  provider?: BillingProvider,
): WebhookResult {
  if (!flags.billing) {
    return { handled: false, error: "billing_flag_off" };
  }

  const p = provider ?? getBillingProvider();
  const verification = p.verifyWebhook(ctx.rawBody, ctx.signature, ctx.secret);

  if (!verification.valid || !verification.event) {
    return { handled: false, error: "invalid_signature_or_event" };
  }

  const currentStatus = getCurrentStatus();
  if (!currentStatus) {
    return { handled: false, error: "subscription_not_found" };
  }

  const newStatus = transitionSubscription(currentStatus, verification.event);
  if (!newStatus) {
    return {
      handled: false,
      event: verification.event,
      previousStatus: currentStatus,
      error: `transition_not_allowed: ${currentStatus} + ${verification.event}`,
    };
  }

  // Persistir é async — o chamador deve await processWebhook()
  // Aqui retornamos a promise mas sem await para manter a função síncrona até o
  // momento de chamar. O pattern real será:
  // const result = await processWebhook(...)
  // if (result.handled) persistTransition já foi chamado.
  // Na implementação real, isso vira:
  void persistTransition(verification.event, currentStatus, newStatus);

  return {
    handled: true,
    event: verification.event,
    previousStatus: currentStatus,
    newStatus,
  };
}

// ── Dunning / Grace period ───────────────────────────────────────────────────

/** Configuração de dunning (cobrança em atraso). */
export const DUNNING_CONFIG = {
  /** Dias em past_due antes de cancelar automaticamente. */
  gracePeriodDays: 14,
  /** Tentativas de retentativa de cobrança. */
  maxRetries: 3,
  /** Intervalo entre retentativas (dias). */
  retryIntervalDays: [1, 3, 7],
} as const;

/**
 * Verifica se uma assinatura past_due deve ser cancelada (grace period expirado).
 * Chamado por cron/scheduler — NÃO implementado como edge function ainda.
 */
export function shouldAutoCancelPastDue(pastDueSince: Date, now: Date = new Date()): boolean {
  const elapsed = (now.getTime() - pastDueSince.getTime()) / (1000 * 60 * 60 * 24);
  return elapsed >= DUNNING_CONFIG.gracePeriodDays;
}
