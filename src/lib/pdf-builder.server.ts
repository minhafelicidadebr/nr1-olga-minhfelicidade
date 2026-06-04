// Server-only PDF builder for auditable NR-1 documents.
// Uses pdf-lib (pure JS, Worker-safe).
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from "pdf-lib";

export type DocKind =
  | "drps"
  | "plano_acao"
  | "ra_nr1"
  | "tcle"
  | "comunicado_trab"
  | "pgr_metodologia"
  | "ata_cipa"
  | "controles_implantados";

export interface BuildInput {
  kind: DocKind;
  organization: { name: string; cnpj?: string | null; sector?: string | null };
  cycle?: { name: string; instrument: string; opens_at?: string | null; closes_at?: string | null } | null;
  riskRows?: Array<{ dimension: string; mean_score: number; probability: number; severity: number; risk_level: number; n_responses: number; unit?: string | null }>;
  actions?: Array<{ title: string; dimension: string; control_level: string; status: string; owner_name?: string | null; due_date?: string | null }>;
  controls?: Array<{ label: string; category: string; dimensions: string[] }>;
  version: number;
  generatedBy?: string | null;
}

const PRIMARY = rgb(0.18, 0.32, 0.85);
const INK = rgb(0.08, 0.10, 0.16);
const MUTED = rgb(0.42, 0.46, 0.55);
const RULE = rgb(0.85, 0.87, 0.92);

const TITLES: Record<DocKind, string> = {
  drps: "DRPS — Diagnóstico de Riscos Psicossociais",
  plano_acao: "Plano de Ação NR-1 (ISO 45003)",
  ra_nr1: "RA-NR1 — Relatório de Análise",
  tcle: "Termo de Consentimento Livre e Esclarecido — COPSOQ II / NR-1",
  comunicado_trab: "Comunicação de Riscos aos Trabalhadores (NR-1 §1.5.7.4)",
  pgr_metodologia: "Texto-Modelo para PGR — Metodologia & Representatividade",
  ata_cipa: "ATA de Reunião CIPA(A) — Riscos Psicossociais",
  controles_implantados: "Inventário de Controles Implantados — Riscos Psicossociais",
};

interface Ctx { doc: PDFDocument; page: PDFPage; font: PDFFont; bold: PDFFont; y: number; }

function newPage(c: Ctx) {
  c.page = c.doc.addPage([595.28, 841.89]); // A4
  c.y = 800;
  drawHeader(c);
}

function drawHeader(c: Ctx) {
  c.page.drawText("FELICIDADE NR-1", { x: 40, y: 810, size: 9, font: c.bold, color: PRIMARY });
  c.page.drawText("Plataforma de Gestão de Riscos Psicossociais", { x: 40, y: 798, size: 7.5, font: c.font, color: MUTED });
  c.page.drawLine({ start: { x: 40, y: 790 }, end: { x: 555, y: 790 }, thickness: 0.5, color: RULE });
  c.y = 770;
}

function need(c: Ctx, h: number) {
  if (c.y - h < 60) newPage(c);
}

function h1(c: Ctx, t: string) {
  need(c, 30);
  c.page.drawText(t, { x: 40, y: c.y, size: 18, font: c.bold, color: INK });
  c.y -= 26;
}
function h2(c: Ctx, t: string) {
  need(c, 22);
  c.y -= 4;
  c.page.drawText(t, { x: 40, y: c.y, size: 12, font: c.bold, color: PRIMARY });
  c.y -= 16;
}
function p(c: Ctx, t: string, size = 9.5) {
  const max = 90;
  const words = t.split(/\s+/);
  let line = "";
  const lines: string[] = [];
  for (const w of words) {
    if ((line + " " + w).length > max) { lines.push(line); line = w; } else { line = line ? line + " " + w : w; }
  }
  if (line) lines.push(line);
  for (const l of lines) {
    need(c, size + 4);
    c.page.drawText(l, { x: 40, y: c.y, size, font: c.font, color: INK });
    c.y -= size + 4;
  }
}

