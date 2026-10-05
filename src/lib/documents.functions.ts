// Server functions to generate, list and sign download URLs for auditable PDFs.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rpcArgsWithNulls } from "@/lib/supabase-rpc-args";
import { loadDocumentActions, toDocumentActions, type GroActionRow } from "@/lib/gro/actions";

/**
 * Minimal synthetic GroActionRow for demo documents — only the fields
 * toDocumentActions reads matter; the rest carry inert placeholders.
 */
function demoAction(
  fields: Pick<
    GroActionRow,
    "title" | "dimension_label" | "control_hierarchy" | "status" | "owner_name" | "due_date"
  > & { review_date?: string },
): GroActionRow {
  return {
    id: "demo",
    organization_id: "demo",
    cycle_id: "demo",
    signal_id: "demo",
    approved_review_id: "demo",
    dimension_position: 0,
    dimension_key: "demo",
    risk_classification: null,
    description: "",
    resources: "",
    effectiveness_criterion: "",
    review_date: fields.review_date ?? fields.due_date,
    version: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    latest_effectiveness_result: null,
    latest_effectiveness_at: null,
    next_review_date: null,
    ...fields,
  };
}

const KindSchema = z.enum([
  "drps",
  "plano_acao",
  "ra_nr1",
  "tcle",
  "comunicado_trab",
  "pgr_metodologia",
  "ata_cipa",
  "controles_implantados",
  "evolucao",
]);

export const generateDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        kind: KindSchema,
        cycleId: z.string().uuid().optional().nullable(),
      })
      .parse(input),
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

    let cycle: {
      name: string;
      instrument: string;
      opens_at: string | null;
      closes_at: string | null;
    } | null = null;
    if (data.cycleId) {
      const { data: c, error: cycleError } = await supabase
        .from("cycles")
        .select("name, instrument, opens_at, closes_at")
        .eq("id", data.cycleId)
        .eq("organization_id", orgId)
        .maybeSingle();
      if (cycleError) throw new Error(cycleError.message);
      // Never fall back to an org-wide document when the requested cycle is
      // not this org's: that would mix other cycles' actions into it.
      if (!c) throw new Error("Ciclo não encontrado.");
      cycle = c;
    }

    // O-XL deliberately does not export automatic risk decisions. Frozen signals
    // are consumed by the operational UI and qualified-human review workflow.
    const risks: any[] = [];
    // Governed GRO actions (P2.1): this cycle only, or the whole org when the
    // document is not tied to a cycle. Read errors abort generation.
    const actions = await loadDocumentActions(supabase, orgId, data.cycleId ?? null);

    // Controls (declared) — used by `controles_implantados`
    const { data: ctrlRows } = await supabase
      .from("org_controls")
      .select(
        "custom_label, custom_dimensions, control_key, control_catalog(title, category, dimensions)",
      )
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
    const { data: ver } = await supabase.rpc(
      "next_document_version",
      rpcArgsWithNulls("next_document_version", ["_cycle"], {
        _org: orgId,
        _kind: data.kind as never,
        _cycle: data.cycleId ?? null,
      }),
    );
    const version = (ver as number) ?? 1;

    // Evolution data (for "evolucao" kind) — compare current cycle vs previous
    const evolution = null;

    const { bytes, sha256 } = await buildPdf({
      kind: data.kind,
      organization: { name: org.name, cnpj: org.cnpj ?? null, sector: org.sector ?? null },
      cycle: cycle
        ? {
            name: cycle.name,
            instrument: cycle.instrument,
            opens_at: cycle.opens_at,
            closes_at: cycle.closes_at,
          }
        : null,
      riskRows: (risks ?? []).map((r: any) => ({
        dimension: r.dimension,
        mean_score: Number(r.mean_score),
        probability: r.probability,
        severity: r.severity,
        risk_level: r.risk_level,
        n_responses: r.n_responses,
        unit: r.unit_id ? (unitMap.get(r.unit_id) ?? null) : null,
      })),
      actions,
      controls,
      evolution,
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
      evolucao: "Relatório de Evolução",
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
        kind: data.kind as never,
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

    // Trilha forense — hash-chain calculado no banco (Onda 2, §6.6).
    try {
      await supabase.rpc(
        "append_audit_event",
        rpcArgsWithNulls("append_audit_event", ["_entity_id"], {
          _event_type: "document.generated",
          _entity: "documents",
          _entity_id: row?.id ?? null,
          _payload: { kind: data.kind, version, sha256, title },
        }),
      );
    } catch {
      /* non-fatal */
    }

    return { ok: true, document: row };
  });

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: prof } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();
    if (!prof?.organization_id) return { documents: [] };
    const { data } = await supabase
      .from("documents")
      .select("id, kind, title, version, sha256, byte_size, cycle_id, created_at")
      .eq("organization_id", prof.organization_id)
      .order("created_at", { ascending: false });
    return { documents: data ?? [] };
  });

