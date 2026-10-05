// P2.1 — Shared read contract and rules for governed GRO actions.
//
// Single source for every operational surface that shows actions: the actions
// page, dashboard, notification bell, cockpit/executive overview and the PDF
// documents. All of them read `gro_action_overview` (security_invoker view:
// action → approved review → signal, with org/cycle consistency) through
// `fetchGroActions`, and derive phases, deadlines, labels and counts from the
// functions below — so they cannot disagree.
//
// Kept free of runtime imports other than ./operational.ts (types are erased),
// so Node can load it directly: scripts/smoke-gro-actions-journey.mjs runs the
// exact same rules against the real local database.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../integrations/supabase/types";
import {
  ACTION_STATUS,
  CONTROL_HIERARCHY,
  type ActionStatus,
  type ControlHierarchy,
} from "./operational.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Read contract
// ─────────────────────────────────────────────────────────────────────────────

export const EFFECTIVENESS_RESULTS = ["effective", "partial", "ineffective"] as const;
export type EffectivenessResult = (typeof EFFECTIVENESS_RESULTS)[number];

/** One governed action, with cycle and dimension resolved through its evidence chain. */
export type GroActionRow = {
  id: string;
  organization_id: string;
  cycle_id: string;
  signal_id: string;
  approved_review_id: string;
  dimension_position: number;
  dimension_key: string;
  dimension_label: string;
  risk_classification: string | null;
  title: string;
  description: string;
  control_hierarchy: ControlHierarchy;
  owner_name: string;
  /** Implementation deadline (date-only, YYYY-MM-DD). */
  due_date: string;
  /** Effectiveness review date (date-only, YYYY-MM-DD). */
  review_date: string;
  resources: string;
  effectiveness_criterion: string;
  status: ActionStatus;
  version: number;
  created_at: string;
  updated_at: string;
  latest_effectiveness_result: EffectivenessResult | null;
  latest_effectiveness_at: string | null;
  next_review_date: string | null;
};

export const GRO_ACTION_OVERVIEW_COLUMNS =
  "id,organization_id,cycle_id,signal_id,approved_review_id,dimension_position,dimension_key,dimension_label,risk_classification,title,description,control_hierarchy,owner_name,due_date,review_date,resources,effectiveness_criterion,status,version,created_at,updated_at,latest_effectiveness_result,latest_effectiveness_at,next_review_date";

/** Page size for reading `gro_action_overview` (PostgREST's own per-request cap is 1000). */
export const GRO_ACTION_PAGE_SIZE = 500;

/**
 * Hard safety ceiling on a single read. Real organizational plans are
 * expected to stay several orders of magnitude below this. Reaching it raises
 * `GroActionsReadError` instead of returning a truncated list — a document or
 * dashboard must never silently drop actions past this point.
 */
export const GRO_ACTION_MAX_ROWS = 20_000;

export class GroActionsReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GroActionsReadError";
  }
}

type RawRow = { [K in keyof GroActionRow]?: unknown };

function req<T>(row: RawRow, key: keyof GroActionRow, ok: (v: unknown) => v is T): T {
  const v = row[key];
  if (!ok(v)) throw new GroActionsReadError(`gro_action_overview: invalid ${String(key)}`);
  return v;
}
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number";
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";
const isStatus = (v: unknown): v is ActionStatus =>
  typeof v === "string" && (ACTION_STATUS as readonly string[]).includes(v);
const isHierarchy = (v: unknown): v is ControlHierarchy =>
  typeof v === "string" && (CONTROL_HIERARCHY as readonly string[]).includes(v);
const isResultOrNull = (v: unknown): v is EffectivenessResult | null =>
  v === null || (typeof v === "string" && (EFFECTIVENESS_RESULTS as readonly string[]).includes(v));

/**
 * Validates one view row. The generator types every view column as nullable;
 * the view's joins guarantee them, so a violation is a contract error — it is
 * raised, never rendered as a partial row or silently dropped.
 */
