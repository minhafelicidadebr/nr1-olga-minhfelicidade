// SCIENTIFIC_GOVERNANCE_ZERO_CONSOLE — admin-side server functions.
// Authorization is enforced by the database (platform-admin check inside
// each SECURITY DEFINER RPC); these server functions only repass the
// authenticated call, same pattern as src/lib/scientific-review-links.functions.ts
// and src/lib/leads.functions.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rpcArgsWithNulls } from "@/lib/supabase-rpc-args";

export type MethodologicalRationaleState = {
  governance_document_id: string | null;
  version: string | null;
  status: string | null;
  reference: string | null;
  effective_at: string | null;
  release_hash: string | null;
};

export type LicenseDecisionStatus = "PENDING" | "PERMITTED" | "RESTRICTED" | "NOT_PERMITTED";

export type LicenseDecisionState = {
  id: string;
  status: LicenseDecisionStatus;
  evidence_reference: string | null;
  notes: string | null;
  decision_at: string;
  superseded_at: string | null;
};

export const getMethodologicalRationaleState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ instrumentVersionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const source = supabase as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
    const { data: rawRows, error } = await source.rpc("get_methodological_rationale_state", {
      _instrument_version_id: data.instrumentVersionId,
    });
    if (error) throw new Error(error.message);
    // Generator types RETURNS TABLE columns as non-null; SQL may return NULLs.
    const rows = rawRows as MethodologicalRationaleState[] | null;
    const row: MethodologicalRationaleState | null = rows?.[0] ?? null;
    return row;
  });

export const registerMethodologicalRationale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        instrumentVersionId: z.string().uuid(),
        version: z.string().trim().min(1).max(200),
        reference: z.string().trim().min(1).max(2000),
        expectedReleaseHash: z.string().trim().min(1),
        confirm: z.literal(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const source = supabase as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
    const { data: documentId, error } = await source.rpc(
      "register_methodological_rationale",
      // _organization_id NULL = platform-level rationale (per-type CHECK in SQL).
      rpcArgsWithNulls("register_methodological_rationale", ["_organization_id"], {
        _instrument_version_id: data.instrumentVersionId,
        _organization_id: null,
        _version: data.version,
        _reference: data.reference,
        _expected_release_hash: data.expectedReleaseHash,
        _confirm: data.confirm,
      }),
    );
    if (error) throw new Error(error.message);
    return { governanceDocumentId: documentId };
  });

export const listLicenseDecisionHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ instrumentVersionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const source = supabase as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
    const { data: rawRows, error } = await source.rpc("list_license_decisions", {
      _instrument_version_id: data.instrumentVersionId,
    });
    if (error) throw new Error(error.message);
    const rows = rawRows as LicenseDecisionState[] | null;
    const history: LicenseDecisionState[] = rows ?? [];
    return history;
  });

export const recordLicenseDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        instrumentVersionId: z.string().uuid(),
        status: z.enum(["PENDING", "PERMITTED", "RESTRICTED", "NOT_PERMITTED"]),
        evidenceReference: z.string().trim().max(2000).optional(),
        notes: z.string().trim().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: decisionId, error } = await supabase.rpc(
      "record_license_decision",
      rpcArgsWithNulls("record_license_decision", ["_evidence_reference", "_notes"], {
        _instrument_version_id: data.instrumentVersionId,
        _status: data.status,
        _evidence_reference: data.evidenceReference ?? null,
        _notes: data.notes ?? null,
      }),
    );
    if (error) throw new Error(error.message);
    return { licenseDecisionId: decisionId };
  });
