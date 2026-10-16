const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export function handleRetiredPublicChat(request: Request): Response {
  return new Response("Este canal público não está disponível.", {
    status: 410,
    headers: { ...corsHeaders, "Cache-Control": "no-store" },
  });
}

if (import.meta.main) {
  Deno.serve(handleRetiredPublicChat);
}
