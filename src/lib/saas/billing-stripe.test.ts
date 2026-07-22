import { describe, expect, it } from "vitest";
import {
  mapStripeEventType,
  parseStripeEvent,
  StripeBillingProvider,
  verifyStripeWebhookSignature,
  type StripeConfig,
} from "./billing-stripe";

const baseConfig: StripeConfig = {
  secretKey: "sk_test_123",
  webhookSecret: "whsec_test",
  priceIds: { essencial: "price_ess", profissional: "price_pro" },
  successUrl: "https://app/success",
  cancelUrl: "https://app/cancel",
};

describe("mapStripeEventType", () => {
  it("mapeia eventos conhecidos do Stripe para eventos internos", () => {
    expect(mapStripeEventType("checkout.session.completed")).toBe("checkout_completed");
    expect(mapStripeEventType("invoice.payment_succeeded")).toBe("payment_succeeded");
    expect(mapStripeEventType("invoice.payment_failed")).toBe("payment_failed");
    expect(mapStripeEventType("customer.subscription.paused")).toBe("paused");
    expect(mapStripeEventType("customer.subscription.resumed")).toBe("resumed");
    expect(mapStripeEventType("customer.subscription.deleted")).toBe("canceled");
  });

  it("retorna null para eventos desconhecidos (fail-closed)", () => {
    expect(mapStripeEventType("charge.refunded")).toBeNull();
    expect(mapStripeEventType("")).toBeNull();
  });
});

describe("parseStripeEvent", () => {
  it("extrai e mapeia o tipo de um payload válido", () => {
    const { event } = parseStripeEvent(JSON.stringify({ type: "invoice.payment_failed" }));
    expect(event).toBe("payment_failed");
  });

  it("retorna null para payload inválido", () => {
    expect(parseStripeEvent("not json").event).toBeNull();
    expect(parseStripeEvent(JSON.stringify({ foo: "bar" })).event).toBeNull();
  });
});

describe("StripeBillingProvider", () => {
  it("fica habilitado apenas com secretKey", () => {
    expect(new StripeBillingProvider(baseConfig).enabled).toBe(true);
    expect(new StripeBillingProvider({ ...baseConfig, secretKey: "" }).enabled).toBe(false);
  });

  it("verifyWebhook síncrono é fail-closed (valid:false)", () => {
    expect(new StripeBillingProvider(baseConfig).verifyWebhook().valid).toBe(false);
  });

  it("createCheckout lança se o price id do plano não existe", async () => {
    const provider = new StripeBillingProvider(baseConfig);
    await expect(
      provider.createCheckout({ organizationId: "org1", planCode: "enterprise", email: "a@b.co" }),
    ).rejects.toThrow(/price id ausente/);
  });
});

describe("verifyStripeWebhookSignature", () => {
  it("rejeita entradas sem assinatura ou secret", async () => {
    expect(await verifyStripeWebhookSignature("body", null, "whsec")).toBe(false);
    expect(await verifyStripeWebhookSignature("body", "t=1,v1=abc", null)).toBe(false);
    expect(await verifyStripeWebhookSignature("body", "malformed", "whsec")).toBe(false);
  });

  it("valida uma assinatura HMAC-SHA256 correta e rejeita a incorreta", async () => {
    const secret = "whsec_test";
    const t = "1700000000";
    const rawBody = JSON.stringify({ type: "invoice.payment_succeeded" });

    // Gera a assinatura esperada com o mesmo algoritmo (Web Crypto).
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${rawBody}`));
    const hex = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");

    expect(await verifyStripeWebhookSignature(rawBody, `t=${t},v1=${hex}`, secret)).toBe(true);
    expect(await verifyStripeWebhookSignature(rawBody, `t=${t},v1=${"0".repeat(64)}`, secret)).toBe(
      false,
    );
  });
});