export const generateDocumentDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ kind: KindSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { buildPdf } = await import("./pdf-builder.server");

    const { data: prof } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", userId)
      .maybeSingle();
    let org = {
      name: "Empresa Demonstracao Ltda",
      cnpj: "12.345.678/0001-90",
      sector: "Servicos / Tecnologia",
    };
    if (prof?.organization_id) {
      const { data: o } = await supabase
        .from("organizations")
        .select("name, cnpj, sector")
        .eq("id", prof.organization_id)
        .maybeSingle();
      if (o) org = { name: o.name, cnpj: o.cnpj ?? "—", sector: o.sector ?? "—" };
    }

    // Demo documents contain only illustrative controls/actions. They never fabricate
    // a COPSOQ score, probability, severity, classification, or cycle delta.
    const riskRows: any[] = [];
    // Illustrative rows run through the SAME toDocumentActions path as real
    // documents, so demo output uses the canonical labels and phase-aware
    // deadline cell (implementation vs effectiveness) identically.
    const actions = toDocumentActions([
      demoAction({
        title: "Reduzir reunioes recorrentes em 30%",
        dimension_label: "Demandas quantitativas",
        control_hierarchy: "engineering_organizational",
        status: "in_progress",
        owner_name: "Diretoria de Operacoes",
        due_date: "2026-08-30",
      }),
      demoAction({
        title: "Treinamento NR-1 para liderancas",
        dimension_label: "Apoio social",
        control_hierarchy: "administrative",
        status: "planned",
        owner_name: "RH",
        due_date: "2026-07-15",
      }),
      demoAction({
        title: "Canal de denuncia anonimo (ouvidoria externa)",
        dimension_label: "Assedio moral",
        control_hierarchy: "elimination",
        status: "closed",
        owner_name: "Compliance",
        due_date: "2026-05-01",
      }),
      demoAction({
        title: "Politica de desconexao apos expediente",
        dimension_label: "Conflito trabalho-vida",
        control_hierarchy: "administrative",
        status: "implemented",
        owner_name: "RH",
        due_date: "2026-09-10",
        review_date: "2026-10-20",
      }),
    ]);
    const controls = [
      {
        label: "Politica de prevencao ao assedio",
        category: "administrativo",
        dimensions: ["Assedio moral", "Justica organizacional"],
      },
      {
        label: "Programa de saude mental EAP",
        category: "engenharia",
        dimensions: ["Saude geral", "Demandas emocionais"],
      },
      {
        label: "Pesquisa de clima trimestral",
        category: "administrativo",
        dimensions: ["Apoio social"],
      },
    ];

    const { bytes, sha256 } = await buildPdf({
      kind: data.kind,
      organization: org,
      cycle: {
        name: "Ciclo Demonstracao 2026",
        instrument: "COPSOQ II Medio",
        opens_at: null,
        closes_at: null,
      },
      riskRows,
      actions,
      controls,
      evolution: null,
      version: 0,
      generatedBy: userId,
      demo: true,
    });

    // Base64 for client download (avoids storage write)
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const base64 = btoa(bin);
    return { base64, sha256, byteSize: bytes.byteLength };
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

// Sprint — Exportação ZIP consolidada por ciclo (DRPS + Controles + Plano + RA-NR1 + manifest)
const BundleKinds = ["drps", "controles_implantados", "plano_acao", "ra_nr1"] as const;
const BUNDLE_TITLES: Record<(typeof BundleKinds)[number], string> = {
  drps: "DRPS",
  controles_implantados: "Controles_Implantados",
  plano_acao: "Plano_Acao_NR1",
  ra_nr1: "RA-NR1",
};

