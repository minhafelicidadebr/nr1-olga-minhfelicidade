import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// Instrument Registry — manifesto governado (Onda 1)
// ─────────────────────────────────────────────────────────────────────────────
// O manifesto é a ÚNICA fonte da verdade para itens, escalas, dimensões,
// polaridades e regras de scoring. A UI deve renderizar o manifesto (não uma
// lista hardcoded), e o relatório deve derivar dele. Ref.: PLANO §5 e ADR-0001.
//
// Regra de bloqueio: nenhuma campanha real pode usar uma versão que não esteja
// `production_approved`. O instrumento de DEMO tem status `demo`.
// ─────────────────────────────────────────────────────────────────────────────

/** Status de ciclo de vida de uma versão de instrumento. */
export const InstrumentStatus = z.enum([
  "demo", // sintético, apenas demonstração — NUNCA usar com dados reais
  "draft", // em construção
  "in_review", // sob revisão científica independente
  "production_approved", // aprovado para coleta real
  "retired", // descontinuado
]);
export type InstrumentStatus = z.infer<typeof InstrumentStatus>;

/**
 * Polaridade da dimensão em relação ao bem-estar:
 * - "positive": valor maior = mais favorável (ex.: apoio social).
 * - "negative": valor maior = mais desfavorável (ex.: demandas, assédio) e
 *   portanto é invertido no scoring para que, no resultado, maior = melhor.
 */
export const Polarity = z.enum(["positive", "negative"]);
export type Polarity = z.infer<typeof Polarity>;

/** Ponto de uma escala ordinal. */
export const ScalePointSchema = z.object({
  value: z.number(),
  label: z.string().min(1),
});
export type ScalePoint = z.infer<typeof ScalePointSchema>;

/** Definição de uma escala (ex.: frequência 0–100 em 5 pontos). */
export const ScaleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    type: z.literal("ordinal"),
    points: z.array(ScalePointSchema).min(2),
  })
  .refine((s) => new Set(s.points.map((p) => p.value)).size === s.points.length, {
    message: "scale points must have unique values",
  });
export type Scale = z.infer<typeof ScaleSchema>;

/** Dimensão psicossocial. */
export const DimensionSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  help: z.string().default(""),
  polarity: Polarity,
});
export type Dimension = z.infer<typeof DimensionSchema>;

/** Item (pergunta) vinculado a uma dimensão e a uma escala. */
export const ItemSchema = z.object({
  id: z.string().min(1),
  dimensionKey: z.string().min(1),
  text: z.string().min(1),
  scaleId: z.string().min(1),
  /** Inversão adicional no nível do item (independente da polaridade da dimensão). */
  reverseScored: z.boolean().default(false),
});
export type Item = z.infer<typeof ItemSchema>;

/** Política de dados faltantes por dimensão. */
export const MissingDataSchema = z.object({
  /** Mínimo de itens respondidos por dimensão para calcular um score. */
  minItemsPerDimension: z.number().int().min(1),
  policy: z.enum(["exclude", "impute_mean"]),
});

/** Regras de scoring. */
export const ScoringSchema = z.object({
  method: z.literal("mean_by_dimension"),
  normalizedRange: z.tuple([z.literal(0), z.literal(100)]),
  missingData: MissingDataSchema,
});
export type Scoring = z.infer<typeof ScoringSchema>;

/** Evidência de licença/fonte/adaptação. */
export const LicenseSchema = z.object({
  name: z.string().min(1),
  holder: z.string().min(1),
  source: z.string().min(1),
  url: z.string().optional(),
  adaptationNotes: z.string().default(""),
});
export type License = z.infer<typeof LicenseSchema>;

/** Registro de aprovação (revisão científica). */
export const ApprovalSchema = z.object({
  reviewer: z.string().min(1),
  role: z.string().min(1),
  date: z.string().min(1),
  notes: z.string().default(""),
});
export type Approval = z.infer<typeof ApprovalSchema>;

/** Manifesto completo de uma versão de instrumento. */
export const InstrumentManifestSchema = z
  .object({
    id: z.string().min(1),
    code: z.string().min(1), // ex.: "demo_percepcao_v1"
    name: z.string().min(1),
    description: z.string().default(""),
    version: z.string().min(1), // ex.: "1.0.0"
    status: InstrumentStatus,
    license: LicenseSchema,
    scales: z.array(ScaleSchema).min(1),
    dimensions: z.array(DimensionSchema).min(1),
    items: z.array(ItemSchema).min(1),
    scoring: ScoringSchema,
    approvals: z.array(ApprovalSchema).default([]),
    changelog: z.array(z.string()).default([]),
  })
  .superRefine((m, ctx) => {
    const scaleIds = new Set(m.scales.map((s) => s.id));
    const dimKeys = new Set(m.dimensions.map((d) => d.key));
    if (scaleIds.size !== m.scales.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate scale id" });
    if (dimKeys.size !== m.dimensions.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate dimension key" });
    const itemIds = new Set<string>();
    for (const it of m.items) {
      if (itemIds.has(it.id))
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `duplicate item id: ${it.id}` });
      itemIds.add(it.id);
      if (!dimKeys.has(it.dimensionKey))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `item ${it.id} references unknown dimension ${it.dimensionKey}`,
        });
      if (!scaleIds.has(it.scaleId))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `item ${it.id} references unknown scale ${it.scaleId}`,
        });
    }
    // Toda dimensão precisa de ao menos 1 item.
    for (const d of m.dimensions) {
      if (!m.items.some((it) => it.dimensionKey === d.key))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `dimension ${d.key} has no items`,
        });
    }
  });
export type InstrumentManifest = z.infer<typeof InstrumentManifestSchema>;
