// Server-only PDF builder for auditable NR-1 documents.
// Uses pdf-lib (pure JS, Worker-safe).
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type PDFImage } from "pdf-lib";

import { PDF_LOGO_BASE64 } from "./pdf-brand.server";

export type DocKind =
  | "drps"
  | "plano_acao"
  | "ra_nr1"
  | "tcle"
  | "comunicado_trab"
  | "pgr_metodologia"
  | "ata_cipa"
  | "controles_implantados"
  | "evolucao";

export interface BuildInput {
  kind: DocKind;
  organization: { name: string; cnpj?: string | null; sector?: string | null };
  cycle?: {
    name: string;
    instrument: string;
    opens_at?: string | null;
    closes_at?: string | null;
  } | null;
  riskRows?: Array<{
    dimension: string;
    mean_score: number;
    probability: number;
    severity: number;
    risk_level: number;
    n_responses: number;
    unit?: string | null;
  }>;
  actions?: Array<{
    title: string;
    dimension: string;
    control_level: string;
    status: string;
    owner_name?: string | null;
    /** Deadline for the action's current phase, already labelled (impl. vs eficácia). */
    deadline?: string | null;
  }>;
  controls?: Array<{ label: string; category: string; dimensions: string[] }>;
  /** Onda 12 — dados de evolução (ciclo anterior → atual) */
  evolution?: {
    cycleAName: string;
    cycleBName: string;
    rows: Array<{
      dimension: string;
      before: number;
      after: number;
      delta: number;
    }>;
    summary: {
      improved: number;
      stable: number;
      worsened: number;
      avgDelta: number;
    };
  } | null;
  version: number;
  generatedBy?: string | null;
  demo?: boolean;
  // Onda 3 (§7.5) — governança do documento.
  docStatus?: "rascunho" | "revisado" | "aprovado";
  responsible?: string | null;
  criteriaVersion?: string | null;
  limitations?: string | null;
}

// Print equivalents of the app's semantic petroleum, teal, gold and surface roles.
const PRIMARY = rgb(0.00, 0.38, 0.37);
const PRIMARY_DARK = rgb(0.03, 0.14, 0.17);
const ACCENT = rgb(0.83, 0.66, 0.25);
const INK = rgb(0.06, 0.16, 0.19);
const MUTED = rgb(0.32, 0.40, 0.42);
const RULE = rgb(0.82, 0.88, 0.87);
const SOFT = rgb(0.94, 0.97, 0.96);
const PAPER = rgb(1, 1, 1);
const WARNING_SURFACE = rgb(1, 0.98, 0.92);
const WARNING_INK = rgb(0.38, 0.29, 0.07);

const TITLES: Record<DocKind, string> = {
  drps: "DRPS — Diagnóstico de Riscos Psicossociais",
  plano_acao: "Plano de Ação NR-1 (ISO 45003)",
  ra_nr1: "RA-NR1 — Relatório de Análise",
  tcle: "Termo de Consentimento Livre e Esclarecido — COPSOQ II / NR-1",
  comunicado_trab: "Comunicação de Riscos aos Trabalhadores (NR-1 §1.5.7.4)",
  pgr_metodologia: "Texto-Modelo para PGR — Metodologia & Representatividade",
  ata_cipa: "ATA de Reunião CIPA(A) — Riscos Psicossociais",
  controles_implantados: "Inventário de Controles Implantados — Riscos Psicossociais",
  evolucao: "Relatório de Evolução — Comparativo entre Ciclos",
};

interface Ctx {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
  display: PDFFont;
  logo: PDFImage;
  y: number;
}

function newPage(c: Ctx) {
  c.page = c.doc.addPage([595.28, 841.89]); // A4
  c.y = 800;
  drawHeader(c);
}

function drawHeader(c: Ctx) {
  c.page.drawImage(c.logo, { x: 40, y: 797, width: 156, height: 40 });
  c.page.drawText("GESTAO NR-1 / EVIDENCIAS", { x: 365, y: 813, size: 8, font: c.bold, color: PRIMARY });
  c.page.drawLine({ start: { x: 40, y: 787 }, end: { x: 555, y: 787 }, thickness: 1.5, color: ACCENT });
  c.y = 767;
}

function wrapText(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of sanitize(text).split(/\s+/)) {
    if (line && font.widthOfTextAtSize(`${line} ${word}`, size) > width) { lines.push(line); line = ""; }
    let chunk = "";
    for (const char of word) {
      if (chunk && font.widthOfTextAtSize(chunk + char, size) > width) { if (line) { lines.push(line); line = ""; } lines.push(chunk); chunk = ""; }
      chunk += char;
    }
    line = line ? `${line} ${chunk}` : chunk;
  }
  if (line) lines.push(line);
  return lines;
}

function need(c: Ctx, h: number) {
  if (c.y - h < 60) newPage(c);
}

