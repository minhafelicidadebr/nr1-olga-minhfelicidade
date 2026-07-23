import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isNewSupabaseApiKey(supabaseKey) && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

const submitLeadSchema = z.object({
  email: z.string().trim().email({ message: "E-mail inválido" }).max(255),
  organizationName: z.string().trim().max(255).optional(),
  headcount: z.number().int().min(0).optional(),
  sector: z.string().trim().max(120).optional(),
  planInterest: z.string().trim().max(120).optional(),
});

export const submitLead = createServerFn({ method: "POST" })
  .inputValidator((input) => submitLeadSchema.parse(input))
  .handler(async ({ data }) => {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      throw new Error("Configuração do backend incompleta");
    }

    const supabasePublic = createClient<Database>(url, key, {
      global: { fetch: createSupabaseFetch(key) },
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabasePublic.rpc("submit_lead", {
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
