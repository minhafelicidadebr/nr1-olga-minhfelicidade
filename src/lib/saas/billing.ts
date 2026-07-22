import { flags } from "@/lib/flags";
import type { SubscriptionStatus } from "./entitlements";
import { StripeBillingProvider, stripeConfigFromEnv } from "./billing-stripe";

// ─────────────────────────────────────────────────────────────────────────────
// Billing scaffolding (Onda 4/6) — provider-agnostic, FAIL-CLOSED.
// ─────────────────────────────────────────────────────────────────────────────
// Nenhum gateway real é chamado nesta etapa. O provider padrão é "disabled" e
// lança em qualquer operação de cobrança enquanto `flags.billing` estiver off.
// A máquina de estados de assinatura é pura e testável. Ref.: PLANO §8.3.
// ─────────────────────────────────────────────────────────────────────────────

/** Eventos internos normalizados (independentes do gateway). */
export const BILLING_EVENTS = [
  "trial_started",
  "checkout_completed",
  "payment_succeeded",
  "payment_failed",
  "payment_recovered",
  "paused",
  "resumed",
  "canceled",
  "trial_ended_no_payment",
] as const;
export type BillingEvent = (typeof BILLING_EVENTS)[number];

/** Transições permitidas: estado atual → evento → próximo estado. */
const TRANSITIONS: Record<SubscriptionStatus, Partial<Record<BillingEvent, SubscriptionStatus>>> = {
  trial: {
    checkout_completed: "active",
    payment_succeeded: "active",
    canceled: "canceled",
    trial_ended_no_payment: "canceled",
  },
  active: {
    payment_failed: "past_due",
    paused: "paused",
    canceled: "canceled",
    payment_succeeded: "active",
  },
  past_due: {
    payment_recovered: "active",
    payment_succeeded: "active",
    canceled: "canceled",
  },
  paused: {
    resumed: "active",
    canceled: "canceled",
  },
  canceled: {
    // terminal — reativação exige novo checkout tratado como trial→active
    checkout_completed: "active",
  },
};

/**
 * Aplica um evento à máquina de estados. Retorna o próximo estado ou null se a
 * transição não é permitida (fail-closed: transição inválida não muda estado).
 */
export function transitionSubscription(
  current: SubscriptionStatus,
  event: BillingEvent,
): SubscriptionStatus | null {
  return TRANSITIONS[current]?.[event] ?? null;
}

// ── Provider interface ───────────────────────────────────────────────────────

export type CheckoutRequest = { organizationId: string; planCode: string; email: string };
export type CheckoutResult = { url: string; sessionId: string };
export type WebhookVerification = { valid: boolean; event?: BillingEvent; raw?: unknown };

export interface BillingProvider {
  readonly id: string;
  readonly enabled: boolean;
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
  verifyWebhook(
    payload: string,
    signature: string | null,
    secret: string | null,
  ): WebhookVerification;
  cancel(subscriptionId: string): Promise<void>;
}

/** Provider padrão — desabilitado. Toda operação de cobrança falha (fail-closed). */
export class DisabledBillingProvider implements BillingProvider {
  readonly id = "disabled";
  readonly enabled = false;

  async createCheckout(): Promise<CheckoutResult> {
    throw new Error(
      "billing_disabled: cobrança não está ativa nesta etapa. Habilite após os gates da Onda 6 (VITE_FLAG_BILLING).",
    );
  }

  verifyWebhook(): WebhookVerification {
    // Sem gateway configurado, nenhum webhook é considerado válido.
    return { valid: false };
  }

  async cancel(): Promise<void> {
    throw new Error("billing_disabled: cancelamento indisponível — billing inativo.");
  }
}

/**
 * Retorna o provider ativo. Enquanto `flags.billing` estiver off, sempre retorna
 * o provider desabilitado. Novos providers (ex.: Stripe) devem ser registrados
 * aqui e só usados quando a flag estiver ligada E o segredo configurado.
 */
export function getBillingProvider(): BillingProvider {
  // Fail-closed: sem a flag, cobrança nunca é ativada.
  if (!flags.billing) return new DisabledBillingProvider();
  // Com a flag ligada, tenta o Stripe apenas se o secret estiver configurado.
  const stripeConfig = stripeConfigFromEnv();
  if (stripeConfig) return new StripeBillingProvider(stripeConfig);
  // Flag ligada mas sem gateway configurado → permanece desabilitado.
  return new DisabledBillingProvider();
}
