import { createFileRoute } from "@tanstack/react-router";

export const PUBLIC_CHAT_RETIREMENT_MESSAGE = "Este canal público não está disponível.";

export function handleRetiredPublicChat(_request: Request): Response {
  return new Response(PUBLIC_CHAT_RETIREMENT_MESSAGE, {
    status: 410,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export const Route = createFileRoute("/api/public/estrategia-chat")({
  server: {
    handlers: {
      GET: ({ request }) => handleRetiredPublicChat(request),
      POST: ({ request }) => handleRetiredPublicChat(request),
    },
  },
});