function table(c: Ctx, headers: string[], rows: string[][], widths: number[]) {
  const xs = [40];
  for (let i = 0; i < widths.length - 1; i++) xs.push(xs[i] + widths[i]);
  need(c, 22);
  c.page.drawRectangle({ x: 40, y: c.y - 4, width: 515, height: 16, color: rgb(0.95, 0.96, 1) });
  headers.forEach((h, i) => c.page.drawText(h, { x: xs[i] + 4, y: c.y, size: 8.5, font: c.bold, color: PRIMARY }));
  c.y -= 18;
  for (const row of rows) {
    need(c, 14);
    row.forEach((cell, i) => {
      const txt = (cell ?? "").toString().slice(0, Math.floor(widths[i] / 5));
      c.page.drawText(txt, { x: xs[i] + 4, y: c.y, size: 8.5, font: c.font, color: INK });
    });
    c.page.drawLine({ start: { x: 40, y: c.y - 3 }, end: { x: 555, y: c.y - 3 }, thickness: 0.3, color: RULE });
    c.y -= 14;
  }
}

function meta(c: Ctx, kv: Array<[string, string]>) {
  for (const [k, v] of kv) {
    need(c, 12);
    c.page.drawText(k, { x: 40, y: c.y, size: 8.5, font: c.bold, color: MUTED });
    c.page.drawText(v, { x: 160, y: c.y, size: 9.5, font: c.font, color: INK });
    c.y -= 13;
  }
}

function footer(c: Ctx, hash: string, pageNum: number, total: number) {
  c.page.drawLine({ start: { x: 40, y: 50 }, end: { x: 555, y: 50 }, thickness: 0.4, color: RULE });
  c.page.drawText(`SHA-256: ${hash}`, { x: 40, y: 38, size: 6.5, font: c.font, color: MUTED });
  c.page.drawText(`Pág. ${pageNum}/${total}`, { x: 510, y: 38, size: 7, font: c.bold, color: MUTED });
  c.page.drawText("Documento auditável conforme NR-1 (Portaria MTE 1.419/2024) e ISO 45003:2021", { x: 40, y: 28, size: 6.5, font: c.font, color: MUTED });
}

const RISK_LABEL = (lvl: number) =>
  lvl <= 4 ? "Trivial" : lvl <= 8 ? "Tolerável" : lvl <= 12 ? "Moderado" : lvl <= 16 ? "Substancial" : "Intolerável";

