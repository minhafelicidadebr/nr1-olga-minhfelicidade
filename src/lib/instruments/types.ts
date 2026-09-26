import { z } from "zod";

/** Status de aprovação da versão; coleta real exige production_approved. */
export const InstrumentStatus = z.enum([
  "demo",
  "draft",
  "in_review",
  "production_approved",
  "retired",
]);
export type InstrumentStatus = z.infer<typeof InstrumentStatus>;

/** Variante e ciclo de vida editorial são independentes da aprovação científica. */
export const InstrumentVariantSchema = z.enum(["demo", "short", "medium", "long"]);
export const InstrumentLifecycleSchema = z.object({
  state: z.enum(["active", "PARKED_SCIENTIFIC_RECONCILIATION"]),
  futureGate: z.string().optional(),
  notes: z.string().default(""),
});

export const Polarity = z.enum(["positive", "negative"]);
export type Polarity = z.infer<typeof Polarity>;

export const ScalePointSchema = z.object({
  value: z.number(),
  label: z.string().min(1),
});
export type ScalePoint = z.infer<typeof ScalePointSchema>;

export const ScaleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    type: z.literal("ordinal"),
    points: z.array(ScalePointSchema).min(2),
    /** Valores podem ser apenas identificadores de categoria, sem significado de score. */
    valueRole: z.enum(["score", "category_identifier_only"]).optional(),
  })
  .refine((s) => new Set(s.points.map((p) => p.value)).size === s.points.length, {
    message: "scale points must have unique values",
  });
export type Scale = z.infer<typeof ScaleSchema>;

export const InterpretationBandSchema = z.object({
  classification: z.enum(["seguro", "atenção", "risco"]),
  min: z.number(),
  max: z.number(),
});

export const OffensiveHandlingSchema = z.object({
  kind: z.literal("offensive_occurrence"),
  noOccurrenceValue: z.number(),
  guidance: z.string().min(1),
});

export const DimensionSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  help: z.string().default(""),
  polarity: Polarity,
  position: z.number().int().positive().optional(),
  scoreRange: z.tuple([z.number(), z.number()]).optional(),
  interpretationBands: z.array(InterpretationBandSchema).optional(),
  specialHandling: OffensiveHandlingSchema.optional(),
});
export type Dimension = z.infer<typeof DimensionSchema>;
export const SectionSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  position: z.number().int().positive(),
});
export type InstrumentSection = z.infer<typeof SectionSchema>;

export const ItemSchema = z.object({
  id: z.string().min(1),
  dimensionKey: z.string().min(1),
  text: z.string().min(1),
  scaleId: z.string().min(1),
  reverseScored: z.boolean().default(false),
  position: z.number().int().positive().optional(),
  sectionKey: z.string().min(1).optional(),
  required: z.boolean().optional(),
  scoreRole: z.enum(["dimension_sum", "occurrence_only"]).optional(),
});
export type Item = z.infer<typeof ItemSchema>;

export const MissingDataSchema = z.object({
  minItemsPerDimension: z.number().int().min(1),
  policy: z.enum(["exclude", "impute_mean"]),
});

export const LegacyScoringSchema = z.object({
  method: z.literal("mean_by_dimension"),
  normalizedRange: z.tuple([z.literal(0), z.literal(100)]),
  missingData: MissingDataSchema,
});

export const CanonicalSumScoringSchema = z.object({
  method: z.literal("sum_by_dimension"),
  missingData: z.object({
    policy: z.literal("require_complete"),
    policyStatus: z.literal("PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION"),
  }),
  finalGroRisk: z.literal(false),
});

export const ScoringSchema = z.discriminatedUnion("method", [
  LegacyScoringSchema,
  CanonicalSumScoringSchema,
]);
export type Scoring = z.infer<typeof ScoringSchema>;

export const LicenseSchema = z.object({
  name: z.string().min(1),
  holder: z.string().min(1),
  source: z.string().min(1),
  url: z.string().optional(),
  adaptationNotes: z.string().default(""),
});
export type License = z.infer<typeof LicenseSchema>;

export const ApprovalSchema = z.object({
  reviewer: z.string().min(1),
  role: z.string().min(1),
  date: z.string().min(1),
  notes: z.string().default(""),
});
export type Approval = z.infer<typeof ApprovalSchema>;

export const GovernanceSchema = z.object({
  licenseStatus: z.literal("GOVERNANCE_PENDING"),
  productPolicy: z.literal("PRODUCT_POLICY_PENDING_EXTERNAL_SCIENTIFIC_CONFIRMATION"),
  usageScope: z.literal("synthetic_only"),
  privacyNoticeVersion: z.string().min(1),
  consentVersion: z.string().min(1),
  normativeBenchmark: z.literal("none_brazil_national"),
  automaticGroConversion: z.literal(false),
});

export const SourceLockSchema = z.object({
  wordingSha256: z.string().regex(/^[a-f0-9]{64}$/),
  serialization: z.string().min(1),
  references: z.array(z.string().min(1)).min(1),
});
export const InstrumentManifestSchema = z
  .object({
    id: z.string().min(1),
    code: z.string().min(1),
    name: z.string().min(1),
    description: z.string().default(""),
    version: z.string().min(1),
    status: InstrumentStatus,
    variant: InstrumentVariantSchema.optional(),
    locale: z.string().min(2).optional(),
    lifecycle: InstrumentLifecycleSchema.optional(),
    governance: GovernanceSchema.optional(),
    sourceLock: SourceLockSchema.optional(),
    license: LicenseSchema,
    sections: z.array(SectionSchema).optional(),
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
    const sectionKeys = new Set((m.sections ?? []).map((s) => s.key));
    if (scaleIds.size !== m.scales.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate scale id" });
    if (dimKeys.size !== m.dimensions.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate dimension key" });
    if (sectionKeys.size !== (m.sections ?? []).length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duplicate section key" });

    const itemIds = new Set<string>();
    const itemPositions = new Set<number>();
    for (const item of m.items) {
      if (itemIds.has(item.id))
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `duplicate item id: ${item.id}` });
      itemIds.add(item.id);
      if (!dimKeys.has(item.dimensionKey))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `item ${item.id} references unknown dimension ${item.dimensionKey}`,
        });
      if (!scaleIds.has(item.scaleId))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `item ${item.id} references unknown scale ${item.scaleId}`,
        });
      if (item.sectionKey && !sectionKeys.has(item.sectionKey))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `item ${item.id} references unknown section ${item.sectionKey}`,
        });
      if (item.position != null) {
        if (itemPositions.has(item.position))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `duplicate item position: ${item.position}`,
          });
        itemPositions.add(item.position);
      }
    }

    for (const dimension of m.dimensions) {
      if (!m.items.some((item) => item.dimensionKey === dimension.key))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `dimension ${dimension.key} has no items`,
        });
      if (dimension.scoreRange && dimension.scoreRange[0] > dimension.scoreRange[1])
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `dimension ${dimension.key} has invalid score range`,
        });
    }

    if (m.scoring.method === "sum_by_dimension") {
      if (m.items.some((item) => item.required !== true))
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "sum scoring requires every item" });
      if (!m.governance || !m.sourceLock || !m.sections)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "canonical sum scoring requires governance, sourceLock and sections",
        });
    }
  });

export type InstrumentManifest = z.infer<typeof InstrumentManifestSchema>;
