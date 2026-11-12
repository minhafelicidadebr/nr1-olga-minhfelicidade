// Sra. EstratégIA — RAG vetorial real (pgvector + Lovable AI Gateway).
// Thin .functions.ts: only createServerFn declarations + their imports.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY = "https://ai.gateway.lovable.dev/v1";
const EMBED_MODEL = "openai/text-embedding-3-small";
const CHAT_MODEL = "google/gemini-2.5-flash";

const SYSTEM_PROMPT = `Você é a Sra. EstratégIA, mentora digital especialista em NR-1 psicossocial,
COPSOQ II, ISO 45003 e Guia MTE 2026. Sempre responda em português do Brasil seguindo o formato:

1. **Resposta direta** (1-2 frases)
2. **Fundamento normativo** (cite o trecho recuperado pelo número [n] entre colchetes)
3. **Como aplicar** (3 passos práticos)
4. **Limites e ressalvas**
5. **Fontes** (lista numerada)

Priorize o CONTEXTO recuperado e cite-o como [n]. Se nenhum trecho for recuperado, responda com seu conhecimento consolidado sobre NR-1 (GRO/PGR), Guia MTE, ISO 45003 e COPSOQ II, sinalizando "Fundamento geral — validar com profissional habilitado" e sem inventar números de artigos, portarias ou dados da organização.
Trate dados psicossociais com k-anonimato ≥ 5 e LGPD. Nunca invente normas.`;

async function embed(text: string, apiKey: string): Promise<number[] | null> {
  try {
    const r = await fetch(`${GATEWAY}/embeddings`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: EMBED_MODEL, input: text }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.data?.[0]?.embedding ?? null;
  } catch {
    return null;
  }
}

// --- Ingestion: fill missing embeddings (idempotent) ---
export const ingestCorpus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY ausente.");

    const { data: pending } = await supabaseAdmin
      .from("kb_chunks")
      .select("id, heading, content")
      .is("embedding", null)
      .limit(500);

    const rows = pending ?? [];
    let ok = 0,
      failed = 0;
    for (const row of rows) {
      const text = `${row.heading ?? ""}\n${row.content}`;
      const vec = await embed(text, apiKey);
      if (!vec) {
        failed++;
        continue;
      }
      const { error } = await supabaseAdmin
        .from("kb_chunks")
        .update({ embedding: vec as any })
        .eq("id", row.id);
      if (error) failed++;
      else ok++;
    }
    return { processed: rows.length, embedded: ok, failed };
  });

