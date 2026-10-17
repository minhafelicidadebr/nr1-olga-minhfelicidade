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

  const docs: any[] = data?.documents ?? [];
  const GROUPS = ["Diagnóstico", "Plano & Auditoria", "Compliance & Comunicação"] as const;
  const kindOf = (d: any): Kind | undefined =>
    d.kind ?? CATALOG.find((c) => d.title?.toLowerCase().includes(c.title.toLowerCase()))?.kind;
  const countByKind = (k: Kind) => docs.filter((d) => kindOf(d) === k).length;
  const covered = CATALOG.filter((c) => countByKind(c.kind) > 0).length;
  const coverage = Math.round((covered / CATALOG.length) * 100);
  const groupStats = GROUPS.map((g) => {
    const items = CATALOG.filter((c) => c.group === g);
    const emitted = items.reduce((s, c) => s + countByKind(c.kind), 0);
    const done = items.filter((c) => countByKind(c.kind) > 0).length;
    return { g, total: items.length, done, emitted };
  });
  const maxEmitted = Math.max(1, ...groupStats.map((s) => s.emitted));
  const totalBytes = docs.reduce((s, d) => s + (d.byte_size ?? 0), 0);
  const last = docs[0];
  const [filter, setFilter] = useState<(typeof GROUPS)[number] | "Todos">("Todos");
  const [q, setQ] = useState("");
  const visibleDocs = docs.filter((d) => {
    const k = kindOf(d);
    const g = CATALOG.find((c) => c.kind === k)?.group;
    return (filter === "Todos" || g === filter) && d.title.toLowerCase().includes(q.toLowerCase());
  });
  const groupTone: Record<string, string> = {
    Diagnóstico: "bg-primary/10 text-primary border-primary/30",
    "Plano & Auditoria": "bg-accent/15 text-accent-foreground border-accent/40",
    "Compliance & Comunicação": "bg-success/10 text-success border-success/30",
  };
  const disabled = busy !== null || busyDemo !== null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-8 lg:py-10">
      {/* Masthead */}
      <header className="dashboard-masthead relative overflow-hidden rounded-3xl bg-ink p-6 text-primary-foreground shadow-elegant sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-accent">
              Biblioteca institucional · NR-1
            </p>
            <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Documentos auditáveis
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-primary-foreground/75">
              Gere, versione e baixe as evidências da sua gestão psicossocial. Cada PDF é selado com
              SHA-256 e segue NR-1 (Portaria MTE 1.419/2024) e ISO 45003.
            </p>
          </div>
          <div className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 p-4 backdrop-blur">
            <label className="text-[11px] font-semibold uppercase tracking-widest text-primary-foreground/70">
              Ciclo de referência
            </label>
            <select
              value={cycleId}
              onChange={(e) => setCycleId(e.target.value)}
              data-testid="document-cycle-select"
              className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground"
            >
              <option value="">Sem ciclo</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={runBundle}
              disabled={busyZip || !cycleId}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {busyZip ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Package className="h-4 w-4" />
              )}
              {busyZip ? "Gerando pacote…" : "Exportar pacote ZIP do ciclo"}
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div
          role="status"
          className="rounded-2xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-foreground"
          data-testid="document-toast"
        >
          {toast}
        </div>
      )}

      {/* KPIs + chart */}
      <section className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="grid grid-cols-2 gap-4">
          {[
            {
              l: "Cobertura do catálogo",
              v: `${coverage}%`,
              h: `${covered} de ${CATALOG.length} tipos emitidos`,
            },
            { l: "Versões emitidas", v: String(docs.length), h: "Todas com hash SHA-256" },
            { l: "Volume armazenado", v: fmtBytes(totalBytes), h: "Privado por organização" },
            {
              l: "Última emissão",
              v: last ? new Date(last.created_at).toLocaleDateString("pt-BR") : "—",
              h: last ? last.title : "Nenhuma ainda",
            },
          ].map((k) => (
            <div key={k.l} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                {k.l}
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-foreground">{k.v}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground" title={k.h}>
                {k.h}
              </p>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-soft">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Evidências por eixo
            </h2>
            <span className="text-xs text-muted-foreground">tipos cobertos · versões</span>
          </div>
          <div className="mt-5 space-y-4">
            {groupStats.map((s) => (
              <div key={s.g}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-foreground">{s.g}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {s.done}/{s.total} · {s.emitted} {s.emitted === 1 ? "versão" : "versões"}
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-primary transition-all duration-700"
                    style={{ width: `${Math.max(4, (s.done / s.total) * 100)}%` }}
                  />
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted/60">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${(s.emitted / maxEmitted) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Catalog table */}
      <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl font-semibold text-foreground">
            Catálogo de documentos
          </h2>
          <p className="text-sm text-muted-foreground">
            “Gerar versão” registra um PDF oficial; “Demo” mostra uma amostra sem salvar.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left sm:px-6">Documento</th>
                <th className="px-4 py-3 text-left">Finalidade</th>
                <th className="px-4 py-3 text-center">Versões</th>
                <th className="px-5 py-3 text-right sm:px-6">Ações</th>
              </tr>
            </thead>
            {GROUPS.map((group) => (
              <tbody key={group}>
                <tr className="bg-secondary/40">
                  <td colSpan={4} className="px-5 py-2 sm:px-6">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${groupTone[group]}`}
                    >
                      {group}
                    </span>
                  </td>
                </tr>
                {CATALOG.filter((c) => c.group === group).map((c) => {
                  const n = countByKind(c.kind);
                  return (
                    <tr
                      key={c.kind}
                      className="border-t border-border transition-colors hover:bg-primary/5"
                    >
                      <td className="px-5 py-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-foreground">{c.title}</p>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-success">
                              <ShieldCheck className="h-3 w-3" /> SHA-256
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-sm px-4 py-4 text-muted-foreground">{c.desc}</td>
                      <td className="px-4 py-4 text-center">
                        <span
                          className={`inline-flex min-w-8 justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${n ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}
                        >
                          {n}
                        </span>
                      </td>
                      <td className="px-5 py-4 sm:px-6">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => runDemo(c.kind, c.title)}
                            disabled={disabled}
                            title="PDF de demonstração com identidade do Instituto (não salva)"
                            className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-60"
                          >
                            {busyDemo === c.kind ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                            Demo
                          </button>
                          <button
                            onClick={() => mut.mutate(c.kind)}
                            disabled={disabled}
                            data-testid={`generate-document-${c.kind}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-elegant transition hover:opacity-95 disabled:opacity-60"
                          >
                            {busy === c.kind ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {busy === c.kind ? "Gerando…" : "Gerar versão"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      {/* Emitted versions */}
      <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-foreground">Versões emitidas</h2>
            <p className="text-sm text-muted-foreground">
              Histórico selado e armazenado de forma privada.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar documento…"
              aria-label="Buscar documento"
              className="w-44 rounded-full border border-border bg-background px-3 py-1.5 text-sm text-foreground"
            />
            {(["Todos", ...GROUPS] as const).map((g) => (
              <button
                key={g}
                onClick={() => setFilter(g)}
                aria-pressed={filter === g}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${filter === g ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-primary/40"}`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left sm:px-6">Documento</th>
                <th className="px-4 py-3 text-left">Versão</th>
                <th className="px-4 py-3 text-left">SHA-256</th>
                <th className="px-4 py-3 text-right">Tamanho</th>
                <th className="px-4 py-3 text-left">Emitido</th>
                <th className="px-5 py-3 sm:px-6" />
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Carregando…
                  </td>
                </tr>
              )}
              {!isLoading && visibleDocs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {docs.length
                      ? "Nenhum documento para este filtro."
                      : "Nenhum documento emitido ainda. Comece pelo DRPS no catálogo acima."}
                  </td>
                </tr>
              )}
              {visibleDocs.map((d: any) => {
                const g = CATALOG.find((c) => c.kind === kindOf(d))?.group;
                return (
                  <tr
                    key={d.id}
                    data-testid="document-row"
                    data-document-title={d.title}
                    data-document-cycle={d.cycle_id ?? ""}
                    className="border-t border-border transition-colors even:bg-muted/20 hover:bg-primary/5"
                  >
                    <td className="px-5 py-3 sm:px-6">
                      <p className="font-medium text-foreground">{d.title}</p>
                      {g && (
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2 py-0 text-[10px] font-semibold ${groupTone[g]}`}
                        >
                          {g}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground">
                        v{d.version}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 font-mono text-[11px] text-muted-foreground"
                      title={d.sha256}
                    >
                      {d.sha256.slice(0, 16)}…
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {fmtBytes(d.byte_size)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(d.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td className="px-5 py-3 text-right sm:px-6">
                      <button
                        onClick={() => download(d.id)}
                        data-testid="download-document"
                        className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-primary hover:text-primary"
                      >
                        <Download className="h-3 w-3" /> Baixar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