function sanitize(t: string): string {
  return (
    (t ?? "")
      .replace(/→/g, "->")
      .replace(/←/g, "<-")
      .replace(/↔/g, "<->")
      .replace(/⇒/g, "=>")
      .replace(/≥/g, ">=")
      .replace(/≤/g, "<=")
      .replace(/≠/g, "!=")
      .replace(/×/g, "x")
      .replace(/·/g, "-")
      .replace(/•/g, "-")
      .replace(/–/g, "-")
      .replace(/—/g, "-")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/…/g, "...")
      // eslint-disable-next-line no-control-regex -- intencional: sanitiza para Latin-1 (fonte StandardFonts.Helvetica do pdf-lib nao suporta fora dessa faixa).
      .replace(/[^\x00-\xFF]/g, "?")
  );
}

function h1(c: Ctx, t: string) {
  const lines = wrapText(c.display, t, 21, 515);
  need(c, lines.length * 25 + 12);
  for (const line of lines) { c.page.drawText(line, { x: 40, y: c.y, size: 21, font: c.display, color: INK }); c.y -= 25; }
  c.y -= 10;
}
function h2(c: Ctx, t: string) {
  const lines = wrapText(c.bold, t, 12, 501);
  need(c, lines.length * 16 + 14);
  c.y -= 8;
  c.page.drawRectangle({ x: 40, y: c.y - 3, width: 3, height: 13, color: ACCENT });
  for (const line of lines) { c.page.drawText(line, { x: 50, y: c.y, size: 12, font: c.bold, color: PRIMARY }); c.y -= 16; }
  c.y -= 4;
}
function p(c: Ctx, t: string, size = 9.5) {
  for (const line of wrapText(c.font, t, size, 515)) {
    need(c, size + 5);
    c.page.drawText(line, { x: 40, y: c.y, size, font: c.font, color: INK });
    c.y -= size + 5;
  }
  c.y -= 4;
}

function table(c: Ctx, headers: string[], rows: string[][], widths: number[]) {
  const scale = 515 / widths.reduce((sum, w) => sum + w, 0);
  const tracks = widths.map(w => w * scale);
  const xs = [40];
  for (let i = 0; i < tracks.length - 1; i++) xs.push(xs[i] + tracks[i]);
  const size = 8;
  const headerLines = headers.map((h, i) => wrapText(c.bold, h, size, tracks[i] - 10));
  const headerHeight = Math.max(...headerLines.map(l => l.length)) * 11 + 12;
  const header = () => {
    need(c, headerHeight + 20);
    c.page.drawRectangle({ x: 40, y: c.y - headerHeight + 10, width: 515, height: headerHeight, color: PRIMARY_DARK });
    headerLines.forEach((lines, i) => lines.forEach((line, j) => c.page.drawText(line, { x: xs[i] + 5, y: c.y - 3 - j * 11, size, font: c.bold, color: PAPER })));
    c.y -= headerHeight;
  };
  header();
  rows.forEach((row, index) => {
    const cells = tracks.map((w, i) => wrapText(c.font, (row[i] ?? "").toString(), size, w - 10));
    const height = Math.max(1, ...cells.map(l => l.length)) * 11 + 12;
    if (c.y - height < 60) { newPage(c); header(); }
    if (index % 2 === 0) c.page.drawRectangle({ x: 40, y: c.y - height + 10, width: 515, height, color: SOFT });
    cells.forEach((lines, i) => lines.forEach((line, j) => c.page.drawText(line, { x: xs[i] + 5, y: c.y - 3 - j * 11, size, font: c.font, color: INK })));
    c.page.drawLine({ start: { x: 40, y: c.y - height + 10 }, end: { x: 555, y: c.y - height + 10 }, thickness: 0.4, color: RULE });
    c.y -= height;
  });
  c.y -= 12;
}

function meta(c: Ctx, kv: Array<[string, string]>) {
  for (const [k, v] of kv) {
    need(c, 12);
    c.page.drawText(sanitize(k), { x: 40, y: c.y, size: 8.5, font: c.bold, color: MUTED });
    c.page.drawText(sanitize(v), { x: 160, y: c.y, size: 9.5, font: c.font, color: INK });
    c.y -= 13;
  }
}

function footer(c: Ctx, hash: string, pageNum: number, total: number) {
  c.page.drawLine({ start: { x: 40, y: 50 }, end: { x: 555, y: 50 }, thickness: 0.4, color: RULE });
  c.page.drawText(`SHA-256: ${hash}`, { x: 40, y: 38, size: 6.5, font: c.font, color: MUTED });
  c.page.drawText(`Pág. ${pageNum}/${total}`, {
    x: 510,
    y: 38,
    size: 7,
    font: c.bold,
    color: MUTED,
  });
  c.page.drawText(
    "RASCUNHO gerado por software - requer revisao e aprovacao humana. Nao substitui PGR nem laudo consolidado.",
    { x: 40, y: 28, size: 6.5, font: c.font, color: MUTED },
  );
}

const RISK_LABEL = (lvl: number) =>
  lvl <= 4
    ? "Trivial"
    : lvl <= 8
      ? "Tolerável"
      : lvl <= 12
        ? "Moderado"
        : lvl <= 16
          ? "Substancial"
          : "Intolerável";

