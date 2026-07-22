// Backoffice de leads — leitura restrita a platform admins (allowlist).
// A autorização real é do banco (admin_list_leads / am_i_platform_admin);
// estas server functions apenas repassam a chamada autenticada.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Lead = {
  id: string;
  email: string;
  organization_name: string | null;
  headcount: number | null;
  sector: string | null;
  plan_interest: string | null;
  note: string | null;
  source: string;
  created_at: string;
};

export const amIPlatformAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("am_i_platform_admin");
    if (error) throw new Error(error.message);
    return { isAdmin: Boolean(data) };
  });

export const listLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ limit: z.number().int().min(1).max(1000).default(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: unknown,
      ) => Promise<{ data: unknown; error: { message: string } | null }>
    )("admin_list_leads", { _limit: data.limit });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Lead[];
  });