export function parseGroActionRow(row: RawRow): GroActionRow {
  return {
    id: req(row, "id", isStr),
    organization_id: req(row, "organization_id", isStr),
    cycle_id: req(row, "cycle_id", isStr),
    signal_id: req(row, "signal_id", isStr),
    approved_review_id: req(row, "approved_review_id", isStr),
    dimension_position: req(row, "dimension_position", isNum),
    dimension_key: req(row, "dimension_key", isStr),
    dimension_label: req(row, "dimension_label", isStr),
    risk_classification: req(row, "risk_classification", isStrOrNull),
    title: req(row, "title", isStr),
    description: req(row, "description", isStr),
    control_hierarchy: req(row, "control_hierarchy", isHierarchy),
    owner_name: req(row, "owner_name", isStr),
    due_date: req(row, "due_date", isStr),
    review_date: req(row, "review_date", isStr),
    resources: req(row, "resources", isStr),
    effectiveness_criterion: req(row, "effectiveness_criterion", isStr),
    status: req(row, "status", isStatus),
    version: req(row, "version", isNum),
    created_at: req(row, "created_at", isStr),
    updated_at: req(row, "updated_at", isStr),
    latest_effectiveness_result: req(row, "latest_effectiveness_result", isResultOrNull),
    latest_effectiveness_at: req(row, "latest_effectiveness_at", isStrOrNull),
    next_review_date: req(row, "next_review_date", isStrOrNull),
  };
}

export type GroActionFilter = {
  /** Explicit org filter (defense in depth; RLS already restricts to the caller's org). */
  organizationId?: string;
  /** Restrict to one cycle. `null`/`undefined` = every cycle of the org. */
  cycleId?: string | null;
};

/**
 * Reads EVERY governed action matching `filter`, paginating explicitly so no
 * row is silently dropped below `GRO_ACTION_MAX_ROWS`. Throws
 * `GroActionsReadError` on any query error or on reaching the safety ceiling,
 * so callers can distinguish "no actions" (empty array) from "could not read
 * the full list".
 */
