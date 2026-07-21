// Sprint 4 — Trilha de auditoria imutável (hash-chained) + benchmark setorial.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Onda 2 — o hash-chain é calculado e verificado no banco (append_audit_event /
// verify_audit_chain), na mesma transação e com advisory lock. O cliente não
// calcula hash nem faz insert direto (proibido por RLS). Ref.: §6.6, ADR-0002.

export const recordAuditEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        event_type: z.string().min(2).max(80),
        entity: z.string().min(2).max(80),
        entity_id: z.string().max(120).optional().nullable(),
        payload: z.record(z.string(), z.any()).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: hash, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: unknown,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("append_audit_event", {
      _event_type: data.event_type,
      _entity: data.entity,
      _entity_id: data.entity_id ?? null,
      _payload: (data.payload ?? {}) as never,
    });
    if (error) throw new Error(error.message);
    return { hash: hash as string };
  });

export const listAuditEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(input),
  )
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
    const { supabase } = context;
    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("verify_audit_chain");
    if (error) throw new Error(error.message);
    const res = (data ?? { total: 0, broken: 0, valid: 0 }) as unknown as {
      total: number;
      broken: number;
      valid: number;
    };
    return res;
  });

export const getBenchmark = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();
    const orgId = prof?.organization_id;
    if (!orgId) return { sector: "geral", rows: [] };

    const { data: org } = await supabase
      .from("organizations")
      .select("sector")
      .eq("id", orgId)
      .maybeSingle();
    const raw = (org?.sector ?? "geral").toLowerCase();
    const sector =
      raw.includes("indús") || raw.includes("indus") || raw.includes("manuf")
        ? "industria"
        : raw.includes("serv")
          ? "servicos"
          : "geral";

    const { data: rows } = await supabase
      .from("sector_benchmarks")
      .select("axis_key, mean_score, p25, p75, sample_size")
      .eq("sector", sector);
    return { sector, rows: rows ?? [] };
  });
