// SCIENTIFIC_REVIEW_LINKS (SRL-1) — admin-side server functions.
// Authorization is enforced by the database (platform-admin check inside
// each SECURITY DEFINER RPC); these server functions only repass the
// authenticated call, same pattern as src/lib/leads.functions.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ScientificReviewState = {
  invite_id: string;
  instrument_version_id: string;
  reviewer_name_hint: string | null;
  reviewer_affiliation_hint: string | null;
  expires_at: string;
  created_at: string;
  submitted_at: string | null;
  revoked_at: string | null;
  invite_release_hash: string;
  current_release_hash: string | null;
  submission_id: string | null;
  reviewer_external_name: string | null;
  reviewer_external_affiliation: string | null;
  reviewer_qualification_category:
    | "occupational_health_researcher"
    | "psychometrics_specialist"
    | "licensed_psychologist"
    | "other_scientific_qualification"
    | null;
  qualification_evidence_reference: string | null;
  decision: "approved" | "request_changes" | "rejected" | null;
  review_checks: Record<string, string> | null;
  justification: string | null;
  attestation_name: string | null;
  attestation_confirmed: boolean | null;
  submission_submitted_at: string | null;
  registered_approval_id: string | null;
  registered_by: string | null;
  registered_at: string | null;
};

type RpcResult<T> = Promise<{ data: T; error: { message: string } | null }>;
type RpcCaller = (fn: string, args?: Record<string, unknown>) => RpcResult<unknown>;

export const listScientificReviewState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ instrumentVersionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await (supabase.rpc as unknown as RpcCaller)(
      "list_scientific_review_state",
      { _instrument_version_id: data.instrumentVersionId },
    );
    if (error) throw new Error(error.message);
    return (rows ?? []) as ScientificReviewState[];
  });

export const createScientificReviewInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        instrumentVersionId: z.string().uuid(),
        reviewerNameHint: z.string().trim().min(1).max(200).optional(),
        reviewerAffiliationHint: z.string().trim().min(1).max(200).optional(),
        expiresInDays: z.number().int().min(1).max(30).default(14),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await (supabase.rpc as unknown as RpcCaller)(
      "create_scientific_review_invite",
      {
        _instrument_version_id: data.instrumentVersionId,
        _reviewer_name_hint: data.reviewerNameHint ?? null,
        _reviewer_affiliation_hint: data.reviewerAffiliationHint ?? null,
        _expires_in_days: data.expiresInDays,
      },
    );
    if (error) throw new Error(error.message);
    const row = (rows as { invite_id: string; raw_token: string; expires_at: string }[])?.[0];
    if (!row) throw new Error("invite_creation_failed");
    return row;
  });

export const revokeScientificReviewInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ inviteId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await (supabase.rpc as unknown as RpcCaller)(
      "revoke_scientific_review_invite",
      { _invite_id: data.inviteId },
    );
    if (error) throw new Error(error.message);
    return { revoked: true };
  });

export const registerScientificReviewSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ submissionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: approvalId, error } = await (supabase.rpc as unknown as RpcCaller)(
      "register_scientific_review_submission",
      { _submission_id: data.submissionId },
    );
    if (error) throw new Error(error.message);
    return { registeredApprovalId: approvalId as string };
  });