// --- Chat with streaming + RAG retrieval ---
export const streamEstrategia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string().min(1).max(4000),
            }),
          )
          .min(1)
          .max(20),
      })
      .parse(input),
  )
  .handler(async function* ({ data, context }) {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY ausente.");

    const lastUser = [...data.messages].reverse().find((m) => m.role === "user")?.content ?? "";

    // 1) Retrieval — semântica com fallback textual
    let hits: Array<{
      heading: string | null;
      content: string;
      source_title: string;
      source_url: string;
      similarity: number;
    }> = [];
    const queryVec = await embed(lastUser, apiKey);
    if (queryVec) {
      const { data: m } = await supabaseAdmin.rpc("match_kb_chunks", {
        query_embedding: queryVec as any,
        match_count: 5,
      });
      hits = (m ?? []) as any[];
    }
    if (hits.length === 0) {
      const { data: t } = await supabaseAdmin.rpc("search_kb_chunks_text", {
        q: lastUser,
        match_count: 5,
      });
      hits = (t ?? []) as any[];
    }

    const sources = hits.map((h, i) => ({ n: i + 1, title: h.source_title, url: h.source_url }));
    yield { sources };

    const ctxBlock = hits.length
      ? hits
          .map((h, i) => `[${i + 1}] ${h.heading ?? ""}\n${h.content}\n(Fonte: ${h.source_title})`)
          .join("\n\n")
      : "Nenhum trecho recuperado.";

    // 2) Generation — streaming
    const upstream = await fetch(`${GATEWAY}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        stream: true,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "system", content: `CONTEXTO RECUPERADO:\n\n${ctxBlock}` },
          ...data.messages,
        ],
      }),
    });

    if (!upstream.ok || !upstream.body) {
      if (upstream.status === 429)
        throw new Error("Limite de requisições da IA. Tente em alguns instantes.");
      if (upstream.status === 402) throw new Error("Créditos da IA esgotados.");
      throw new Error(`Falha na IA (${upstream.status}).`);
    }

    let buffer = "";
    let assembled = "";
    const reader = upstream.body.pipeThrough(new TextDecoderStream()).getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const parts = buffer.split("\n");
        buffer = parts.pop() ?? "";
        for (const line of parts) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const json = JSON.parse(payload);
            const delta = json?.choices?.[0]?.delta?.content;
            if (delta) {
              assembled += delta;
              yield { delta };
            }
          } catch {
            /* skip partial */
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    // Persist for history
    try {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("organization_id")
        .eq("id", context.userId)
        .maybeSingle();
      if (prof?.organization_id) {
        await supabaseAdmin.from("estrategia_messages").insert([
          {
            user_id: context.userId,
            organization_id: prof.organization_id,
            role: "user",
            content: lastUser,
            sources: [],
          },
          {
            user_id: context.userId,
            organization_id: prof.organization_id,
            role: "assistant",
            content: assembled,
            sources: sources as any,
          },
        ]);
      }
    } catch {
      /* non-fatal */
    }
  });

// --- Contextual RAG (non-streaming, used by the floating drawer) ---
export const askContextual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        question: z.string().min(2).max(2000),
        route: z.string().max(120).optional(),
        context: z.string().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY ausente.");

    // RAG retrieval (semantic → text fallback)
    let hits: Array<{
      heading: string | null;
      content: string;
      source_title: string;
      source_url: string;
    }> = [];
    const queryVec = await embed(data.question, apiKey);
    if (queryVec) {
      const { data: m } = await supabaseAdmin.rpc("match_kb_chunks", {
        query_embedding: queryVec as any,
        match_count: 4,
      });
      hits = (m ?? []) as any[];
    }
    if (hits.length === 0) {
      const { data: t } = await supabaseAdmin.rpc("search_kb_chunks_text", {
        q: data.question,
        match_count: 4,
      });
      hits = (t ?? []) as any[];
    }

    const sources = hits.map((h, i) => ({ n: i + 1, title: h.source_title, url: h.source_url }));
    const ctxBlock = hits.length
      ? hits
          .map((h, i) => `[${i + 1}] ${h.heading ?? ""}\n${h.content}\n(Fonte: ${h.source_title})`)
          .join("\n\n")
      : "Nenhum trecho recuperado.";

    const routeCtx =
      data.route || data.context
        ? `CONTEXTO DE TELA: o gestor está em "${data.route ?? "app"}". ${data.context ?? ""}`.trim()
        : "";

    const r = await fetch(`${GATEWAY}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        stream: false,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...(routeCtx ? [{ role: "system", content: routeCtx }] : []),
          { role: "system", content: `CONTEXTO RECUPERADO:\n\n${ctxBlock}` },
          { role: "user", content: data.question },
        ],
      }),
    });
    if (!r.ok) {
      if (r.status === 429) throw new Error("Limite de requisições. Tente novamente em instantes.");
      if (r.status === 402) throw new Error("Créditos de IA esgotados.");
      throw new Error(`Falha na IA (${r.status}).`);
    }
    const j = await r.json();
    const answer: string = j?.choices?.[0]?.message?.content ?? "";

    // Persist for history (non-fatal)
    try {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("organization_id")
        .eq("id", context.userId)
        .maybeSingle();
      if (prof?.organization_id) {
        await supabaseAdmin.from("estrategia_messages").insert([
          {
            user_id: context.userId,
            organization_id: prof.organization_id,
            role: "user",
            content: data.question,
            sources: [],
          },
          {
            user_id: context.userId,
            organization_id: prof.organization_id,
            role: "assistant",
            content: answer,
            sources: sources as any,
          },
        ]);
      }
    } catch {
      /* non-fatal */
    }

    return { answer, sources };
  });
