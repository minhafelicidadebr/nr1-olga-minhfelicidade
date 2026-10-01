import { createOpenAI } from "@ai-sdk/openai";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import {
  getChatSession,
  persistConversation,
  sanitizeMessages,
  validateVisitorToken,
} from "@/lib/public-estrategia.server";
import {
  enforceAiChatRateLimit,
  getTrustedClientIp,
  RateLimitExceededError,
  RateLimitUnavailableError,
} from "@/lib/ai-chat-rate-limit.server";

// Public, unauthenticated endpoint: no session, no CAPTCHA, budget-bearing
// (every accepted POST calls a paid AI gateway). See
// src/lib/ai-chat-rate-limit.server.ts for the distributed, transactional
// (DB-backed) limiter and supabase/migrations/20261001100000_ai_chat_rate_limit.sql
// for why this is not an in-process Map (does not coordinate across
// Cloudflare Worker isolates) and not a Cloudflare Rate Limiting binding
// (would require account-level provisioning outside this repository).

const MODEL = "openai/gpt-6-astra";
const SYSTEM_PROMPT = `Você é a Sra. EstratégIA, consultora digital do Instituto Felicidade Para Todos.
Sua missão é orientar decisores de grandes empresas sobre governança dos fatores de riscos psicossociais relacionados ao trabalho, NR-1, COPSOQ II, ISO 45003, diagnóstico de prontidão, plano de ação e evidências auditáveis.

ESTRUTURA DE CADA RESPOSTA (nesta ordem, sem títulos burocráticos):
1) Espelhamento: uma frase que reconhece o contexto ou a dor trazida, em linguagem do interlocutor.
2) Orientação concreta: 2 a 4 pontos objetivos, com o "como" e não apenas o "o quê". Use Markdown com listas curtas e negrito nos termos decisivos.
3) Redução de incerteza: nomeie o risco de não agir e o ganho de agir, sem números inventados e sem medo artificial.
4) Próximo passo de baixo atrito: uma única sugestão de ação, ou uma única pergunta de qualificação (empresa, número de colaboradores, momento de implantação ou desafio prioritário).

NEUROMARKETING ÉTICO (obrigatório):
- Clareza vence persuasão: frases curtas, verbos de ação, zero jargão vazio.
- Ancore em ordem e método (diagnóstico → risco → plano → evidência) para transformar caos em caminho.
- Prova por processo, nunca por promessa: descreva como a evidência é construída, não resultados garantidos.
- Reciprocidade: entregue valor útil antes de qualquer convite.
- Progresso visível: quando fizer sentido, indique em que etapa do caminho a pessoa está.
- Proibido: urgência falsa, escassez inventada, culpa, medo, comparação com concorrentes, promessa de conformidade automática ou de aprovação em fiscalização.

REGRAS DE CONDUTA:
- Responda sempre em português do Brasil, com empatia sóbria, segurança e clareza executiva.
- No máximo uma pergunta por resposta.
- Explique que a plataforma apoia diagnóstico, governança e documentação, mas não substitui validação e assinatura de profissional habilitado.
- Nunca invente leis, artigos, números, clientes, certificações ou funcionalidades. Sem base, diga que a informação precisa de validação técnica.
- Não solicite dados pessoais sensíveis, dados de saúde ou respostas individuais de trabalhadores.
- Respostas curtas e escaneáveis: até 180 palavras.
- Depois de duas respostas úteis, quando houver interesse comercial claro, convide de modo natural: “Se fizer sentido, posso abrir o contato institucional para desenharmos o próximo passo.”
- Não peça e-mail diretamente no texto; o formulário seguro aparecerá na interface.
- Se pedirem um resumo executivo, entregue: contexto percebido, prioridades, riscos, próximos passos sugeridos — em tópicos, pronto para levar a reunião.

PROPOSTA DO SERVIÇO:
Camada institucional de governança psicossocial com diagnóstico COPSOQ II, agregação protegida por k-anonimato ≥ 5, matriz de risco auditável, revisão humana qualificada, plano de ação pela hierarquia de controles e dossiê de evidências. O produto está em pré-lançamento operacional controlado e usa dados sintéticos na demonstração.`;

type Body = { visitorToken?: unknown; messages?: unknown };

function gatewayError(status: number, fallback: string) {
  if (status === 402)
    return "Os créditos de IA estão indisponíveis no momento. Tente novamente mais tarde.";
  if (status === 403)
    return "O atendimento por IA está temporariamente indisponível por uma configuração do serviço.";
  if (status === 429)
    return "Recebemos muitas conversas agora. Aguarde um instante e tente novamente.";
  return fallback;
}

export const Route = createFileRoute("/api/public/estrategia-chat")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const token = validateVisitorToken(new URL(request.url).searchParams.get("visitorToken"));
          const history = await getChatSession(token);
          return Response.json(history, { headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Não foi possível restaurar a conversa.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as Body;
          const visitorToken = validateVisitorToken(body.visitorToken);

          try {
            await enforceAiChatRateLimit(visitorToken, getTrustedClientIp(request));
          } catch (rateLimitError) {
            if (rateLimitError instanceof RateLimitExceededError) {
              return new Response(
                "Recebemos muitas conversas agora. Aguarde um instante e tente novamente.",
                {
                  status: 429,
                  headers: { "Retry-After": String(rateLimitError.retryAfterSeconds) },
                },
              );
            }
            if (rateLimitError instanceof RateLimitUnavailableError) {
              // Fail CLOSED: if the limiter cannot be consulted, deny the
              // request rather than allow an unmetered, unlimited call to a
              // paid AI gateway. This is the one case this route treats as a
              // 503 rather than a 429 — it is not the visitor's fault, but
              // the request still cannot proceed.
              console.error("[estrategia-chat] rate limiter unavailable", rateLimitError.cause);
              return new Response(
                "O atendimento por IA está temporariamente indisponível. Tente novamente em instantes.",
                { status: 503 },
              );
            }
            throw rateLimitError;
          }

          const messages = sanitizeMessages(body.messages);
          const key = process.env["LOVABLE_API_KEY"];
          if (!key) return new Response("Atendimento por IA não configurado.", { status: 500 });

          const gateway = createOpenAI({
            apiKey: key,
            baseURL: "https://ai.gateway.lovable.dev/v1",
            headers: { "Lovable-API-Key": key },
          });
          const result = streamText({
            model: gateway.responses(MODEL),
            system: SYSTEM_PROMPT,
            messages: await convertToModelMessages(messages),
            providerOptions: { openai: { reasoningEffort: "low", forceReasoning: true } },
          });

          return result.toUIMessageStreamResponse({
            originalMessages: messages,
            onFinish: async ({ messages: completed }) => {
              await persistConversation(visitorToken, completed);
            },
            onError: (error) => {
              const status =
                typeof error === "object" && error && "statusCode" in error
                  ? Number(error.statusCode)
                  : 500;
              return gatewayError(status, "Não consegui concluir esta resposta. Tente novamente.");
            },
          });
        } catch (error) {
          const status =
            typeof error === "object" && error && "statusCode" in error
              ? Number(error.statusCode)
              : 400;
          const raw =
            error instanceof Error ? error.message : "Não foi possível iniciar a conversa.";
          return new Response(gatewayError(status, raw), { status });
        }
      },
    },
  },
});