export const generateBundle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ cycleId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { buildPdf } = await import("./pdf-builder.server");
    const { zipSync, strToU8 } = await import("fflate");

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

    const { data: cyc, error: cycleError } = await supabase
      .from("cycles")
      .select("name, instrument, opens_at, closes_at")
      .eq("id", data.cycleId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (cycleError) throw new Error(cycleError.message);
    if (!cyc) throw new Error("Ciclo não encontrado.");

    // Bundles do not include legacy automatic risk decisions. They remain
    // available only for governed action/control material until human review is exported.
    const risks: any[] = [];
    // Governed GRO actions of THIS cycle only (P2.1). Read errors abort the bundle.
    const [actions, { data: ctrlRows }] = await Promise.all([
      loadDocumentActions(supabase, orgId, data.cycleId),
      supabase
        .from("org_controls")
        .select(
          "custom_label, custom_dimensions, control_key, control_catalog(title, category, dimensions)",
        )
        .eq("organization_id", orgId),
    ]);

    const controls = (ctrlRows ?? []).map((r: any) => ({
      label: r.control_catalog?.title ?? r.custom_label ?? r.control_key ?? "—",
      category: r.control_catalog?.category ?? "personalizado",
      dimensions: (r.control_catalog?.dimensions ?? r.custom_dimensions ?? []) as string[],
    }));

    const unitIds = Array.from(new Set((risks ?? []).map((r: any) => r.unit_id).filter(Boolean)));
    const unitMap = new Map<string, string>();
    if (unitIds.length) {
      const { data: us } = await supabase.from("units").select("id, name").in("id", unitIds);
      (us ?? []).forEach((u: any) => unitMap.set(u.id, u.name));
    }

    const riskRows = (risks ?? []).map((r: any) => ({
      dimension: r.dimension,
      mean_score: Number(r.mean_score),
      probability: r.probability,
      severity: r.severity,
      risk_level: r.risk_level,
      n_responses: r.n_responses,
      unit: r.unit_id ? (unitMap.get(r.unit_id) ?? null) : null,
    }));

    const files: Record<string, Uint8Array> = {};
    const manifest: Array<{ kind: string; file: string; sha256: string; bytes: number }> = [];
    const orgInfo = { name: org.name, cnpj: org.cnpj ?? null, sector: org.sector ?? null };
    const cycleInfo = {
      name: cyc.name,
      instrument: cyc.instrument,
      opens_at: cyc.opens_at,
      closes_at: cyc.closes_at,
    };

    for (const kind of BundleKinds) {
      const { data: ver } = await supabase.rpc("next_document_version", {
        _org: orgId,
        _kind: kind,
        _cycle: data.cycleId,
      });
      const version = (ver as number) ?? 1;
      const { bytes, sha256 } = await buildPdf({
        kind,
        organization: orgInfo,
        cycle: cycleInfo,
        riskRows,
        actions,
        controls,
        version,
        generatedBy: userId,
      });
      const fname = `${BUNDLE_TITLES[kind]}_v${version}.pdf`;
      files[fname] = bytes;
      manifest.push({ kind, file: fname, sha256, bytes: bytes.byteLength });

      // Persist each so trilha forense reflete o pacote
      const path = `${orgId}/${kind}/${version}-${Date.now()}.pdf`;
      const { error: upErr } = await supabase.storage
        .from("documents")
        .upload(path, bytes, { contentType: "application/pdf", upsert: false });
      if (!upErr) {
        await supabase.from("documents").insert({
          organization_id: orgId,
          cycle_id: data.cycleId,
          kind,
          version,
          title: `${BUNDLE_TITLES[kind].replace(/_/g, " ")} v${version}`,
          storage_path: path,
          sha256,
          byte_size: bytes.byteLength,
          generated_by: userId,
        });
      }
    }

    const manifestJson = JSON.stringify(
      {
        organization: orgInfo,
        cycle: cycleInfo,
        generated_at: new Date().toISOString(),
        generated_by: userId,
        standard: "NR-1 (Portaria MTE 1.419/2024) + ISO 45003",
        documents: manifest,
      },
      null,
      2,
    );
    files["MANIFEST.json"] = strToU8(manifestJson);
    files["LEIA-ME.txt"] = strToU8(
      `Pacote consolidado NR-1\nOrganizacao: ${orgInfo.name}\nCiclo: ${cycleInfo.name}\n\n` +
        manifest.map((m) => `- ${m.file}  SHA-256: ${m.sha256}`).join("\n") +
        `\n\nEmitido em ${new Date().toISOString()}\n`,
    );

    const zipBytes = zipSync(files, { level: 6 });
    const bundleDigest = await crypto.subtle.digest("SHA-256", zipBytes);
    const bundleSha = Array.from(new Uint8Array(bundleDigest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    // Audit trilha forense — hash-chain calculado no banco (Onda 2, §6.6).
    try {
      await supabase.rpc("append_audit_event", {
        _event_type: "bundle.generated",
        _entity: "documents",
        _entity_id: data.cycleId,
        _payload: { cycle: cyc.name, sha256: bundleSha, files: manifest },
      });
    } catch {
      /* non-fatal */
    }

    let bin = "";
    for (let i = 0; i < zipBytes.length; i++) bin += String.fromCharCode(zipBytes[i]);
    const base64 = btoa(bin);
    const cycleSlug = cyc.name.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40) || "ciclo";
    const zipName = `NR1_${orgInfo.name.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40)}_${cycleSlug}.zip`;
    return {
      base64,
      zipName,
      sha256: bundleSha,
      byteSize: zipBytes.byteLength,
      count: BundleKinds.length,
    };
  });