export async function fetchGroActions(
  client: SupabaseClient<Database>,
  filter: GroActionFilter = {},
): Promise<GroActionRow[]> {
  const source = client as unknown as SupabaseClient;
  const rows: GroActionRow[] = [];
  // Keyset pagination on (due_date, created_at, id) — all three are part of
  // the fixed read contract, so the page boundary is deterministic even with
  // duplicate due_date/created_at values, and no row can be skipped or
  // repeated across pages regardless of concurrent writes between requests.
  let cursor: { due_date: string; created_at: string; id: string } | null = null;
  for (;;) {
    let query = source.from("gro_action_overview").select(GRO_ACTION_OVERVIEW_COLUMNS);
    if (filter.organizationId) query = query.eq("organization_id", filter.organizationId);
    if (filter.cycleId) query = query.eq("cycle_id", filter.cycleId);
    if (cursor) {
      const { due_date, created_at, id } = cursor;
      query = query.or(
        `due_date.gt.${due_date},` +
          `and(due_date.eq.${due_date},created_at.gt.${created_at}),` +
          `and(due_date.eq.${due_date},created_at.eq.${created_at},id.gt.${id})`,
      );
    }
    const { data, error } = await query
      .order("due_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(GRO_ACTION_PAGE_SIZE);
    if (error) throw new GroActionsReadError(error.message);
    const page = (data ?? []).map((row) => parseGroActionRow(row as RawRow));
    rows.push(...page);
    if (rows.length > GRO_ACTION_MAX_ROWS) {
      throw new GroActionsReadError(
        `gro_action_overview: more than ${GRO_ACTION_MAX_ROWS} rows match this filter; refusing to return a silently truncated list`,
      );
    }
    if (page.length < GRO_ACTION_PAGE_SIZE) break;
    const last = page[page.length - 1];
    cursor = { due_date: last.due_date, created_at: last.created_at, id: last.id };
  }
  return rows;
}

/**
 * Reads the FULL set of action ids that have at least one evidence row, under
 * the caller's RLS (gro_action_evidence requires action_write). Paginates by
 * the `id` primary key (stable keyset) so the result is complete regardless of
 * the API's per-request row cap. Throws `GroActionsReadError` on any page error
 * or on reaching the safety ceiling — so a partial read is never mistaken for
 * "these actions have no evidence".
 *
 * Returns a Set for O(1) membership. Only `id`/`action_id` are read; evidence
 * content is never pulled into the client for this metric.
 */
export async function fetchActionIdsWithEvidence(
  client: SupabaseClient<Database>,
): Promise<Set<string>> {
  const actionIds = new Set<string>();
  let seen = 0;
  let cursorId: string | null = null;
  for (;;) {
    let query = client.from("gro_action_evidence").select("id,action_id");
    if (cursorId) query = query.gt("id", cursorId);
    const { data, error } = await query
      .order("id", { ascending: true })
      .limit(GRO_ACTION_PAGE_SIZE);
    if (error) throw new GroActionsReadError(error.message);
    const page = data ?? [];
    for (const row of page) actionIds.add(row.action_id);
    seen += page.length;
    if (seen > GRO_ACTION_MAX_ROWS) {
      throw new GroActionsReadError(
        `gro_action_evidence: more than ${GRO_ACTION_MAX_ROWS} rows match; refusing to compute the evidence metric from a truncated read`,
      );
    }
    if (page.length < GRO_ACTION_PAGE_SIZE) break;
    cursorId = page[page.length - 1].id;
  }
  return actionIds;
}

// ─────────────────────────────────────────────────────────────────────────────
// Canonical states, phases and labels (pt-BR)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * PDCA phase of an action. Keeps the three post-execution stages distinct:
 * implemented (evidence attached, awaiting effectiveness review), effectiveness
 * reviewed (result recorded, awaiting close or corrective loop) and closed.
 */
export type ActionPhase =
  "execution" | "awaiting_effectiveness" | "effectiveness_reviewed" | "closed";

export const ACTION_PHASE: Record<ActionStatus, ActionPhase> = {
  planned: "execution",
  in_progress: "execution",
  blocked: "execution",
  implemented: "awaiting_effectiveness",
  effectiveness_reviewed: "effectiveness_reviewed",
  closed: "closed",
};

export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  planned: "Planejada",
  in_progress: "Em implementação",
  blocked: "Bloqueada",
  implemented: "Implementada",
  effectiveness_reviewed: "Eficácia avaliada",
  closed: "Encerrada",
};

export const ACTION_PHASE_LABEL: Record<ActionPhase, string> = {
  execution: "Em execução",
  awaiting_effectiveness: "Aguardando avaliação de eficácia",
  effectiveness_reviewed: "Eficácia avaliada",
  closed: "Encerrada",
};

export const CONTROL_HIERARCHY_LABEL: Record<ControlHierarchy, string> = {
  elimination: "Eliminação",
  substitution: "Substituição",
  engineering_organizational: "Engenharia/organizacional",
  administrative: "Administrativo",
  ppe: "EPI",
  support: "Apoio",
};

export const EFFECTIVENESS_RESULT_LABEL: Record<EffectivenessResult, string> = {
  effective: "Eficaz",
  partial: "Parcialmente eficaz",
  ineffective: "Ineficaz",
};

/**
 * Allowed transitions — mirrors public.transition_gro_action (the DB remains
 * the authority and also enforces evidence/effectiveness preconditions).
 */
export const ACTION_TRANSITIONS: Record<ActionStatus, readonly ActionStatus[]> = {
  planned: ["in_progress", "blocked"],
  blocked: ["in_progress"],
  in_progress: ["implemented", "blocked"],
  implemented: ["effectiveness_reviewed"],
  effectiveness_reviewed: ["closed", "in_progress"],
  closed: [],
};

