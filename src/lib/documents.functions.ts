// Server functions to generate, list and sign download URLs for auditable PDFs.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const KindSchema = z.enum([
  "drps",
  "plano_acao",
  "ra_nr1",
  "tcle",
  "comunicado_trab",
  "pgr_metodologia",
  "ata_cipa",
  "controles_implantados",
]);

export const generateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      kind: KindSchema,
      cycleId: z.string().uuid().optional().nullable(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { buildPdf } = await import("./pdf-builder.server");

    // Resolve org via current_org() RPC view through profiles
    const { data: prof } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();
    const orgId = prof?.organization_id;
    if (!orgId) throw new Error("Sem organização vinculada.");

    const { data: org } = await supabase
      .from("organizations")
      .select("name, cnpj, sector")
      .eq("id", orgId)
      .maybeSingle();
    if (!org) throw new Error("Organização não encontrada.");

    let cycle: { name: string; instrument: string; opens_at: string | null; closes_at: string | null } | null = null;
    if (data.cycleId) {
      const { data: c } = await supabase
        .from("cycles")
        .select("name, instrument, opens_at, closes_at")
        .eq("id", data.cycleId)
        .maybeSingle();
      cycle = c ?? null;
    }

    const [{ data: risks }, { data: actions }] = await Promise.all([
      data.cycleId
        ? supabase.from("risk_scores")
            .select("dimension, mean_score, probability, severity, risk_level, n_responses, unit_id")
            .eq("cycle_id", data.cycleId)
            .order("risk_level", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      supabase.from("action_items")
        .select("title, dimension, control_level, status, owner_name, due_date")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    // Controls (declared) — used by `controles_implantados`
    const { data: ctrlRows } = await supabase
      .from("org_controls")
      .select("custom_label, custom_dimensions, control_key, control_catalog(title, category, dimensions)")
      .eq("organization_id", orgId);
    const controls = (ctrlRows ?? []).map((r: any) => ({
      label: r.control_catalog?.title ?? r.custom_label ?? r.control_key ?? "—",
      category: r.control_catalog?.category ?? "personalizado",
      dimensions: (r.control_catalog?.dimensions ?? r.custom_dimensions ?? []) as string[],
    }));

    // Resolve unit names
    const unitIds = Array.from(new Set((risks ?? []).map((r: any) => r.unit_id).filter(Boolean)));
    const unitMap = new Map<string, string>();
    if (unitIds.length) {
      const { data: us } = await supabase.from("units").select("id, name").in("id", unitIds);
      (us ?? []).forEach((u: any) => unitMap.set(u.id, u.name));
    }

    // Next version
    const { data: ver } = await supabase.rpc("next_document_version", {
      _org: orgId, _kind: data.kind, _cycle: (data.cycleId ?? null) as any,
    });
    const version = (ver as number) ?? 1;

    const { bytes, sha256 } = await buildPdf({
      kind: data.kind,
      organization: { name: org.name, cnpj: org.cnpj ?? null, sector: org.sector ?? null },
      cycle: cycle ? { name: cycle.name, instrument: cycle.instrument, opens_at: cycle.opens_at, closes_at: cycle.closes_at } : null,
      riskRows: (risks ?? []).map((r: any) => ({
        dimension: r.dimension,
        mean_score: Number(r.mean_score),
        probability: r.probability,
        severity: r.severity,
        risk_level: r.risk_level,
        n_responses: r.n_responses,
        unit: r.unit_id ? unitMap.get(r.unit_id) ?? null : null,
      })),
      actions: actions ?? [],
      controls,
      version,
      generatedBy: userId,
    });

    const titleMap: Record<string, string> = {
      drps: "DRPS",
      plano_acao: "Plano de Ação NR-1",
      ra_nr1: "RA-NR1",
      tcle: "TCLE COPSOQ II",
      comunicado_trab: "Comunicado aos Trabalhadores",
      pgr_metodologia: "Texto-Modelo PGR (Metodologia)",
      ata_cipa: "ATA CIPA(A)",
      controles_implantados: "Controles Implantados",
    };
    const title = `${titleMap[data.kind] ?? data.kind} v${version}`;
    const path = `${orgId}/${data.kind}/${version}-${Date.now()}.pdf`;

    const { error: upErr } = await supabase.storage
      .from("documents")
      .upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (upErr) throw new Error(`Upload falhou: ${upErr.message}`);

    const { data: row, error: insErr } = await supabase
      .from("documents")
      .insert({
        organization_id: orgId,
        cycle_id: data.cycleId ?? null,
        kind: data.kind,
        version,
        title,
        storage_path: path,
        sha256,
        byte_size: bytes.byteLength,
        generated_by: userId,
      })
      .select("id, version, sha256, title, created_at")
      .single();
    if (insErr) throw new Error(insErr.message);

    return { ok: true, document: row };
  });

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase.from("profiles").select("organization_id").eq("id", userId).maybeSingle();
    if (!prof?.organization_id) return { documents: [] };
    const { data } = await supabase
      .from("documents")
      .select("id, kind, title, version, sha256, byte_size, cycle_id, created_at")
      .eq("organization_id", prof.organization_id)
      .order("created_at", { ascending: false });
    return { documents: data ?? [] };
  });

export const getDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: doc } = await supabase
      .from("documents")
      .select("storage_path, title")
      .eq("id", data.id)
      .maybeSingle();
    if (!doc) throw new Error("Documento não encontrado.");
    const { data: signed, error } = await supabase.storage
      .from("documents")
      .createSignedUrl(doc.storage_path, 60 * 5);
    if (error || !signed) throw new Error(error?.message ?? "Falha ao gerar URL.");
    return { url: signed.signedUrl, title: doc.title };
  });