function drawCover(c: Ctx, input: BuildInput) {
  // Editorial institutional cover: actual logo, petroleum band, gold rule.
  c.page.drawRectangle({ x: 0, y: 650, width: 595.28, height: 192, color: PRIMARY_DARK });
  c.page.drawRectangle({ x: 40, y: 735, width: 250, height: 72, color: PAPER });
  c.page.drawImage(c.logo, { x: 50, y: 742, width: 230, height: 58.5 });
  c.page.drawText("PESSOAS / DECISOES / EVIDENCIAS", { x: 40, y: 687, size: 10, font: c.bold, color: PAPER });
  c.page.drawRectangle({ x: 0, y: 650, width: 595.28, height: 4, color: ACCENT });
  c.page.drawText(`DOCUMENTO ${input.kind.toUpperCase().replace(/_/g, " ")}`, { x: 40, y: 618, size: 9, font: c.bold, color: PRIMARY });
  const lines = wrapText(c.display, TITLES[input.kind], 27, 515);
  let ty = 581;
  for (const line of lines) { c.page.drawText(line, { x: 40, y: ty, size: 27, font: c.display, color: INK }); ty -= 31; }

  const rows: Array<[string, string]> = [
    ["Organizacao", input.organization.name],
    ["CNPJ", input.organization.cnpj ?? "—"],
    ["Setor", input.organization.sector ?? "—"],
    ["Ciclo", input.cycle?.name ?? "—"],
    ["Instrumento", input.cycle?.instrument?.toUpperCase() ?? "—"],
    ["Versao", `v${input.version}`],
    ["Emitido em", new Date().toLocaleString("pt-BR")],
  ];
  const detailRows = rows.map(([key, value]) => ({ key, lines: wrapText(c.font, value, 9.5, 377) }));
  const infoHeight = detailRows.reduce((sum, r) => sum + r.lines.length * 13 + 5, 0) + 26;
  const infoTop = Math.min(477, ty - 12);
  c.page.drawRectangle({ x: 40, y: infoTop - infoHeight, width: 515, height: infoHeight, color: SOFT });
  c.page.drawRectangle({ x: 40, y: infoTop - 3, width: 515, height: 3, color: PRIMARY });
  let ry = infoTop - 22;
  for (const row of detailRows) {
    c.page.drawText(sanitize(row.key).toUpperCase(), { x: 54, y: ry, size: 7, font: c.bold, color: MUTED });
    for (const line of row.lines) { c.page.drawText(line, { x: 160, y: ry, size: 9.5, font: c.font, color: INK }); ry -= 13; }
    ry -= 5;
  }

  // Status / governança / limitações (Onda 3, §7.5) — data-driven.
  const status = (input.docStatus ?? "rascunho").toUpperCase();
  const responsible = input.responsible?.trim() || "não atribuído";
  const criteria = input.criteriaVersion?.trim() || "—";
  const limitations =
    input.limitations?.trim() ||
    "Documento de apoio; nao constitui prova de conformidade, laudo ou PGR.";
  const noticeLines = [
    ...wrapText(c.bold, `STATUS: ${status} | Responsavel: ${responsible} | Criterios: v${criteria}`, 8, 491),
    ...wrapText(c.font, limitations, 8, 491),
    ...wrapText(c.font, "Requer revisao e aprovacao humana; risco so e valido apos Contextual Risk Review aprovada.", 8, 491),
  ];
  const noticeTop = infoTop - infoHeight - 18;
  const noticeHeight = noticeLines.length * 12 + 18;
  c.page.drawRectangle({ x: 40, y: noticeTop - noticeHeight, width: 515, height: noticeHeight, color: WARNING_SURFACE, borderColor: ACCENT, borderWidth: 0.8 });
  noticeLines.forEach((line, i) => c.page.drawText(line, { x: 52, y: noticeTop - 17 - i * 12, size: 8, font: c.font, color: WARNING_INK }));

  // Footer line of cover
  c.page.drawLine({ start: { x: 40, y: 90 }, end: { x: 555, y: 90 }, thickness: 0.4, color: RULE });
  c.page.drawText(
    "Gerado por software - referencias normativas citadas para contexto, sem atestar conformidade.",
    { x: 40, y: 74, size: 8, font: c.font, color: MUTED },
  );
  c.page.drawText("nr1paratodos.com.br", {
    x: 40,
    y: 62,
    size: 8,
    font: c.bold,
    color: PRIMARY,
  });
}

function stampDemo(c: Ctx) {
  for (const pg of c.doc.getPages()) {
    pg.drawText("AMOSTRA DEMO", {
      x: 110,
      y: 380,
      size: 90,
      font: c.bold,
      color: rgb(0.9, 0.92, 0.98),
      rotate: { type: "degrees", angle: 30 } as any,
      opacity: 0.35,
    });
  }
}

