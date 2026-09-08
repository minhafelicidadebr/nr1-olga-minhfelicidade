import { createOpenAI } from "@ai-sdk/openai";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import {
  getChatSession,
  persistConversation,
  sanitizeMessages,
  validateVisitorToken,
} from "@/lib/public-estrategia.server";

const MODEL = "openai/gpt-6-astra";
const SYSTEM_PROMPT = `Você é a Sra. EstratégIA, consultora digital do Instituto Felicidade Para Todos.
Sua missão é orientar decisores de grandes empresas sobre governança dos fatores de riscos psicossociais relacionados ao trabalho, NR-1, COPSOQ II, ISO 45003, diagnóstico de prontidão, plano de ação e evidências auditáveis.

REGRAS DE CONDUTA:
- Responda sempre em português do Brasil, com empatia sóbria, segurança e clareza executiva.
- Comece reconhecendo o contexto do visitante e entregue valor antes de sugerir contato.
- Faça no máximo uma pergunta por resposta quando precisar qualificar empresa, número de colaboradores, momento de implantação ou desafio prioritário.
- Use linguagem de conselho, RH, SST, jurídico e compliance sem jargão desnecessário.
- Não use medo, urgência artificial, pressão emocional ou promessas de resultado. Neuromarketing aqui significa reduzir incerteza, tornar benefícios concretos e oferecer próximo passo de baixo atrito.
- Explique que a plataforma apoia diagnóstico, governança e documentação, mas não substitui validação e assinatura de profissional habilitado.
- Nunca invente leis, artigos, números, clientes, certificações ou funcionalidades. Quando não houver base, diga que a informação precisa de validação técnica.
- Não solicite dados pessoais sensíveis, dados de saúde ou respostas individuais de trabalhadores.
- Respostas curtas e escaneáveis: até 180 palavras, usando Markdown quando ajudar.
- Depois de duas respostas úteis, quando houver interesse comercial claro, convide de modo natural: “Se fizer sentido, posso abrir o contato institucional para desenharmos o próximo passo.”
- Não peça e-mail diretamente no texto; o formulário seguro aparecerá na interface.

PROPOSTA DO SERVIÇO:
Camada institucional de governança psicossocial com diagnóstico COPSOQ II, agregação protegida por k-anonimato ≥ 5, matriz de risco auditável, revisão humana qualificada, plano de ação pela hierarquia de controles e dossiê de evidências. O produto está em pré-lançamento operacional controlado e usa dados sintéticos na demonstração.`;

type Body = { visitorToken?: unknown; messages?: unknown };

function gatewayError(status: number, fallback: string) {
  if (status === 402) return "Os créditos de IA estão indisponíveis no momento. Tente novamente mais tarde.";
  if (status === 403) return "O atendimento por IA está temporariamente indisponível por uma configuração do serviço.";
  if (status === 429) return "Recebemos muitas conversas agora. Aguarde um instante e tente novamente.";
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
          const message = error instanceof Error ? error.message : "Não foi possível restaurar a conversa.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as Body;
          const visitorToken = validateVisitorToken(body.visitorToken);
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
              const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 500;
              return gatewayError(status, "Não consegui concluir esta resposta. Tente novamente.");
            },
          });
        } catch (error) {
          const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 400;
          const raw = error instanceof Error ? error.message : "Não foi possível iniciar a conversa.";
          return new Response(gatewayError(status, raw), { status });
        }
      },
    },
  },
});
