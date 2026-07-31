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
      const { data: c } = await supabase
        .from("cycles")
        .select("name, instrument, opens_at, closes_at")
        .eq("id", data.cycleId)
        .maybeSingle();
      cycle = c ?? null;
    }

    const [{ data: risks }, { data: actions }] = await Promise.all([
      data.cycleId
        ? supabase
            .from("risk_scores")
            .select(
              "dimension, mean_score, probability, severity, risk_level, n_responses, unit_id",
            )
            .eq("cycle_id", data.cycleId)
            .order("risk_level", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      supabase
        .from("action_items")
        .select("title, dimension, control_level, status, owner_name, due_date")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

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
    const { data: ver } = await supabase.rpc("next_document_version", {
      _org: orgId,
      _kind: data.kind as never,
      _cycle: (data.cycleId ?? null) as any,
    });
    const version = (ver as number) ?? 1;

    // Evolution data (for "evolucao" kind) — compare current cycle vs previous
    let evolution: {
      cycleAName: string;
      cycleBName: string;
      rows: { dimension: string; before: number; after: number; delta: number }[];
      summary: { improved: number; stable: number; worsened: number; avgDelta: number };
    } | null = null;

    if (data.kind === "evolucao" && data.cycleId) {
      // Find previous cycle
      const { data: allCycles } = await supabase
        .from("cycles")
        .select("id, name")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: true });
      const idx = (allCycles ?? []).findIndex((c2: any) => c2.id === data.cycleId);
      if (idx > 0) {
        const prevCycle = (allCycles ?? [])[idx - 1] as { id: string; name: string };
        const { data: prevRisks } = await supabase
          .from("risk_scores")
          .select("dimension, mean_score, unit_id")
          .eq("cycle_id", prevCycle.id);

        // Compute avg by dimension for each cycle
        function avgByDim(list: any[]) {
          const byDim = new Map<string, number[]>();
          for (const s of list ?? []) {
            const arr = byDim.get(s.dimension) ?? [];
            arr.push(Number(s.mean_score));
            byDim.set(s.dimension, arr);
          }
          const out = new Map<string, number>();
          for (const [d, vals] of byDim) {
            out.set(d, vals.reduce((a: number, v: number) => a + v, 0) / vals.length);
          }
          return out;
        }

        const mapA = avgByDim(prevRisks ?? []);
        const mapB = avgByDim(risks ?? []);
        const allDims = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();

        const rows = allDims
          .map((d) => {
            const a = mapA.get(d);
            const b = mapB.get(d);
            if (a == null || b == null) return null;
            return { dimension: d, before: a, after: b, delta: b - a };
          })
          .filter(
            (r): r is { dimension: string; before: number; after: number; delta: number } =>
              r !== null,
          );
        rows.sort((x, y) => y.delta - x.delta);

        const improved = rows.filter((r) => r.delta < -1).length;
        const worsened = rows.filter((r) => r.delta > 1).length;
        const stable = rows.length - improved - worsened;
        const avgDelta = rows.length > 0 ? rows.reduce((a, r) => a + r.delta, 0) / rows.length : 0;

        evolution = {
          cycleAName: prevCycle.name,
          cycleBName: cycle?.name ?? "Ciclo atual",
          rows,
          summary: { improved, stable, worsened, avgDelta },
        };
      }
    }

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
      actions: actions ?? [],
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
      await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<unknown>)(
        "append_audit_event",
        {
          _event_type: "document.generated",
          _entity: "documents",
          _entity_id: row?.id ?? null,
          _payload: { kind: data.kind, version, sha256, title },
        },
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

    // Rich synthetic data so every section renders
    const dims = [
      "Demandas quantitativas",
      "Demandas emocionais",
      "Influencia no trabalho",
      "Apoio social",
      "Justica organizacional",
      "Conflito trabalho-vida",
      "Assedio moral",
      "Saude geral",
    ];
    const units = ["Operacoes", "Comercial", "Engenharia", "RH"];
    const riskRows = dims.map((d, i) => ({
      dimension: d,
      mean_score: 28 + ((i * 7) % 55),
      probability: ((i * 2) % 5) + 1,
      severity: i % 2 === 0 ? 4 : 3,
      risk_level: (((i * 2) % 5) + 1) * (i % 2 === 0 ? 4 : 3),
      n_responses: 12 + i * 3,
      unit: units[i % units.length],
    }));
    const actions = [
      {
        title: "Reduzir reunioes recorrentes em 30%",
        dimension: "Demandas quantitativas",
        control_level: "engenharia",
        status: "em_andamento",
        owner_name: "Diretoria de Operacoes",
        due_date: "2026-08-30",
      },
      {
        title: "Treinamento NR-1 para liderancas",
        dimension: "Apoio social",
        control_level: "administrativo",
        status: "planejada",
        owner_name: "RH",
        due_date: "2026-07-15",
      },
      {
        title: "Canal de denuncia anonimo (ouvidoria externa)",
        dimension: "Assedio moral",
        control_level: "eliminacao",
        status: "concluida",
        owner_name: "Compliance",
        due_date: "2026-05-01",
      },
      {
        title: "Politica de desconexao apos expediente",
        dimension: "Conflito trabalho-vida",
        control_level: "administrativo",
        status: "planejada",
        owner_name: "RH",
        due_date: "2026-09-10",
      },
    ];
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
      evolution:
        data.kind === "evolucao"
          ? {
              cycleAName: "Ciclo 1 - Diagnostico Inicial (Jan 2026)",
              cycleBName: "Ciclo 2 - Monitoramento (Jul 2026)",
              rows: dims
                .map((d, i) => ({
                  dimension: d,
                  before: 35 + ((i * 11) % 40),
                  after: 28 + ((i * 7) % 55),
                  delta: 28 + ((i * 7) % 55) - (35 + ((i * 11) % 40)),
                }))
                .sort((a, b) => b.delta - a.delta),
              summary: {
                improved: 5,
                stable: 1,
                worsened: 2,
                avgDelta: -3.2,
              },
            }
          : null,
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

    const { data: cyc } = await supabase
      .from("cycles")
      .select("name, instrument, opens_at, closes_at")
      .eq("id", data.cycleId)
      .maybeSingle();
    if (!cyc) throw new Error("Ciclo não encontrado.");

    const [{ data: risks }, { data: actions }, { data: ctrlRows }] = await Promise.all([
      supabase
        .from("risk_scores")
        .select("dimension, mean_score, probability, severity, risk_level, n_responses, unit_id")
        .eq("cycle_id", data.cycleId)
        .order("risk_level", { ascending: false }),
      supabase
        .from("action_items")
        .select("title, dimension, control_level, status, owner_name, due_date")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(120),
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
        _cycle: data.cycleId as any,
      });
      const version = (ver as number) ?? 1;
      const { bytes, sha256 } = await buildPdf({
        kind,
        organization: orgInfo,
        cycle: cycleInfo,
        riskRows,
        actions: actions ?? [],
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
      await (supabase.rpc as unknown as (fn: string, args: unknown) => Promise<unknown>)(
        "append_audit_event",
        {
          _event_type: "bundle.generated",
          _entity: "documents",
          _entity_id: data.cycleId,
          _payload: { cycle: cyc.name, sha256: bundleSha, files: manifest },
        },
      );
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
