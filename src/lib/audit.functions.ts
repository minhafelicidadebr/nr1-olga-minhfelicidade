// Sprint 4 — Trilha de auditoria imutável (hash-chained) + benchmark setorial.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function sha256Hex(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const recordAuditEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      event_type: z.string().min(2).max(80),
      entity: z.string().min(2).max(80),
      entity_id: z.string().max(120).optional().nullable(),
      payload: z.record(z.string(), z.any()).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles").select("organization_id").eq("id", userId).maybeSingle();
    const orgId = prof?.organization_id;
    if (!orgId) throw new Error("Sem organização vinculada.");

    const { data: last } = await supabase
      .from("audit_events").select("hash")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(1).maybeSingle();

    const prev_hash = last?.hash ?? null;
    const now = new Date().toISOString();
    const body = JSON.stringify({
      org: orgId, actor: userId, event_type: data.event_type,
      entity: data.entity, entity_id: data.entity_id ?? null,
      payload: data.payload ?? {}, prev_hash, ts: now,
    });
    const hash = await sha256Hex(body);

    const { error } = await supabase.from("audit_events").insert({
      organization_id: orgId, actor_id: userId,
      event_type: data.event_type, entity: data.entity,
      entity_id: data.entity_id ?? null,
      payload: data.payload ?? {},
      prev_hash, hash,
    });
    if (error) throw new Error(error.message);
    return { hash, prev_hash };
  });

export const listAuditEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("audit_events")
      .select("id, event_type, entity, entity_id, payload, prev_hash, hash, created_at, actor_id")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const verifyAuditChain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles").select("organization_id").eq("id", userId).maybeSingle();
    const orgId = prof?.organization_id;
    if (!orgId) throw new Error("Sem organização vinculada.");

    const { data: rows, error } = await supabase
      .from("audit_events")
      .select("id, actor_id, event_type, entity, entity_id, payload, prev_hash, hash, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);

    let broken = 0;
    let prev: string | null = null;
    for (const r of rows ?? []) {
      const body = JSON.stringify({
        org: orgId, actor: r.actor_id, event_type: r.event_type,
        entity: r.entity, entity_id: r.entity_id ?? null,
        payload: r.payload ?? {}, prev_hash: prev, ts: r.created_at,
      });
      const expected = await sha256Hex(body);
      if (expected !== r.hash || r.prev_hash !== prev) broken++;
      prev = r.hash;
    }
    return { total: rows?.length ?? 0, broken, valid: (rows?.length ?? 0) - broken };
  });

export const getBenchmark = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles").select("organization_id").eq("id", userId).maybeSingle();
    const orgId = prof?.organization_id;
    if (!orgId) return { sector: "geral", rows: [] };

    const { data: org } = await supabase
      .from("organizations").select("sector").eq("id", orgId).maybeSingle();
    const raw = (org?.sector ?? "geral").toLowerCase();
    const sector = raw.includes("indús") || raw.includes("indus") || raw.includes("manuf")
      ? "industria"
      : raw.includes("serv") ? "servicos" : "geral";

    const { data: rows } = await supabase
      .from("sector_benchmarks")
      .select("axis_key, mean_score, p25, p75, sample_size")
      .eq("sector", sector);
    return { sector, rows: rows ?? [] };
  });
