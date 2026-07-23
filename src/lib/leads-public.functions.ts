import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
    // Public form: no auth middleware. Use service role client to call the RPC.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error } = await supabaseAdmin.rpc("submit_lead", {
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
