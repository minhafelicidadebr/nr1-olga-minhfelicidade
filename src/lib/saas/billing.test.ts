import { describe, it, expect } from "vitest";
import { transitionSubscription, getBillingProvider, DisabledBillingProvider } from "./billing";

describe("transitionSubscription — máquina de estados", () => {
  it("trial + checkout_completed → active", () => {
    expect(transitionSubscription("trial", "checkout_completed")).toBe("active");
  });

  it("active + payment_failed → past_due; past_due + payment_recovered → active", () => {
    expect(transitionSubscription("active", "payment_failed")).toBe("past_due");
    expect(transitionSubscription("past_due", "payment_recovered")).toBe("active");
  });

  it("active + paused → paused; paused + resumed → active", () => {
    expect(transitionSubscription("active", "paused")).toBe("paused");
    expect(transitionSubscription("paused", "resumed")).toBe("active");
  });

  it("qualquer estado + canceled → canceled (exceto terminal já cancelado)", () => {
    expect(transitionSubscription("active", "canceled")).toBe("canceled");
    expect(transitionSubscription("trial", "canceled")).toBe("canceled");
  });

  it("transição inválida retorna null (fail-closed)", () => {
    expect(transitionSubscription("canceled", "payment_succeeded")).toBeNull();
    expect(transitionSubscription("paused", "payment_failed")).toBeNull();
    expect(transitionSubscription("trial", "resumed")).toBeNull();
  });

  it("trial expira sem pagamento → canceled", () => {
    expect(transitionSubscription("trial", "trial_ended_no_payment")).toBe("canceled");
  });
});

describe("billing provider — fail-closed", () => {
  it("provider padrão é o desabilitado quando a flag está off", () => {
    const p = getBillingProvider();
    expect(p.enabled).toBe(false);
    expect(p.id).toBe("disabled");
  });

  it("createCheckout lança quando desabilitado", async () => {
    const p = new DisabledBillingProvider();
    await expect(p.createCheckout()).rejects.toThrow(/billing_disabled/);
  });

  it("verifyWebhook nunca valida quando desabilitado", () => {
    expect(new DisabledBillingProvider().verifyWebhook().valid).toBe(false);
  });
});