/**
 * Transitions worth offering in the UI. Closing requires an `effective` latest
 * result (DB: effective_result_required_to_close), so it is only offered then;
 * otherwise the corrective loop back to in_progress is offered.
 */
export function availableActionTransitions(
  action: Pick<GroActionRow, "status" | "latest_effectiveness_result">,
): ActionStatus[] {
  return ACTION_TRANSITIONS[action.status].filter((to) => {
    if (action.status !== "effectiveness_reviewed") return true;
    const effective = action.latest_effectiveness_result === "effective";
    return to === "closed" ? effective : !effective;
  });
}

export function actionTransitionLabel(from: ActionStatus, to: ActionStatus): string {
  if (to === "in_progress") {
    if (from === "planned") return "Iniciar implementação";
    if (from === "blocked") return "Retomar implementação";
    return "Reabrir para ação corretiva";
  }
  if (to === "blocked") return "Marcar como bloqueada";
  if (to === "implemented") return "Marcar como implementada";
  if (to === "effectiveness_reviewed") return "Confirmar avaliação de eficácia";
  if (to === "closed") return "Encerrar ação";
  return ACTION_STATUS_LABEL[to];
}

/** Status label, with the recorded result when effectiveness was reviewed. */
export function actionStatusDisplay(
  action: Pick<GroActionRow, "status" | "latest_effectiveness_result">,
): string {
  const base = ACTION_STATUS_LABEL[action.status];
  if (action.status === "effectiveness_reviewed" && action.latest_effectiveness_result) {
    return `${base} (${EFFECTIVENESS_RESULT_LABEL[action.latest_effectiveness_result]})`;
  }
  return base;
}

// ─────────────────────────────────────────────────────────────────────────────
// Dates and deadlines
// ─────────────────────────────────────────────────────────────────────────────

/** Operational calendar. Due/review dates are date-only and compared in this zone. */
export const OPERATIONAL_TIME_ZONE = "America/Sao_Paulo";
export const DUE_SOON_DAYS = 7;