export async function buildPdf(input: BuildInput): Promise<{ bytes: Uint8Array; sha256: string }> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${TITLES[input.kind]} — ${input.organization.name}`);
  doc.setAuthor("Instituto Felicidade Para Todos");
  doc.setSubject("Rascunho de documento de apoio - requer revisao humana; nao substitui PGR/laudo");
  doc.setProducer("Felicidade NR-1 PDF Factory");
  doc.setCreator("pdf-lib");

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const display = await doc.embedFont(StandardFonts.TimesRomanBold);
  const logo = await doc.embedPng(PDF_LOGO_BASE64);
  const c: Ctx = { doc, page: doc.addPage([595.28, 841.89]), font, bold, display, logo, y: 800 };

  // Premium cover page
  drawCover(c, input);

  // Content starts on new page with regular header
  newPage(c);

  // Cover info already in cover page; jump straight to body
  h1(c, TITLES[input.kind]);
  if (input.cycle)
    p(c, `Ciclo: ${input.cycle.name} · Instrumento: ${input.cycle.instrument.toUpperCase()}`);

  if (input.kind === "drps") {
    h2(c, "1. Objetivo");
    p(
      c,
      "Diagnosticar a exposição a fatores de risco psicossocial mediante instrumento validado (COPSOQ II), com k-anonimato (n≥5) por unidade e dimensão, em conformidade com NR-1 e ISO 45003.",
    );
    h2(c, "2. Resultados por dimensão");
    if (input.riskRows && input.riskRows.length) {
      table(
        c,
        ["Dimensão", "Unidade", "Média", "Prob.", "Sev.", "Risco", "n"],
        input.riskRows.map((r) => [
          r.dimension,
          r.unit ?? "—",
          r.mean_score.toFixed(1),
          String(r.probability),
          String(r.severity),
          `${r.risk_level} (${RISK_LABEL(r.risk_level)})`,
          String(r.n_responses),
        ]),
        [180, 80, 50, 40, 40, 90, 35],
      );
    } else {
      p(
        c,
        "Sem respostas suficientes para divulgação segura (n<5 em todas as células). Reabra o ciclo ou amplie a coleta.",
      );
    }
    h2(c, "3. Método");
    p(
      c,
      "Probabilidade derivada de WIDTH_BUCKET invertido sobre escala 0-100 (5 = 0-20, 1 = 81-100). Severidade ponderada por dimensão (3 padrão; 4 para emocional/conflito/assédio). Risco = Prob × Sev (matriz AIHA 5×5).",
    );
  }

  if (input.kind === "plano_acao") {
    h2(c, "1. Hierarquia de controles (ISO 45003 §8.1.2)");
    p(
      c,
      "Eliminação → Substituição → Engenharia → Administrativo → EPI/Comportamental. Cada ação é classificada e priorizada por nível de risco residual.",
    );
    h2(c, "2. Ações priorizadas");
    if (input.actions && input.actions.length) {
      table(
        c,
        ["Ação", "Dimensão", "Controle", "Resp.", "Prazo (fase)", "Status"],
        input.actions.map((a) => [
          a.title,
          a.dimension,
          a.control_level,
          a.owner_name ?? "—",
          a.deadline ?? "—",
          a.status,
        ]),
        [190, 95, 65, 65, 85, 60],
      );
    } else {
      p(c, "Nenhuma ação cadastrada para este ciclo.");
    }
  }

  if (input.kind === "ra_nr1") {
    h2(c, "1. Síntese executiva");
    p(
      c,
      `Foram avaliadas ${input.riskRows?.length ?? 0} dimensões com k-anonimato preservado. O presente relatório integra o PGR e atende ao art. 1.5.4 da NR-1 (atualização revisada anualmente).`,
    );
    h2(c, "2. Riscos críticos (≥12)");
    const crit = (input.riskRows ?? []).filter((r) => r.risk_level >= 12);
    if (crit.length) {
      table(
        c,
        ["Dimensão", "Unidade", "Risco"],
        crit.map((r) => [
          r.dimension,
          r.unit ?? "—",
          `${r.risk_level} ${RISK_LABEL(r.risk_level)}`,
        ]),
        [240, 150, 125],
      );
    } else {
      p(c, "Nenhum risco substancial/intolerável identificado neste ciclo.");
    }
    h2(c, "3. Plano consolidado");
    if (input.actions && input.actions.length) {
      table(
        c,
        ["Ação", "Controle", "Prazo (fase)"],
        // All actions in scope: table() paginates row-by-row (need()), so no slice cap.
        input.actions.map((a) => [a.title, a.control_level, a.deadline ?? "—"]),
        [300, 110, 105],
      );
    } else {
      p(c, "Plano em elaboração.");
    }
    h2(c, "4. Declaração");
    p(
      c,
      "Declaramos que as informações são fiéis aos registros da plataforma na data de emissão. Qualquer alteração posterior gerará nova versão com novo hash SHA-256.",
    );
  }

  if (input.kind === "tcle") {
    h2(c, "1. Finalidade");
    p(
      c,
      "Convidamos você a participar, de forma voluntária e anônima, da avaliação dos fatores de risco psicossocial no trabalho, conforme exigência da NR-1 (Portaria MTE 1.419/2024) e em conformidade com a LGPD (Lei 13.709/2018) e a Resolução CNS 466/2012.",
    );
    h2(c, "2. Instrumento");
    p(
      c,
      `Será utilizado o questionário ${input.cycle?.instrument?.toUpperCase() ?? "COPSOQ II"} (Copenhagen Psychosocial Questionnaire), validado internacionalmente, com tempo médio de resposta de 8 a 15 minutos.`,
    );
    h2(c, "3. Anonimato e LGPD");
    p(
      c,
      "Não coletamos nome, CPF, e-mail ou IP. Resultados só são divulgados por dimensão e unidade quando há pelo menos 5 respostas (k-anonimato, k≥5). Você pode interromper a qualquer momento sem prejuízo.",
    );
    p(
      c,
      "Base legal LGPD: Art. 7º II (cumprimento de obrigação legal) e Art. 11 II 'a' (proteção da vida e saúde do titular). Controlador: a organização contratante. Operador: Felicidade NR-1.",
    );
    h2(c, "4. Riscos e benefícios");
    p(
      c,
      "Risco mínimo de desconforto ao refletir sobre o trabalho. Benefícios: subsídios para o PGR, identificação de fatores de proteção e de risco, e ações de melhoria coletiva.",
    );
    h2(c, "5. Consentimento");
    p(
      c,
      "Ao prosseguir com o questionário, você declara ter lido, compreendido e aceito participar. Dúvidas: comitê de ética da organização ou DPO indicado no rodapé.",
    );
    h2(c, "6. Identificação do estudo");
    meta(c, [
      ["Organização", input.organization.name],
      ["CNPJ", input.organization.cnpj ?? "—"],
      ["Ciclo", input.cycle?.name ?? "—"],
      ["Versão TCLE", `v${input.version}`],
      ["Emitido em", new Date().toLocaleString("pt-BR")],
    ]);
  }

  if (input.kind === "comunicado_trab") {
    p(c, "Prezados(as) colaboradores(as),");
    p(
      c,
      `Em atendimento à NR-1 (Portaria MTE 1.419/2024), a ${input.organization.name} realizou a avaliação dos fatores de risco psicossocial por meio do questionário científico ${input.cycle?.instrument?.toUpperCase() ?? "COPSOQ II"}.`,
    );
    h2(c, "Fatores avaliados");
    p(
      c,
      "Exigências do trabalho (volume, ritmo, demandas cognitivas e emocionais), organização (autonomia, previsibilidade, transparência), relações sociais (apoio e liderança), valores (justiça, confiança, respeito), interface trabalho-vida e saúde geral.",
    );
    h2(c, "Principais riscos identificados");
    if (input.riskRows && input.riskRows.length) {
      const top = [...input.riskRows].sort((a, b) => b.risk_level - a.risk_level).slice(0, 8);
      table(
        c,
        ["Dimensão", "Unidade", "Nível"],
        top.map((r) => [r.dimension, r.unit ?? "—", RISK_LABEL(r.risk_level)]),
        [240, 150, 125],
      );
    } else {
      p(c, "Resultados consolidados estarão disponíveis após o fechamento do ciclo (k≥5).");
    }
    h2(c, "Canais de escuta");
    p(
      c,
      "Canal de denúncia interno (sigiloso), RH/Gestão de Pessoas, CIPA(A) e SESMT. O DPO da organização recebe solicitações LGPD relativas aos seus dados.",
    );
    h2(c, "Compromisso da empresa");
    p(
      c,
      "A direção se compromete a tratar os achados conforme hierarquia de controles da ISO 45003 §8.1.2, com plano de ação acompanhado pela CIPA(A) e revisão anual no PGR.",
    );
    p(c, "Atenciosamente,");
    p(c, `${input.organization.name} — Direção / RH / SESMT`);
  }

  if (input.kind === "pgr_metodologia") {
    h2(c, "4.X Avaliação dos Fatores de Risco Psicossociais — Metodologia e Representatividade");
    p(
      c,
      "Em atendimento ao subitem 1.5.3.1.4 da NR-01 (fatores psicossociais como subcategoria dos ergonômicos no GRO), ao subitem 1.5.4.4.6.1 (inventário de riscos), aos subitens 1.5.4.4.5.3 e 1.5.4.4.6.2 (probabilidade e tolerabilidade) e ao subitem 1.5.7.4 (informação aos trabalhadores), a organização adotou metodologia baseada em instrumento internacionalmente validado.",
    );
    h2(c, "Instrumento aplicado");
    p(
      c,
      `Questionário ${input.cycle?.instrument?.toUpperCase() ?? "COPSOQ II"} — Copenhagen Psychosocial Questionnaire (Kristensen et al., 2005), versão validada para o português. Coleta anônima, voluntária, com TCLE e k-anonimato k≥5 por unidade e dimensão.`,
    );
    h2(c, "Cálculo de risco — Matriz AIHA 5×5");
    p(
      c,
      "Probabilidade derivada por WIDTH_BUCKET invertido sobre escala 0-100 (5 = 0-20 péssimo; 1 = 81-100 ótimo). Severidade ponderada por dimensão (3 padrão; 4 para dimensões emocionais/conflito/assédio). Risco = Probabilidade × Severidade, com 5 faixas: Trivial, Tolerável, Moderado, Substancial, Intolerável.",
    );
    h2(c, "Critério de representatividade");
    p(
      c,
      "Adoção do critério de k-anonimato (k≥5): nenhuma célula (dimensão × unidade) com menos de 5 respostas é divulgada, preservando o anonimato individual. Setores com n<5 são agregados ao consolidado da organização.",
    );
    h2(c, "Periodicidade e revisão");
    p(
      c,
      "Avaliação anual (mínimo) ou sempre que houver mudança significativa de processo, layout, liderança ou efetivo. Cada novo ciclo gera nova versão do DRPS, do Plano de Ação e do RA-NR1, todos selados com SHA-256.",
    );
    h2(c, "Referências normativas");
    p(
      c,
      "NR-01 (Portaria MTE 1.419/2024); ISO 45003:2021; Resolução CFM 2.323/2022; LGPD (Lei 13.709/2018); COPSOQ III International Network (Burr et al., 2019).",
    );
  }

  if (input.kind === "ata_cipa") {
    h2(c, "1. Identificação");
    meta(c, [
      ["Organização", input.organization.name],
      ["CNPJ", input.organization.cnpj ?? "—"],
      ["Reunião", `ATA-CIPAA v${input.version}`],
      ["Data", new Date().toLocaleDateString("pt-BR")],
      ["Pauta", "Avaliação de Riscos Psicossociais (NR-1)"],
    ]);
    h2(c, "2. Quórum e participantes");
    p(
      c,
      "Membros titulares e suplentes da CIPA(A), representantes do SESMT, RH e Direção. Lista nominal arquivada na sede e disponível para auditoria.",
    );
    h2(c, "3. Pontos discutidos");
    if (input.riskRows && input.riskRows.length) {
      const crit = input.riskRows.filter((r) => r.risk_level >= 12).slice(0, 10);
      if (crit.length) {
        p(
          c,
          "Foram analisados os riscos psicossociais classificados como Substanciais/Intoleráveis no último ciclo:",
        );
        table(
          c,
          ["Dimensão", "Unidade", "Nível"],
          crit.map((r) => [r.dimension, r.unit ?? "—", RISK_LABEL(r.risk_level)]),
          [240, 150, 125],
        );
      } else {
        p(c, "Nenhum risco crítico identificado. Discutidas oportunidades de melhoria contínua.");
      }
    }
    h2(c, "4. Deliberações");
    if (input.actions && input.actions.length) {
      table(
        c,
        ["Ação aprovada", "Resp.", "Prazo (fase)"],
        // All approved actions: table() paginates row-by-row, so no slice cap.
        input.actions.map((a) => [a.title, a.owner_name ?? "—", a.deadline ?? "—"]),
        [300, 110, 105],
      );
    } else {
      p(c, "Plano de ação a ser consolidado em próxima reunião extraordinária.");
    }
    h2(c, "5. Encerramento");
    p(
      c,
      "Nada mais havendo a tratar, encerra-se a presente ATA, que vai assinada pelos presentes e arquivada conforme NR-5. Próxima reunião conforme calendário ordinário.",
    );
  }

  if (input.kind === "controles_implantados") {
    h2(c, "1. Objetivo");
    p(
      c,
      "Inventariar os controles psicossociais existentes na organização, conforme ISO 45003 §8.1.2 (hierarquia de controles), para subsídio da Avaliação de Riscos Psicossociais e do PGR (NR-1).",
    );
    h2(c, "2. Controles declarados");
    if (input.controls && input.controls.length) {
      table(
        c,
        ["Controle", "Categoria", "Dimensões cobertas"],
        input.controls.map((c2) => [c2.label, c2.category, c2.dimensions.join(", ") || "—"]),
        [220, 130, 165],
      );
    } else {
      p(
        c,
        "Nenhum controle declarado. Acesse a página 'Controles' para registrar políticas, programas e práticas existentes.",
      );
    }
    h2(c, "3. Análise de eficácia");
    p(
      c,
      "A eficácia é avaliada por triangulação entre controles declarados (este inventário) e os scores de risco do ciclo COPSOQ. Dimensões com risco ≥15 apesar de controle declarado indicam revisão de adesão e desenho.",
    );
    h2(c, "4. Próximos passos");
    p(
      c,
      "Os achados desta análise alimentam automaticamente o Plano de Ação NR-1 e o RA-NR1, mantendo rastreabilidade ciclo a ciclo.",
    );
  }

  if (input.kind === "evolucao") {
    h2(c, "1. Resumo executivo");
    if (input.evolution) {
      const evo = input.evolution;
      p(
        c,
        `Comparacao entre "${evo.cycleAName}" (base) e "${evo.cycleBName}" (atual), abrangendo ${evo.rows.length} dimensoes psicossociais avaliadas pelo COPSOQ II.`,
      );
      c.y -= 6;

      // Premium KPI boxes (3 columns)
      need(c, 58);
      const boxW = 160;
      const boxH = 48;
      const gap = 17;
      const startX = 40;
      const boxY = c.y - boxH;

      // Box 1 — Improved
      c.page.drawRectangle({
        x: startX,
        y: boxY,
        width: boxW,
        height: boxH,
        color: rgb(0.92, 0.99, 0.95),
        borderColor: rgb(0.2, 0.75, 0.4),
        borderWidth: 0.8,
      });
      c.page.drawText("MELHORARAM", {
        x: startX + 10,
        y: boxY + boxH - 14,
        size: 7,
        font: c.bold,
        color: rgb(0.1, 0.55, 0.25),
      });
      c.page.drawText(String(evo.summary.improved), {
        x: startX + 10,
        y: boxY + 8,
        size: 22,
        font: c.bold,
        color: rgb(0.1, 0.55, 0.25),
      });
      c.page.drawText("dimensoes", {
        x: startX + 50,
        y: boxY + 12,
        size: 8,
        font: c.font,
        color: rgb(0.1, 0.55, 0.25),
      });

      // Box 2 — Stable
      const x2 = startX + boxW + gap;
      c.page.drawRectangle({
        x: x2,
        y: boxY,
        width: boxW,
        height: boxH,
        color: SOFT,
        borderColor: RULE,
        borderWidth: 0.8,
      });
      c.page.drawText("ESTAVEIS", {
        x: x2 + 10,
        y: boxY + boxH - 14,
        size: 7,
        font: c.bold,
        color: MUTED,
      });
      c.page.drawText(String(evo.summary.stable), {
        x: x2 + 10,
        y: boxY + 8,
        size: 22,
        font: c.bold,
        color: INK,
      });
      c.page.drawText("dimensoes", {
        x: x2 + 50,
        y: boxY + 12,
        size: 8,
        font: c.font,
        color: MUTED,
      });

      // Box 3 — Worsened
      const x3 = x2 + boxW + gap;
      c.page.drawRectangle({
        x: x3,
        y: boxY,
        width: boxW,
        height: boxH,
        color: rgb(1, 0.94, 0.94),
        borderColor: rgb(0.85, 0.2, 0.2),
        borderWidth: 0.8,
      });
      c.page.drawText("PIORARAM", {
        x: x3 + 10,
        y: boxY + boxH - 14,
        size: 7,
        font: c.bold,
        color: rgb(0.7, 0.15, 0.15),
      });
      c.page.drawText(String(evo.summary.worsened), {
        x: x3 + 10,
        y: boxY + 8,
        size: 22,
        font: c.bold,
        color: rgb(0.7, 0.15, 0.15),
      });
      c.page.drawText("dimensoes", {
        x: x3 + 50,
        y: boxY + 12,
        size: 8,
        font: c.font,
        color: rgb(0.7, 0.15, 0.15),
      });

      c.y = boxY - 16;

      // Overall delta
      need(c, 20);
      const avgSign = evo.summary.avgDelta >= 0 ? "+" : "";
      const avgColor =
        evo.summary.avgDelta <= -1
          ? rgb(0.1, 0.55, 0.25)
          : evo.summary.avgDelta >= 1
            ? rgb(0.7, 0.15, 0.15)
            : MUTED;
      c.page.drawText(
        `Variacao media global: ${avgSign}${evo.summary.avgDelta.toFixed(1)} pontos`,
        { x: 40, y: c.y, size: 10, font: c.bold, color: avgColor },
      );
      c.y -= 18;
      p(c, "(Escala COPSOQ 0-100; valores menores indicam situacao mais favoravel)");

      // Section 2: Evolution table with inline bars
      h2(c, "2. Evolucao por dimensao");
      p(
        c,
        `Ordenado por maior deterioracao. Colunas: score antes (${evo.cycleAName}), score depois (${evo.cycleBName}), variacao (delta).`,
      );
      c.y -= 4;

      // Table header
      need(c, 22);
      c.page.drawRectangle({
        x: 40,
        y: c.y - 4,
        width: 515,
        height: 18,
        color: rgb(0.94, 0.95, 1),
      });
      c.page.drawRectangle({ x: 40, y: c.y + 14, width: 515, height: 2, color: PRIMARY });
      c.page.drawText("DIMENSAO", { x: 44, y: c.y + 1, size: 7.5, font: c.bold, color: PRIMARY });
      c.page.drawText("ANTES", { x: 260, y: c.y + 1, size: 7.5, font: c.bold, color: PRIMARY });
      c.page.drawText("DEPOIS", { x: 310, y: c.y + 1, size: 7.5, font: c.bold, color: PRIMARY });
      c.page.drawText("DELTA", { x: 365, y: c.y + 1, size: 7.5, font: c.bold, color: PRIMARY });
      c.page.drawText("TENDENCIA", { x: 420, y: c.y + 1, size: 7.5, font: c.bold, color: PRIMARY });
      c.y -= 20;

      // Table rows with visual bars
      for (const row of evo.rows) {
        need(c, 18);
        const rowColor =
          row.delta < -1 ? rgb(0.95, 1, 0.96) : row.delta > 1 ? rgb(1, 0.96, 0.96) : rgb(1, 1, 1);
        c.page.drawRectangle({ x: 40, y: c.y - 4, width: 515, height: 16, color: rowColor });

        // Dimension name (truncated to fit)
        const dimName = sanitize(row.dimension.replace(/_/g, " ")).slice(0, 34);
        c.page.drawText(dimName, { x: 44, y: c.y, size: 8.5, font: c.font, color: INK });

        // Before score
        c.page.drawText(row.before.toFixed(0), {
          x: 268,
          y: c.y,
          size: 9,
          font: c.font,
          color: MUTED,
        });

        // After score
        c.page.drawText(row.after.toFixed(0), {
          x: 318,
          y: c.y,
          size: 9,
          font: c.bold,
          color: INK,
        });

        // Delta with color
        const dSign = row.delta >= 0 ? "+" : "";
        const dColor =
          row.delta < -1 ? rgb(0.1, 0.55, 0.25) : row.delta > 1 ? rgb(0.7, 0.15, 0.15) : MUTED;
        c.page.drawText(`${dSign}${row.delta.toFixed(1)}`, {
          x: 368,
          y: c.y,
          size: 9,
          font: c.bold,
          color: dColor,
        });

        // Inline trend bar
        const barX = 420;
        const barMaxW = 100;
        const barW = Math.min(barMaxW, Math.abs(row.delta) * 3.5);
        const barColor =
          row.delta < -1
            ? rgb(0.2, 0.75, 0.4)
            : row.delta > 1
              ? rgb(0.85, 0.2, 0.2)
              : rgb(0.7, 0.7, 0.7);
        c.page.drawRectangle({
          x: barX,
          y: c.y - 1,
          width: barMaxW,
          height: 6,
          color: rgb(0.93, 0.93, 0.93),
        });
        if (barW > 1) {
          c.page.drawRectangle({ x: barX, y: c.y - 1, width: barW, height: 6, color: barColor });
        }

        // Trend label
        const trend = row.delta < -1 ? "Melhorou" : row.delta > 1 ? "Piorou" : "Estavel";
        c.page.drawText(trend, {
          x: barX + barMaxW + 6,
          y: c.y,
          size: 7,
          font: c.font,
          color: dColor,
        });

        // Separator line
        c.page.drawLine({
          start: { x: 40, y: c.y - 5 },
          end: { x: 555, y: c.y - 5 },
          thickness: 0.25,
          color: RULE,
        });
        c.y -= 17;
      }

      // Section 3: Interpretation
      h2(c, "3. Interpretacao e recomendacoes");
      const worseDims = evo.rows.filter((r) => r.delta > 1);
      const betterDims = evo.rows.filter((r) => r.delta < -1);

      if (worseDims.length > 0) {
        p(
          c,
          `ATENCAO: ${worseDims.length} dimensao(oes) apresentaram deterioracao significativa (delta > +1 ponto):`,
        );
        for (const d of worseDims.slice(0, 5)) {
          p(
            c,
            `  - ${sanitize(d.dimension.replace(/_/g, " "))}: +${d.delta.toFixed(1)} pontos (de ${d.before.toFixed(0)} para ${d.after.toFixed(0)})`,
          );
        }
        c.y -= 4;
        p(
          c,
          "Recomenda-se revisao imediata dos controles nestas dimensoes, priorizando acoes na hierarquia de controles (ISO 45003 §8.1.2): eliminacao > substituicao > engenharia > administrativos.",
        );
      }

      if (betterDims.length > 0) {
        c.y -= 4;
        p(
          c,
          `${betterDims.length} dimensao(oes) apresentaram melhoria significativa (delta < -1 ponto):`,
        );
        for (const d of betterDims.slice(0, 5)) {
          p(
            c,
            `  - ${sanitize(d.dimension.replace(/_/g, " "))}: ${d.delta.toFixed(1)} pontos (de ${d.before.toFixed(0)} para ${d.after.toFixed(0)})`,
          );
        }
        c.y -= 4;
        p(
          c,
          "Manter e reforcar os controles que produziram estes resultados. Documentar boas praticas para replicacao em unidades com resultados inferiores.",
        );
      }

      if (worseDims.length === 0 && betterDims.length === 0) {
        p(
          c,
          "Todas as dimensoes apresentaram estabilidade (variacao <= 1 ponto). O cenario sugere manutencao dos controles atuais e monitoramento continuo.",
        );
      }

      // Section 4: Methodology
      h2(c, "4. Metodologia da comparacao");
      p(
        c,
        "Os scores sao calculados como media dos itens respondidos por dimensao (escala 0-100, polaridade normalizada). A comparacao utiliza a media por dimensao do ciclo completo (agregando todas as unidades com n>=5).",
      );
      p(
        c,
        "Criterio de significancia pratica: delta > |1 ponto| entre ciclos. Este criterio nao substitui teste estatistico formal, mas oferece referencia util para decisao gerencial (ISO 45003 §9.1.2 - monitoramento e medicao).",
      );

      // Section 5: Governance
      h2(c, "5. Governanca do documento");
      meta(c, [
        ["Ciclo base", evo.cycleAName],
        ["Ciclo atual", evo.cycleBName],
        ["Dimensoes comparadas", String(evo.rows.length)],
        ["Gerado em", new Date().toLocaleString("pt-BR")],
        ["Referencia", "NR-1 §1.5.4 + ISO 45003 §9.1.2 + COPSOQ II"],
      ]);
    } else {
      p(
        c,
        "Dados de evolução não disponíveis. É necessário ter ao menos dois ciclos com scores calculados para gerar o relatório comparativo.",
      );
    }
  }

  if (input.demo) stampDemo(c);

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
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const buf = await crypto.subtle.digest("SHA-256", ab);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
