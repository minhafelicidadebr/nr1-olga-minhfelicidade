// Retired public chat endpoint: the only response this function can produce.
//
// This module is plain TypeScript on purpose. It is imported by index.ts (the
// Deno entrypoint) and by handler.test.ts, which Vitest runs in `npm test`, so
// the 410 behavior is verified by a gate that actually executes without Deno.
//
// It must stay free of gateway, persistence, secrets and environment access, and
// it must not read the request: nothing the visitor sends is stored or answered.
// This only describes the code in this repository; it says nothing about a
// previously published version of the function, which is verified separately.

export const RETIRED_CHAT_STATUS = 410;
export const RETIRED_CHAT_MESSAGE = "Este canal público não está disponível.";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export function handleRetiredPublicChat(_request: Request): Response {
  return new Response(RETIRED_CHAT_MESSAGE, {
    status: RETIRED_CHAT_STATUS,
    headers: { ...corsHeaders, "Cache-Control": "no-store" },
  });
}