/** Today's date (YYYY-MM-DD) in the operational time zone. */
export function operationalToday(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: OPERATIONAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function isoDateToUtcMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole calendar days from `today` to `date` (negative = past). Both YYYY-MM-DD. */
export function daysUntilDate(date: string, today: string): number {
  return Math.round((isoDateToUtcMs(date) - isoDateToUtcMs(today)) / 86_400_000);
}

/** Formats a date-only value without time-zone shift (e.g. "05/10/2026"). */
export function formatIsoDate(iso: string, style: "short" | "numeric" = "numeric"): string {
  const opts: Intl.DateTimeFormatOptions =
    style === "short"
      ? { day: "2-digit", month: "short", timeZone: "UTC" }
      : { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat("pt-BR", opts).format(new Date(isoDateToUtcMs(iso)));
}

export type ActionDeadlineKind = "implementation" | "effectiveness_review";

export const ACTION_DEADLINE_LABEL: Record<ActionDeadlineKind, string> = {
  implementation: "Prazo de implementação",
  effectiveness_review: "Revisão de eficácia",
};

export type ActionDeadline = {
  kind: ActionDeadlineKind;
  date: string;
  daysLeft: number;
  overdue: boolean;
  dueSoon: boolean;
};

/**
 * The single deadline currently binding an action:
 *  - execution (planned / in_progress / blocked) → `due_date` (implementation);
 *  - implemented → `review_date` (effectiveness review still to be recorded);
 *  - effectiveness_reviewed / closed → none (no pending dated commitment).
 * Overdue = date strictly before today; due soon = today .. today+7.
 */
export function actionDeadline(
  action: Pick<GroActionRow, "status" | "due_date" | "review_date">,
  today: string,
): ActionDeadline | null {
  const phase = ACTION_PHASE[action.status];
  let kind: ActionDeadlineKind;
  let date: string;
  if (phase === "execution") {
    kind = "implementation";
    date = action.due_date;
  } else if (phase === "awaiting_effectiveness") {
    kind = "effectiveness_review";
    date = action.review_date;
  } else {
    return null;
  }
  const daysLeft = daysUntilDate(date, today);
  return {
    kind,
    date,
    daysLeft,
    overdue: daysLeft < 0,
    dueSoon: daysLeft >= 0 && daysLeft <= DUE_SOON_DAYS,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Indicators
// ─────────────────────────────────────────────────────────────────────────────

export type GroActionSummary = {
  total: number;
  byStatus: Record<ActionStatus, number>;
  /** planned + in_progress + blocked */
  execution: number;
  blocked: number;
  /** implemented, awaiting effectiveness review */
  awaitingEffectiveness: number;
  effectivenessReviewed: number;
  closed: number;
  /** every action not closed */
  open: number;
  overdue: number;
  overdueImplementation: number;
  overdueEffectivenessReview: number;
  dueSoon: number;
  /** Earliest non-overdue pending deadline. */
  next: { action: GroActionRow; deadline: ActionDeadline } | null;
};

export function summarizeGroActions(
  rows: readonly GroActionRow[],
  today: string,
): GroActionSummary {
  const byStatus = Object.fromEntries(ACTION_STATUS.map((s) => [s, 0])) as Record<
    ActionStatus,
    number
  >;
  let overdueImplementation = 0;
  let overdueEffectivenessReview = 0;
  let dueSoon = 0;
  let next: GroActionSummary["next"] = null;
  for (const action of rows) {
    byStatus[action.status] += 1;
    const deadline = actionDeadline(action, today);
    if (!deadline) continue;
    if (deadline.overdue) {
      if (deadline.kind === "implementation") overdueImplementation += 1;
      else overdueEffectivenessReview += 1;
      continue;
    }
    if (deadline.dueSoon) dueSoon += 1;
    if (!next || deadline.date < next.deadline.date) next = { action, deadline };
  }
  const execution = byStatus.planned + byStatus.in_progress + byStatus.blocked;
  return {
    total: rows.length,
    byStatus,
    execution,
    blocked: byStatus.blocked,
    awaitingEffectiveness: byStatus.implemented,
    effectivenessReviewed: byStatus.effectiveness_reviewed,
    closed: byStatus.closed,
    open: rows.length - byStatus.closed,
    overdue: overdueImplementation + overdueEffectivenessReview,
    overdueImplementation,
    overdueEffectivenessReview,
    dueSoon,
    next,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Notifications
// ─────────────────────────────────────────────────────────────────────────────

export type ActionNotice = {
  /** Stable per action AND deadline kind, so dismissing one deadline never hides the next. */
  id: string;
  actionId: string;
  tone: "danger" | "warn";
  title: string;
  body: string;
};

export function actionNotices(rows: readonly GroActionRow[], today: string): ActionNotice[] {
  const out: ActionNotice[] = [];
  for (const action of rows) {
    const deadline = actionDeadline(action, today);
    if (!deadline || (!deadline.overdue && !deadline.dueSoon)) continue;
    const impl = deadline.kind === "implementation";
    if (deadline.overdue) {
      out.push({
        id: `gro-action-overdue-${deadline.kind}-${action.id}`,
        actionId: action.id,
        tone: "danger",
        title: impl ? "Prazo de implementação vencido" : "Revisão de eficácia vencida",
        body: `${action.title} · ${Math.abs(deadline.daysLeft)}d de atraso`,
      });
    } else {
      out.push({
        id: `gro-action-due-${deadline.kind}-${action.id}`,
        actionId: action.id,
        tone: "warn",
        title: impl ? "Prazo de implementação próximo" : "Revisão de eficácia próxima",
        body: `${action.title} · ${deadline.daysLeft === 0 ? "hoje" : `em ${deadline.daysLeft}d`}`,
      });
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Documents
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Actions for a document: governed actions of `organizationId`, restricted to
 * `cycleId` when given (a cycle document never includes another cycle's
 * actions). Throws on read failure — a document must not claim "no actions".
 */
export async function loadDocumentActions(
  client: SupabaseClient<Database>,
  organizationId: string,
  cycleId: string | null,
): Promise<DocumentAction[]> {
  return toDocumentActions(await fetchGroActions(client, { organizationId, cycleId }));
}

/** Shape consumed by src/lib/pdf-builder.server.ts (labels already resolved). */
export type DocumentAction = {
  title: string;
  dimension: string;
  control_level: string;
  status: string;
  owner_name: string | null;
  /**
   * The deadline for the action's CURRENT phase, already labelled, so the PDF
   * never shows a stale implementation date for an action that is past it:
   *  - execution → "Impl.: dd/mm/aaaa" (implementation due date);
   *  - implemented → "Eficácia: dd/mm/aaaa" (effectiveness review date);
   *  - effectiveness_reviewed / closed → "—" (no pending dated commitment).
   */
  deadline: string;
};

/** Phase-aware deadline cell for documents (date + short phase marker). */
export function documentDeadlineCell(
  action: Pick<GroActionRow, "status" | "due_date" | "review_date">,
): string {
  const phase = ACTION_PHASE[action.status];
  if (phase === "execution") return `Impl.: ${formatIsoDate(action.due_date)}`;
  if (phase === "awaiting_effectiveness") return `Eficácia: ${formatIsoDate(action.review_date)}`;
  return "—";
}

export function toDocumentActions(rows: readonly GroActionRow[]): DocumentAction[] {
  return rows.map((a) => ({
    title: a.title,
    dimension: a.dimension_label,
    control_level: CONTROL_HIERARCHY_LABEL[a.control_hierarchy],
    status: actionStatusDisplay(a),
    owner_name: a.owner_name,
    deadline: documentDeadlineCell(a),
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// UI capability/metric states (pure; shared by actions page and cockpit so the
// gating rules are identical and unit-testable without a DOM).
// ─────────────────────────────────────────────────────────────────────────────

/** Async read status, modelled on React Query's flags (success requires data). */
export type AsyncStatus = "loading" | "error" | "success";

/**
 * Create/mutate capability for the actions page. A mutation is offered ONLY
 * when the capability probe has confirmed the writer role. Probe loading/error
 * is kept distinct from a confirmed denial (viewer) — "não verificada" must
 * never be presented as a confirmed "no permission".
 */
export type CreateCapability = "writer" | "viewer" | "loading" | "error";

export function createCapabilityState(probe: {
  status: AsyncStatus;
  canWrite: boolean | undefined;
}): CreateCapability {
  if (probe.status === "loading") return "loading";
  if (probe.status === "error") return "error";
  return probe.canWrite === true ? "writer" : "viewer";
}

/**
 * "Ações sem evidência" metric state. The count is trustworthy ONLY when the
 * capability probe confirmed a writer AND the evidence read fully succeeded.
 * Any other combination is ambiguous and yields loading / restricted / error —
 * never a number, and never an "action without evidence" alert.
 */
export type EvidenceMetricState =
  | { kind: "ready"; count: number }
  | { kind: "loading" }
  | { kind: "restricted" }
  | { kind: "error" };

export function evidenceAwaitingState(input: {
  capability: { status: AsyncStatus; canWrite: boolean | undefined };
  actionsStatus: AsyncStatus;
  actions: readonly Pick<GroActionRow, "id" | "status">[];
  evidenceStatus: AsyncStatus;
  /**
   * Set of action ids that have at least one evidence row, from a COMPLETE
   * paginated read (see fetchActionIdsWithEvidence). `undefined` means the read
   * did not fully succeed and the count must not be computed.
   */
  actionIdsWithEvidence: ReadonlySet<string> | undefined;
}): EvidenceMetricState {
  if (input.capability.status === "loading" || input.actionsStatus === "loading")
    return { kind: "loading" };
  if (input.capability.status === "error") return { kind: "error" };
  if (input.capability.canWrite !== true) return { kind: "restricted" };
  if (input.actionsStatus === "error") return { kind: "error" };
  // Writer confirmed → the evidence read itself must have fully succeeded.
  if (input.evidenceStatus === "loading") return { kind: "loading" };
  if (input.evidenceStatus === "error" || input.actionIdsWithEvidence === undefined)
    return { kind: "error" };
  const count = input.actions.filter(
    (a) => a.status === "in_progress" && !input.actionIdsWithEvidence!.has(a.id),
  ).length;
  return { kind: "ready", count };
}

// ─────────────────────────────────────────────────────────────────────────────
// Role capability (client-side mirror of operational_role_allowed action_write)
// ─────────────────────────────────────────────────────────────────────────────

/** Roles that `operational_role_allowed(..., 'action_write')` accepts (DB B3). */
export const ACTION_WRITE_ROLES = [
  "owner",
  "admin",
  "manager",
] as const satisfies readonly Database["public"]["Enums"]["app_role"][];

/**
 * Whether the current user holds `action_write` (owner/admin/manager) in their
 * organization. Calls `can_write_gro_actions()` — a SECURITY DEFINER wrapper
 * over `operational_role_allowed(current_org(), 'action_write')`, so it needs no
 * grant on `user_roles` (which the client cannot read) and exposes only this
 * boolean.
 *
 * Used ONLY to shape the UI — it never grants access; every write still goes
 * through a governed RPC and every read is still subject to RLS. It lets the UI
 * tell "no evidence exists" (has action_write, zero evidence rows) apart from
 * "evidence not visible to this role" (no action_write), so an RLS-filtered
 * empty result is never shown as "action without evidence".
 *
 * ACTION_WRITE_ROLES documents the equivalent role set (asserted in tests).
 */
export async function fetchActionWriteCapability(
  client: SupabaseClient<Database>,
): Promise<boolean> {
  const source = client as unknown as SupabaseClient;
  const { data, error } = await source.rpc("can_write_gro_actions");
  if (error) throw new GroActionsReadError(error.message);
  return data === true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Query keys (React Query) — every action-derived query lives under one root,
// so a single invalidation after any action mutation refreshes all surfaces.
// ─────────────────────────────────────────────────────────────────────────────

export const GRO_ACTIONS_QUERY_ROOT = ["gro-actions"] as const;

export const groActionQueryKeys = {
  root: GRO_ACTIONS_QUERY_ROOT,
  list: () => [...GRO_ACTIONS_QUERY_ROOT, "list"] as const,
  dashboard: () => [...GRO_ACTIONS_QUERY_ROOT, "dashboard"] as const,
  notifications: () => [...GRO_ACTIONS_QUERY_ROOT, "notifications"] as const,
  overview: () => [...GRO_ACTIONS_QUERY_ROOT, "overview"] as const,
  overviewEvidence: () => [...GRO_ACTIONS_QUERY_ROOT, "overview-evidence"] as const,
  overviewEffectiveness: () => [...GRO_ACTIONS_QUERY_ROOT, "overview-effectiveness"] as const,
  evidence: (actionId: string) => [...GRO_ACTIONS_QUERY_ROOT, "evidence", actionId] as const,
  approvedReviews: () => [...GRO_ACTIONS_QUERY_ROOT, "approved-reviews"] as const,
  actionWrite: () => [...GRO_ACTIONS_QUERY_ROOT, "action-write-capability"] as const,
};

/** Minimal structural type so this module stays free of a React Query import. */
type Invalidator = {
  invalidateQueries: (filters: { queryKey: readonly unknown[] }) => Promise<void>;
};

/** Refreshes every action-derived query (list, dashboard, bell, overview, evidence). */
export function invalidateGroActionQueries(queryClient: Invalidator): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: GRO_ACTIONS_QUERY_ROOT });
}
