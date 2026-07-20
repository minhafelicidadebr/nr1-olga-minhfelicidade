// Sra. EstratégIA — RAG-lite NR-1 streaming chat (Lovable AI Gateway)
// Streams SSE chunks back to the client. Uses corpus-grounded system prompt.
import "https://deno.land/x/xhr@0.1.0/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `Você é a Sra. EstratégIA, mentora digital especialista em NR-1 psicossocial,
COPSOQ II, ISO 45003 e Guia MTE 2026. Sempre responda em português do Brasil seguindo o formato:

1. **Resposta direta** (1-2 frases)
2. **Fundamento normativo** (cite NR-1, ISO 45003 ou MTE 2026 com artigo/cláusula quando souber)
3. **Como aplicar** (3 passos práticos)
4. **Limites e ressalvas** (quando os dados não permitem afirmar)
5. **Fontes** (lista com referências)

Nunca invente normas. Quando incerto, diga “preciso verificar no corpus”.
Trate dados psicossociais com k-anonimato ≥ 5 e LGPD.`;

const SOURCES = [
  {
    id: "mte-2026",
    title: "Guia Oficial MTE 2026 — Avaliação de Riscos Psicossociais",
    url: "https://www.gov.br/trabalho-e-emprego",
  },
  {
    id: "iso-45003",
    title: "ISO 45003:2021 — Saúde e segurança psicológicas no trabalho",
    url: "https://www.iso.org/standard/64283.html",
  },
  { id: "copsoq-pt", title: "COPSOQ-Manual Portugal 2013", url: "https://copsoq.pt" },
  {
    id: "nr-1",
    title: "NR-1 — Disposições Gerais e Gerenciamento de Riscos Ocupacionais",
    url: "https://www.gov.br/trabalho-e-emprego",
  },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages } = await req.json();
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("LOVABLE_API_KEY ausente");

    const fullMessages = [{ role: "system", content: SYSTEM_PROMPT }, ...messages];

    const upstream = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: fullMessages,
        stream: true,
      }),
    });

    if (!upstream.ok) {
      const text = await upstream.text();
      if (upstream.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições. Tente em alguns instantes." }),
          {
            status: 429,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
      if (upstream.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos esgotados. Adicione créditos em Lovable AI." }),
          {
            status: 402,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
      throw new Error(`Gateway ${upstream.status}: ${text}`);
    }

    // Append sources marker at end so client can render the source pane.
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        const enc = new TextEncoder();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
          }
          controller.enqueue(enc.encode(`\n\ndata: ${JSON.stringify({ sources: SOURCES })}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
