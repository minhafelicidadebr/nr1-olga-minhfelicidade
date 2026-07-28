// Índice de Maturidade NR-1 — 6 eixos ponderados (0-100), calculados
// puramente em memória a partir de dados já carregados (zero backend novo).
// Referência: Guia Oficial MTE 2026 (GRO psicossocial).

export type MaturityAxisKey =
  "gro" | "participacao" | "ergonomia" | "plano_acao" | "monitoramento" | "evidencia";

export type MaturityAxis = {
  key: MaturityAxisKey;
  label: string;
  score: number; // 0-100
  weight: number; // 0-1
  hint: string;
};

export type MaturityInput = {
  cyclesTotal: number;
  cyclesOpen: number;
  cyclesClosed: number;
  responsesTotal: number;
  invitationsTotal: number;
  invitationsUses: number;
  actionsTotal: number;
  actionsDone: number;
  actionsWithOwner: number;
  controlsAdopted: number;
  controlsCatalog: number;
  docsGenerated: number;
  /**
   * Score 0–100 do eixo Ergonomia (Onda 15), vindo de `scoreErgonomics()`.
   * Quando omitido, o eixo é reportado como 0 com hint de "não avaliado" —
   * nunca mais um valor inventado. Ref.: NR-17 + Guia MTE 2026.
   */
  ergonomicsScore?: number | null;
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function computeMaturity(i: MaturityInput): {
  score: number;
  level: 1 | 2 | 3 | 4 | 5;
  levelLabel: string;
  axes: MaturityAxis[];
} {
  // E1 — Inventário GRO psicossocial (peso 0.22)
  const gro = clamp(
    (i.cyclesTotal > 0 ? 40 : 0) +
      (i.responsesTotal >= 5 ? 30 : (i.responsesTotal / 5) * 30) +
      (i.cyclesClosed > 0 ? 30 : 0),
  );

  // E2 — Participação/consulta (peso 0.15)
  const engagementRate =
    i.invitationsTotal > 0
      ? Math.min(1, i.invitationsUses / Math.max(1, i.invitationsTotal * 10))
      : 0;
  const participacao = clamp(
    (i.invitationsTotal > 0 ? 35 : 0) + (i.responsesTotal >= 5 ? 25 : 0) + engagementRate * 40,
  );

  // E3 — Ergonomia AEP/AET (peso 0.13) — data-driven via checklist NR-17 (Onda 15).
  // Sem autoavaliação preenchida o eixo vale 0 (honestidade de dado), não um
  // placeholder arbitrário como na versão anterior.
  const ergoAvaliada = i.ergonomicsScore != null && !Number.isNaN(i.ergonomicsScore);
  const ergonomia = ergoAvaliada ? clamp(i.ergonomicsScore as number) : 0;

  // E4 — Plano de ação com hierarquia de controle (peso 0.20)
  const doneRate = i.actionsTotal > 0 ? i.actionsDone / i.actionsTotal : 0;
  const ownerRate = i.actionsTotal > 0 ? i.actionsWithOwner / i.actionsTotal : 0;
  const plano_acao = clamp((i.actionsTotal > 0 ? 30 : 0) + doneRate * 40 + ownerRate * 30);

  // E5 — Monitoramento/melhoria contínua (peso 0.15)
  const recurrence = i.cyclesClosed >= 2 ? 60 : i.cyclesClosed === 1 ? 30 : 0;
  const monitoramento = clamp(recurrence + (i.cyclesOpen > 0 ? 40 : 0));

  // E6 — Evidência documental/retenção (peso 0.15)
  const coverage = i.controlsCatalog > 0 ? i.controlsAdopted / i.controlsCatalog : 0;
  const evidencia = clamp(coverage * 60 + (i.docsGenerated > 0 ? 40 : 0));

  const axes: MaturityAxis[] = [
    {
      key: "gro",
      label: "Inventário GRO",
      score: gro,
      weight: 0.22,
      hint: "Ciclos + respostas + fechamento",
    },
    {
      key: "participacao",
      label: "Participação",
      score: participacao,
      weight: 0.15,
      hint: "Convites, CIPA, escuta",
    },
    {
      key: "ergonomia",
      label: "Ergonomia AEP/AET",
      score: ergonomia,
      weight: 0.13,
      hint: ergoAvaliada ? "Autoavaliação NR-17" : "Não avaliado — preencha o checklist NR-17",
    },
    {
      key: "plano_acao",
      label: "Plano de ação",
      score: plano_acao,
      weight: 0.2,
      hint: "Ações, responsáveis, conclusão",
    },
    {
      key: "monitoramento",
      label: "Monitoramento",
      score: monitoramento,
      weight: 0.15,
      hint: "Recorrência dos ciclos",
    },
    {
      key: "evidencia",
      label: "Evidência",
      score: evidencia,
      weight: 0.15,
      hint: "Controles + documentos",
    },
  ];

  const score = clamp(axes.reduce((s, a) => s + a.score * a.weight, 0));
  const level: 1 | 2 | 3 | 4 | 5 =
    score >= 85 ? 5 : score >= 68 ? 4 : score >= 50 ? 3 : score >= 30 ? 2 : 1;
  const levelLabel = ["Inicial", "Emergente", "Estruturado", "Gerenciado", "Otimizado"][level - 1];

  return { score, level, levelLabel, axes };
}

// Radar SVG simples — hexágono (6 eixos) com polígono preenchido.
export function radarPath(axes: MaturityAxis[], size: number): string {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 8;
  const pts = axes.map((a, i) => {
    const angle = (Math.PI * 2 * i) / axes.length - Math.PI / 2;
    const rr = (a.score / 100) * r;
    return `${cx + Math.cos(angle) * rr},${cy + Math.sin(angle) * rr}`;
  });
  return `M${pts.join(" L")} Z`;
}
