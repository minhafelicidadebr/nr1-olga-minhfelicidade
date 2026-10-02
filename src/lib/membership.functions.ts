// Membership invites — RBAC por convite (server functions).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MembershipInvite = {
  id: string;
  email: string;
  role: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
};

export const createMembershipInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        organizationId: z.string().uuid(),
        email: z.string().email().max(200),
        role: z.enum(["owner", "admin", "dpo", "manager", "viewer"]),
        expiresDays: z.number().int().min(1).max(30).default(7),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: id, error } = await supabase.rpc("create_membership_invite", {
      _org_id: data.organizationId,
      _email: data.email,
      _role: data.role,
      _expires_days: data.expiresDays,
    });
    if (error) throw new Error(error.message);
    return { id: id as string };
  });

export const acceptMembershipInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ token: z.string().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.rpc("accept_membership_invite", { _token: data.token });
    if (error) throw new Error(error.message);
    return { accepted: true };
  });

export const listMembershipInvites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ organizationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase.rpc("list_membership_invites", {
      _org_id: data.organizationId,
    });
    if (error) throw new Error(error.message);
    // Generator types RETURNS TABLE columns as non-null; accepted_at is NULL until accepted.
    return (rows ?? []) as MembershipInvite[];
  });