export async function buildPdf(input: BuildInput): Promise<{ bytes: Uint8Array; sha256: string }> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${TITLES[input.kind]} — ${input.organization.name}`);
  doc.setAuthor("Felicidade NR-1");
  doc.setSubject("Documento auditável NR-1 / ISO 45003");
  doc.setProducer("Felicidade NR-1 PDF Factory");
  doc.setCreator("pdf-lib");

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const c: Ctx = { doc, page: doc.addPage([595.28, 841.89]), font, bold, y: 800 };
  drawHeader(c);

  // Cover info
  h1(c, TITLES[input.kind]);
  p(c, `Organização: ${input.organization.name}${input.organization.cnpj ? ` · CNPJ ${input.organization.cnpj}` : ""}`);
  p(c, `Setor: ${input.organization.sector ?? "—"}`);
  if (input.cycle) p(c, `Ciclo: ${input.cycle.name} · Instrumento: ${input.cycle.instrument.toUpperCase()}`);
  p(c, `Versão do documento: v${input.version} · Emitido em: ${new Date().toLocaleString("pt-BR")}`);

  if (input.kind === "drps") {
    h2(c, "1. Objetivo");
    p(c, "Diagnosticar a exposição a fatores de risco psicossocial mediante instrumento validado (COPSOQ II), com k-anonimato (n≥5) por unidade e dimensão, em conformidade com NR-1 e ISO 45003.");
    h2(c, "2. Resultados por dimensão");
    if (input.riskRows && input.riskRows.length) {
      table(c,
        ["Dimensão", "Unidade", "Média", "Prob.", "Sev.", "Risco", "n"],
        input.riskRows.map(r => [r.dimension, r.unit ?? "—", r.mean_score.toFixed(1), String(r.probability), String(r.severity), `${r.risk_level} (${RISK_LABEL(r.risk_level)})`, String(r.n_responses)]),
        [180, 80, 50, 40, 40, 90, 35],
      );
    } else {
      p(c, "Sem respostas suficientes para divulgação segura (n<5 em todas as células). Reabra o ciclo ou amplie a coleta.");
    }
    h2(c, "3. Método");
    p(c, "Probabilidade derivada de WIDTH_BUCKET invertido sobre escala 0-100 (5 = 0-20, 1 = 81-100). Severidade ponderada por dimensão (3 padrão; 4 para emocional/conflito/assédio). Risco = Prob × Sev (matriz AIHA 5×5).");
  }

  if (input.kind === "plano_acao") {
    h2(c, "1. Hierarquia de controles (ISO 45003 §8.1.2)");
    p(c, "Eliminação → Substituição → Engenharia → Administrativo → EPI/Comportamental. Cada ação é classificada e priorizada por nível de risco residual.");
    h2(c, "2. Ações priorizadas");
    if (input.actions && input.actions.length) {
      table(c,
        ["Ação", "Dimensão", "Controle", "Resp.", "Prazo", "Status"],
        input.actions.map(a => [a.title, a.dimension, a.control_level, a.owner_name ?? "—", a.due_date ?? "—", a.status]),
        [200, 100, 70, 70, 50, 60],
      );
    } else {
      p(c, "Nenhuma ação cadastrada para este ciclo.");
    }
  }

  if (input.kind === "ra_nr1") {
    h2(c, "1. Síntese executiva");
    p(c, `Foram avaliadas ${input.riskRows?.length ?? 0} dimensões com k-anonimato preservado. O presente relatório integra o PGR e atende ao art. 1.5.4 da NR-1 (atualização revisada anualmente).`);
    h2(c, "2. Riscos críticos (≥12)");
    const crit = (input.riskRows ?? []).filter(r => r.risk_level >= 12);
    if (crit.length) {
      table(c, ["Dimensão", "Unidade", "Risco"], crit.map(r => [r.dimension, r.unit ?? "—", `${r.risk_level} ${RISK_LABEL(r.risk_level)}`]), [240, 150, 125]);
    } else { p(c, "Nenhum risco substancial/intolerável identificado neste ciclo."); }
    h2(c, "3. Plano consolidado");
    if (input.actions && input.actions.length) {
      table(c, ["Ação", "Controle", "Prazo"], input.actions.slice(0, 30).map(a => [a.title, a.control_level, a.due_date ?? "—"]), [320, 110, 85]);
    } else { p(c, "Plano em elaboração."); }
    h2(c, "4. Declaração");
    p(c, "Declaramos que as informações são fiéis aos registros da plataforma na data de emissão. Qualquer alteração posterior gerará nova versão com novo hash SHA-256.");
  }

  // First pass to get total pages
  const total = doc.getPageCount();
  const bytesPreHash = await doc.save({ useObjectStreams: false });
  const tmpHash = await sha256Hex(bytesPreHash);

  // Stamp footer on every page with hash + numbering, then re-save
  doc.getPages().forEach((pg, idx) => {
    c.page = pg;
    footer(c, tmpHash, idx + 1, total);
  });
  const bytes = await doc.save({ useObjectStreams: false });
  const sha256 = await sha256Hex(bytes);
  return { bytes, sha256 };
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const buf = await crypto.subtle.digest("SHA-256", ab);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
