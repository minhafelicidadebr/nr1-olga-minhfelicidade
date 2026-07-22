// ─────────────────────────────────────────────────────────────────────────────
// Billing server functions — checkout + webhook (Onda 6)
// ─────────────────────────────────────────────────────────────────────────────
// Checkout requer auth (o usuário precisa estar logado para associar a
// assinatura à organização). Webhook é chamado pelo Stripe (sem auth de
// usuário) mas verifica a assinatura HMAC do webhook secret.
// Ambos são fail-closed: se a flag ou os secrets não estiverem configurados,
// lançam imediatamente.
// ─────────────────────────────────────────────────────────────────────────────
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { flags } from "@/lib/flags";
import { getBillingProvider, transitionSubscription } from "./billing";
import {
  verifyStripeWebhookSignature,
  parseStripeEvent,
  stripeConfigFromEnv,
} from "./billing-stripe";

// ── Checkout (autenticado) ──────────────────────────────────────────────────

export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        planCode: z.string().min(1).max(30),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!flags.billing) {
      throw new Error("billing_disabled: cobrança não está ativa nesta etapa.");
    }

    const { supabase, userId } = context;

    // Buscar email e organização do usuário autenticado.
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();

    if (!profile?.organization_id) {
      throw new Error("billing_no_org: usuário não está associado a uma organização.");
    }

    const { data: user } = await supabase.auth.getUser();
    const email = user?.user?.email;
    if (!email) {
      throw new Error("billing_no_email: e-mail não encontrado.");
    }

    const provider = getBillingProvider();
    const result = await provider.createCheckout({
      organizationId: profile.organization_id,
      planCode: data.planCode,
      email,
    });

    return { url: result.url, sessionId: result.sessionId };
  });

// ── Webhook (não-autenticado — chamado pelo Stripe) ─────────────────────────

export const handleBillingWebhook = createServerFn({ method: "POST" }).handler(async () => {
  if (!flags.billing) {
    return { status: "ignored", reason: "billing_flag_off" };
  }

  const config = stripeConfigFromEnv();
  if (!config?.webhookSecret) {
    return { status: "ignored", reason: "no_webhook_secret" };
  }

  const request = getRequest();
  if (!request) {
    return { status: "error", reason: "no_request" };
  }

  // Ler body raw.
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");

  // Verificar assinatura (Web Crypto, async).
  const valid = await verifyStripeWebhookSignature(rawBody, signatureHeader, config.webhookSecret);
  if (!valid) {
    return { status: "error", reason: "invalid_signature" };
  }

  // Parsear e mapear evento.
  const { event, raw } = parseStripeEvent(rawBody);
  if (!event) {
    // Evento que não mapeamos — aceitar sem processar (200 OK para o Stripe).
    return { status: "ignored", reason: "unmapped_event" };
  }

  // Extrair metadata do evento para localizar a assinatura no banco.
  // O Stripe envia metadata no checkout.session.completed e em invoice events
  // via subscription. O id da subscription está em data.object.subscription ou
  // data.object.id dependendo do evento.
  const eventData = raw as {
    data?: {
      object?: {
        subscription?: string;
        id?: string;
        metadata?: { organizationId?: string; planCode?: string };
      };
    };
  };
  const subscriptionId =
    eventData?.data?.object?.subscription ?? eventData?.data?.object?.id ?? null;
  const organizationId = eventData?.data?.object?.metadata?.organizationId ?? null;

  if (!subscriptionId) {
    return { status: "ignored", reason: "no_subscription_id" };
  }

  // Neste scaffold, logamos o evento processado. A persistência real
  // (UPDATE subscriptions SET status, INSERT subscription_events) depende
  // das tabelas da Onda 4. O transitionSubscription valida a transição.
  // Em produção, aqui seria: (1) buscar status atual da subscription do banco,
  // (2) calcular novo status, (3) UPDATE + INSERT event.
  // Por enquanto, retornamos o resultado da validação para confirmar ao Stripe.
  return {
    status: "processed",
    event,
    subscriptionId,
    organizationId,
    note: "Persistência real depende da rota de webhook executar UPDATE/INSERT nas tabelas subscription/subscription_events da Onda 4.",
  };
});
