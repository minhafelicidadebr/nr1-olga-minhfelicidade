import { createHash } from "crypto";
import type { UIMessage } from "ai";

const TOKEN_PATTERN = /^[a-f0-9-]{36}$/i;

export function validateVisitorToken(token: unknown): string {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
    throw new Error("Identificador de conversa inválido.");
  }
  return token;
}

export function hashVisitorToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function messageText(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim();
}

export function sanitizeMessages(input: unknown): UIMessage[] {
  if (!Array.isArray(input)) throw new Error("Mensagens são obrigatórias.");

  const safe = input.slice(-20).flatMap((item): UIMessage[] => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Partial<UIMessage>;
    if (candidate.role !== "user" && candidate.role !== "assistant") return [];
    if (!Array.isArray(candidate.parts)) return [];
    const text = candidate.parts
      .filter(
        (part): part is { type: "text"; text: string } =>
          Boolean(part) &&
          typeof part === "object" &&
          part.type === "text" &&
          typeof part.text === "string",
      )
      .map((part) => part.text)
      .join("")
      .trim()
      .slice(0, 4000);
    if (!text) return [];
    return [
      {
        id: typeof candidate.id === "string" ? candidate.id : crypto.randomUUID(),
        role: candidate.role,
        parts: [{ type: "text", text }],
      },
    ];
  });

  if (safe.length === 0 || safe.at(-1)?.role !== "user") {
    throw new Error("Envie uma pergunta válida.");
  }
  return safe;
}

export async function getChatSession(token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = hashVisitorToken(validateVisitorToken(token));
  const { data: session, error: sessionError } = await supabaseAdmin
    .from("public_lead_chat_sessions")
    .select("id")
    .eq("visitor_token_hash", hash)
    .maybeSingle();
  if (sessionError) throw new Error("Não foi possível restaurar a conversa.");
  if (!session) return { sessionId: null, messages: [] as UIMessage[] };

  const { data: rows, error } = await supabaseAdmin
    .from("public_lead_chat_messages")
    .select("id, role, content")
    .eq("session_id", session.id)
    .order("ordinal", { ascending: true })
    .limit(40);
  if (error) throw new Error("Não foi possível restaurar a conversa.");

  return {
    sessionId: session.id,
    messages: (rows ?? []).map((row) => ({
      id: row.id,
      role: row.role as "user" | "assistant",
      parts: [{ type: "text" as const, text: row.content }],
    })),
  };
}

export async function persistConversation(token: string, messages: UIMessage[]) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = hashVisitorToken(validateVisitorToken(token));
  const { data: session, error: upsertError } = await supabaseAdmin
    .from("public_lead_chat_sessions")
    .upsert({ visitor_token_hash: hash }, { onConflict: "visitor_token_hash" })
    .select("id")
    .single();
  if (upsertError || !session) throw new Error("Não foi possível salvar a conversa.");

  const safeRows = messages.slice(-40).flatMap((message, index) => {
    const content = messageText(message).slice(0, 12000);
    if (!content || (message.role !== "user" && message.role !== "assistant")) return [];
    return [{ session_id: session.id, role: message.role, content, ordinal: index + 1 }];
  });

  const { error: deleteError } = await supabaseAdmin
    .from("public_lead_chat_messages")
    .delete()
    .eq("session_id", session.id);
  if (deleteError) throw new Error("Não foi possível atualizar a conversa.");
  if (safeRows.length > 0) {
    const { error: insertError } = await supabaseAdmin
      .from("public_lead_chat_messages")
      .insert(safeRows);
    if (insertError) throw new Error("Não foi possível atualizar a conversa.");
  }
}
