import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const submitLeadSchema = z.object({
  email: z.string().trim().email({ message: "E-mail inválido" }).max(255),
  organizationName: z.string().trim().max(255).optional(),
  headcount: z.number().int().min(0).optional(),
  sector: z.string().trim().max(120).optional(),
  planInterest: z.string().trim().max(120).optional(),
});

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

export const submitLead = createServerFn({ method: "POST" })
  .inputValidator((input) => submitLeadSchema.parse(input))
  .handler(async ({ data }) => {
    const url = process.env.SUPABASE_URL!;
    const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY!;

    const supabaseAnon = createClient<Database>(url, anonKey, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (
            isNewSupabaseApiKey(anonKey) &&
            headers.get("Authorization") === `Bearer ${anonKey}`
          ) {
            headers.delete("Authorization");
          }
          headers.set("apikey", anonKey);
          return fetch(input, { ...init, headers });
        },
      },
    });

    const { error } = await supabaseAnon.rpc("submit_lead", {
      _email: data.email,
      _organization_name: data.organizationName || undefined,
      _headcount: data.headcount ?? undefined,
      _sector: data.sector || undefined,
      _plan_interest: data.planInterest || undefined,
      _note: undefined,
      _source: "pricing_page",
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });
