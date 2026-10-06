import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FileText, Download, Loader2, ShieldCheck, Sparkles, Eye, Package } from "lucide-react";
import {
  generateDocument,
  generateDocumentDemo,
  listDocuments,
  getDocumentUrl,
  generateBundle,
} from "@/lib/documents.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({ meta: [{ title: "Documentos auditáveis · Felicidade NR-1" }] }),
  component: DocsPage,
});

type Kind =
  | "drps"
  | "plano_acao"
  | "ra_nr1"
  | "tcle"
  | "comunicado_trab"
  | "pgr_metodologia"
  | "ata_cipa"
  | "controles_implantados"
  | "evolucao";

const CATALOG: {
  kind: Kind;
  title: string;
  desc: string;
  group: "Diagnóstico" | "Plano & Auditoria" | "Compliance & Comunicação";
}[] = [
  {
    kind: "drps",
    group: "Diagnóstico",
    title: "DRPS",
    desc: "Diagnóstico de Riscos Psicossociais com matriz AIHA 5×5 e k-anonimato (n≥5).",
  },
  {
    kind: "controles_implantados",
    group: "Diagnóstico",
    title: "Controles Implantados",
    desc: "Inventário de controles psicossociais existentes (ISO 45003 §8.1.2).",
  },
  {
    kind: "evolucao",
    group: "Diagnóstico",
    title: "Relatório de Evolução",
    desc: "Comparativo entre ciclos com deltas por dimensão — prova de ROI para board/renovação.",
  },
  {
    kind: "plano_acao",
    group: "Plano & Auditoria",
    title: "Plano de Ação NR-1",
    desc: "Hierarquia de controles ISO 45003 com responsáveis e prazos.",
  },
  {
    kind: "ra_nr1",
    group: "Plano & Auditoria",
    title: "RA-NR1",
    desc: "Relatório de Análise consolidado para PGR e auditoria do MTE.",
  },
  {
    kind: "ata_cipa",
    group: "Plano & Auditoria",
    title: "ATA CIPA(A)",
    desc: "Registro de reunião com deliberações e plano aprovado pela CIPA.",
  },
  {
    kind: "tcle",
    group: "Compliance & Comunicação",
    title: "TCLE COPSOQ",
    desc: "Termo de Consentimento Livre e Esclarecido (LGPD + CNS 466/2012).",
  },
  {
    kind: "comunicado_trab",
    group: "Compliance & Comunicação",
    title: "Comunicado aos Trabalhadores",
    desc: "Informação dos riscos aos colaboradores (NR-1 §1.5.7.4).",
  },
  {
    kind: "pgr_metodologia",
    group: "Compliance & Comunicação",
    title: "Texto-Modelo PGR",
    desc: "Metodologia e representatividade prontos para colar no PGR.",
  },
];

function fmtBytes(b: number) {
  return b > 1024 * 1024
    ? `${(b / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1024))} KB`;
}

