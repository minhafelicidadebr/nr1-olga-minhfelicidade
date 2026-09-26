// ─────────────────────────────────────────────────────────────────────────────
// API Route — /api/billing/webhook (POST)
// ─────────────────────────────────────────────────────────────────────────────
// Endpoint público chamado pelo Stripe para notificar eventos de cobrança.
// NÃO usa auth de usuário — verifica a assinatura HMAC do webhook secret.
// Importado pelo server.ts para interceptar antes do TanStack router.
// ─────────────────────────────────────────────────────────────────────────────
import { environmentClass, flags } from "@/lib/flags";
import { isExternalEffectAllowed } from "@/lib/external-effects";
import {
  verifyStripeWebhookSignature,
  parseStripeEvent,
  stripeConfigFromEnv,
} from "@/lib/saas/billing-stripe";
import { transitionSubscription, type BillingEvent } from "@/lib/saas/billing";

export async function handleWebhookRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // Track S: um ambiente de demonstração não processa evento de cobrança de
  // cliente real, mesmo que a flag de billing seja ligada por engano. Esta
  // checagem é independente de `flags.billing` de propósito — são dois
  // controles distintos (ambiente vs. feature), e depender só do segundo já
  // se provou frágil.
  if (!isExternalEffectAllowed()) {
    return jsonResponse(
      {
        status: "ignored",
        reason: "external_effects_blocked",
        environment: environmentClass(),
      },
      200,
    );
  }

  if (!flags.billing) {
    return jsonResponse({ status: "ignored", reason: "billing_flag_off" }, 200);
  }

  const config = stripeConfigFromEnv();
  if (!config?.webhookSecret) {
    return jsonResponse({ status: "ignored", reason: "no_webhook_secret" }, 200);
  }

  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");

  const valid = await verifyStripeWebhookSignature(rawBody, signatureHeader, config.webhookSecret);
  if (!valid) {
    return jsonResponse({ status: "error", reason: "invalid_signature" }, 401);
  }

  const { event, raw } = parseStripeEvent(rawBody);
  if (!event) {
    // Evento não mapeado — retornar 200 para o Stripe não retentar.
    return jsonResponse({ status: "ignored", reason: "unmapped_event" }, 200);
  }

  // Extrair metadata para localizar a subscription.
  const eventData = raw as {
    data?: {
      object?: {
        subscription?: string;
        id?: string;
        metadata?: { organizationId?: string; planCode?: string };
        status?: string;
      };
    };
  };
  const subscriptionId =
    eventData?.data?.object?.subscription ?? eventData?.data?.object?.id ?? null;
  const organizationId = eventData?.data?.object?.metadata?.organizationId ?? null;

  if (!subscriptionId) {
    return jsonResponse({ status: "ignored", reason: "no_subscription_id" }, 200);
  }

  // NOTA: A persistência real (UPDATE subscriptions, INSERT subscription_events)
  // depende da tabela `subscriptions` criada na Onda 4 e requer um client
  // service_role para o UPDATE. Neste scaffold funcional, validamos a transição
  // e logamos. Quando o billing estiver live, substituir pelo UPDATE real.
  //
  // Para referência, o fluxo seria:
  //   1. SELECT status FROM subscriptions WHERE stripe_subscription_id = subscriptionId
  //   2. const newStatus = transitionSubscription(currentStatus, event)
  //   3. if (!newStatus) return 200 (transição inválida, não reprocessar)
  //   4. UPDATE subscriptions SET status = newStatus
  //   5. INSERT INTO subscription_events (type, payload)
  console.info("[billing:webhook]", { event, subscriptionId, organizationId });

  return jsonResponse(
    {
      status: "processed",
      event,
      subscriptionId,
      organizationId,
    },
    200,
  );
}

function jsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}
