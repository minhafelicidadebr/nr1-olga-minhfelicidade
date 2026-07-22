import type {
  BillingEvent,
  BillingProvider,
  CheckoutRequest,
  CheckoutResult,
  WebhookVerification,
} from "./billing";
import type { PlanCode } from "./plans";

// ─────────────────────────────────────────────────────────────────────────────
// Provider Stripe — Onda 6
// ─────────────────────────────────────────────────────────────────────────────
// Integração concreta do gateway sobre o scaffold provider-agnóstico. Continua
// FAIL-CLOSED: só é ativado quando `flags.billing` está ligado E o secret está
// configurado (ver getBillingProvider em billing.ts). A verificação de
// assinatura do webhook usa Web Crypto (assíncrona) para compatibilidade com
// Cloudflare Workers. Ref.: docs/MVP_GTM.md, PLANO §8.3.
// ─────────────────────────────────────────────────────────────────────────────

/** Mapa de tipos de evento do Stripe → eventos internos normalizados. */
export const STRIPE_EVENT_MAP: Record<string, BillingEvent> = {
  "checkout.session.completed": "checkout_completed",
  "invoice.payment_succeeded": "payment_succeeded",
  "invoice.payment_failed": "payment_failed",
  "customer.subscription.paused": "paused",
  "customer.subscription.resumed": "resumed",
  "customer.subscription.deleted": "canceled",
};

export function mapStripeEventType(stripeType: string): BillingEvent | null {
  return STRIPE_EVENT_MAP[stripeType] ?? null;
}

export type StripeConfig = {
  secretKey: string;
  webhookSecret: string | null;
  priceIds: Partial<Record<PlanCode, string>>;
  successUrl: string;
  cancelUrl: string;
};

/** Comparação em tempo constante de duas strings hex de mesmo comprimento. */
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifica a assinatura do webhook do Stripe (esquema `t=...,v1=...`).
 * Assíncrona (Web Crypto). Deve ser chamada na rota de webhook ANTES de
 * confiar no payload. Retorna false para qualquer entrada inválida (fail-closed).
 */
export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string | null,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) return false;

  const parts: Record<string, string> = {};
  for (const kv of signatureHeader.split(",")) {
    const idx = kv.indexOf("=");
    if (idx > 0) parts[kv.slice(0, idx).trim()] = kv.slice(idx + 1).trim();
  }
  const t = parts["t"];
  const v1 = parts["v1"];
  if (!t || !v1) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${rawBody}`));
  const hex = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqualHex(hex, v1);
}

/** Extrai o tipo de evento de um payload de webhook do Stripe já parseado. */
export function parseStripeEvent(rawBody: string): { event: BillingEvent | null; raw: unknown } {
  try {
    const parsed = JSON.parse(rawBody) as { type?: string };
    return { event: parsed.type ? mapStripeEventType(parsed.type) : null, raw: parsed };
  } catch {
    return { event: null, raw: null };
  }
}

export class StripeBillingProvider implements BillingProvider {
  readonly id = "stripe";
  readonly enabled: boolean;
  private readonly config: StripeConfig;

  constructor(config: StripeConfig) {
    this.config = config;
    this.enabled = Boolean(config.secretKey);
  }

  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    if (!this.enabled) {
      throw new Error("billing_disabled: STRIPE_SECRET_KEY ausente.");
    }
    const price = this.config.priceIds[req.planCode as PlanCode];
    if (!price) {
      throw new Error(`billing_config: price id ausente para o plano "${req.planCode}".`);
    }

    const body = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": "1",
      success_url: this.config.successUrl,
      cancel_url: this.config.cancelUrl,
      customer_email: req.email,
      "metadata[organizationId]": req.organizationId,
      "metadata[planCode]": req.planCode,
    });

    const resp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!resp.ok) {
      const detail = await resp.text();
      throw new Error(`stripe_checkout_failed: ${resp.status} ${detail.slice(0, 200)}`);
    }
    const session = (await resp.json()) as { id: string; url: string };
    return { url: session.url, sessionId: session.id };
  }

  /**
   * A verificação de assinatura do Stripe é assíncrona (Web Crypto). A interface
   * síncrona do BillingProvider não consegue verificá-la aqui com segurança, por
   * isso retornamos `valid:false` (fail-closed). A rota de webhook deve usar
   * `verifyStripeWebhookSignature` (async) + `parseStripeEvent` diretamente.
   */
  verifyWebhook(): WebhookVerification {
    return { valid: false };
  }

  async cancel(subscriptionId: string): Promise<void> {
    if (!this.enabled) throw new Error("billing_disabled");
    const resp = await fetch(
      `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${this.config.secretKey}` },
      },
    );
    if (!resp.ok) {
      throw new Error(`stripe_cancel_failed: ${resp.status}`);
    }
  }
}

/** Lê a config do Stripe do ambiente (server-side). */
export function stripeConfigFromEnv(): StripeConfig | null {
  const env = typeof process !== "undefined" && process.env ? process.env : undefined;
  const secretKey = env?.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  return {
    secretKey,
    webhookSecret: env?.STRIPE_WEBHOOK_SECRET ?? null,
    priceIds: {
      essencial: env?.STRIPE_PRICE_ESSENCIAL,
      profissional: env?.STRIPE_PRICE_PROFISSIONAL,
      enterprise: env?.STRIPE_PRICE_ENTERPRISE,
    },
    successUrl: env?.STRIPE_SUCCESS_URL ?? "https://app.example.com/billing/success",
    cancelUrl: env?.STRIPE_CANCEL_URL ?? "https://app.example.com/pricing",
  };
}