function DocsPage() {
  const list = useServerFn(listDocuments);
  const gen = useServerFn(generateDocument);
  const demo = useServerFn(generateDocumentDemo);
  const sign = useServerFn(getDocumentUrl);
  const bundle = useServerFn(generateBundle);
  const qc = useQueryClient();
  const [cycleId, setCycleId] = useState<string | "">("");
  const [cycles, setCycles] = useState<Array<{ id: string; name: string }>>([]);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [busyDemo, setBusyDemo] = useState<Kind | null>(null);
  const [busyZip, setBusyZip] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("cycles")
      .select("id, name")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data) {
          setCycles(data);
          if (!cycleId && data[0]) setCycleId(data[0].id);
        }
      });
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: () => list(),
  });

  const mut = useMutation({
    mutationFn: async (k: Kind) => {
      setBusy(k);
      try {
        return await gen({ data: { kind: k, cycleId: cycleId || null } });
      } finally {
        setBusy(null);
      }
    },
    onSuccess: (r) => {
      setToast(`✅ ${r.document.title} gerado · SHA-256 ${r.document.sha256.slice(0, 12)}…`);
      qc.invalidateQueries({ queryKey: ["documents"] });
      setTimeout(() => setToast(null), 5000);
    },
    onError: (e: Error) => setToast(`❌ ${e.message}`),
  });

  async function download(id: string) {
    try {
      const r = await sign({ data: { id } });
      // Fetch the authenticated signed URL in the browser and hand a Blob to
      // a native download anchor. This keeps storage/RLS real and makes the
      // persisted PDF observable as a browser download instead of a popup.
      const response = await fetch(r.url);
      if (!response.ok) throw new Error(`Falha ao baixar o documento (${response.status}).`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `${r.title.replace(/[^a-zA-Z0-9_-]+/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    } catch (e) {
      setToast(`❌ ${(e as Error).message}`);
      setTimeout(() => setToast(null), 5000);
    }
  }

  async function runDemo(k: Kind, title: string) {
    setBusyDemo(k);
    try {
      const r = await demo({ data: { kind: k } });
      const bin = atob(r.base64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const blob = new Blob([buf], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DEMO-${title.replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      window.open(url, "_blank", "noopener");
      setToast(`Demo "${title}" gerado (nao persistido) - SHA-256 ${r.sha256.slice(0, 12)}...`);
      setTimeout(() => setToast(null), 5000);
    } catch (e) {
      setToast(`Erro: ${(e as Error).message}`);
    } finally {
      setBusyDemo(null);
    }
  }
  async function runBundle() {
    if (!cycleId) {
      setToast("Selecione um ciclo para gerar o pacote.");
      setTimeout(() => setToast(null), 4000);
      return;
    }
    setBusyZip(true);
    try {
      const r = await bundle({ data: { cycleId } });
      const bin = atob(r.base64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const blob = new Blob([buf], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.zipName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      qc.invalidateQueries({ queryKey: ["documents"] });
      setToast(
        `📦 Pacote gerado (${r.count} PDFs + manifesto) · SHA-256 ${r.sha256.slice(0, 12)}…`,
      );
      setTimeout(() => setToast(null), 6000);
    } catch (e) {
      setToast(`❌ ${(e as Error).message}`);
      setTimeout(() => setToast(null), 5000);
    } finally {
      setBusyZip(false);
    }
  }

  return (
    <div className="px-6 py-10 sm:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Fábrica de PDFs
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-foreground">
            Documentos auditáveis
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Gere DRPS, Plano de Ação e RA-NR1 com versionamento e <strong>hash SHA-256</strong>.
            Conformidade NR-1 (Portaria MTE 1.419/2024) e ISO 45003.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs uppercase tracking-widest text-muted-foreground">Ciclo</label>
          <select
            value={cycleId}
            onChange={(e) => setCycleId(e.target.value)}
            data-testid="document-cycle-select"
            className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="">Sem ciclo</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {toast && (
        <div
          className="mt-4 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-foreground"
          data-testid="document-toast"
        >
          {toast}
        </div>
      )}

      <section className="mt-6 overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 via-accent/5 to-background p-6 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-elegant">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                Pacote NR-1 consolidado (.zip)
              </h2>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                Um clique gera <strong>DRPS + Controles + Plano de Ação + RA-NR1</strong> do ciclo
                selecionado, com <strong>MANIFEST.json</strong> assinado (SHA-256) — pronto para
                auditoria do MTE.
              </p>
            </div>
          </div>
          <button
            onClick={runBundle}
            disabled={busyZip || !cycleId}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
          >
            {busyZip ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {busyZip ? "Gerando pacote…" : "Exportar ZIP do ciclo"}
          </button>
        </div>
      </section>

      {(["Diagnóstico", "Plano & Auditoria", "Compliance & Comunicação"] as const).map((group) => (
        <section key={group} className="mt-10">
          <h2 className="font-display text-lg font-semibold text-foreground">{group}</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {CATALOG.filter((c) => c.group === group).map((c) => (
              <article
                key={c.kind}
                className="rounded-3xl border border-border bg-card p-6 shadow-soft"
              >
                <div className="flex items-start justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-primary text-primary-foreground">
                    <FileText className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                    <ShieldCheck className="h-3 w-3" /> SHA-256
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold text-foreground">
                  {c.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{c.desc}</p>
                <div className="mt-5 grid grid-cols-[1fr_auto] gap-2">
                  <button
                    onClick={() => mut.mutate(c.kind)}
                    disabled={busy !== null || busyDemo !== null}
                    data-testid={`generate-document-${c.kind}`}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
                  >
                    {busy === c.kind ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {busy === c.kind ? "Gerando…" : "Gerar versão"}
                  </button>
                  <button
                    onClick={() => runDemo(c.kind, c.title)}
                    disabled={busy !== null || busyDemo !== null}
                    title="Gerar PDF de demonstração com identidade do Instituto (não persiste)"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 px-3 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-60"
                  >
                    {busyDemo === c.kind ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    Demo
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="mt-12">
        <h2 className="font-display text-2xl font-semibold text-foreground">Versões emitidas</h2>
        <p className="text-sm text-muted-foreground">
          Cada PDF é selado com hash SHA-256 e armazenado de forma privada por organização.
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Documento</th>
                <th className="px-4 py-3 text-left">Versão</th>
                <th className="px-4 py-3 text-left">SHA-256</th>
                <th className="px-4 py-3 text-left">Tamanho</th>
                <th className="px-4 py-3 text-left">Emitido</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Carregando…
                  </td>
                </tr>
              )}
              {!isLoading && (data?.documents ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Nenhum documento emitido ainda.
                  </td>
                </tr>
              )}
              {(data?.documents ?? []).map((d: any) => (
                <tr
                  key={d.id}
                  data-testid="document-row"
                  data-document-title={d.title}
                  data-document-cycle={d.cycle_id ?? ""}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 font-medium text-foreground">{d.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">v{d.version}</td>
                  <td
                    className="px-4 py-3 font-mono text-[11px] text-muted-foreground"
                    title={d.sha256}
                  >
                    {d.sha256.slice(0, 16)}…
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{fmtBytes(d.byte_size)}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(d.created_at).toLocaleString("pt-BR")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => download(d.id)}
                      data-testid="download-document"
                      className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/40"
                    >
                      <Download className="h-3 w-3" /> Baixar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
