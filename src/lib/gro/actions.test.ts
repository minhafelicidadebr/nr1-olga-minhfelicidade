import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ACTION_STATUS, type ActionStatus } from "./operational";
import {
  ACTION_TRANSITIONS,
  ACTION_WRITE_ROLES,
  GRO_ACTION_MAX_ROWS,
  GRO_ACTION_PAGE_SIZE,
  GroActionsReadError,
  actionDeadline,
  actionNotices,
  actionStatusDisplay,
  availableActionTransitions,
  daysUntilDate,
  documentDeadlineCell,
  fetchActionWriteCapability,
  fetchGroActions,
  formatIsoDate,
  groActionQueryKeys,
  invalidateGroActionQueries,
  loadDocumentActions,
  operationalToday,
  parseGroActionRow,
  summarizeGroActions,
  toDocumentActions,
  type GroActionRow,
} from "./actions";

const TODAY = "2026-09-26";

function row(overrides: Partial<GroActionRow> = {}): GroActionRow {
  return {
    id: "a-1",
    organization_id: "org-a",
    cycle_id: "cycle-1",
    signal_id: "sig-1",
    approved_review_id: "rev-1",
    dimension_position: 1,
    dimension_key: "demandas_quantitativas",
    dimension_label: "Demandas quantitativas",
    risk_classification: "moderado",
    title: "Ação A",
    description: "",
    control_hierarchy: "administrative",
    owner_name: "Resp",
    due_date: "2026-10-10",
    review_date: "2026-11-10",
    resources: "r",
    effectiveness_criterion: "c",
    status: "planned",
    version: 1,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-09-01T00:00:00Z",
    latest_effectiveness_result: null,
    latest_effectiveness_at: null,
    next_review_date: null,
    ...overrides,
  };
}

type Call = { method: string; args: unknown[] };

/**
 * Mock that serves ALL rows across keyset pages: each query resolves at most
 * GRO_ACTION_PAGE_SIZE rows (ordered by due_date, created_at, id) strictly
 * after the cursor encoded in the last `.or(...)`. A single `error` short-
 * circuits every page.
 */
function mockClient(opts: { data?: unknown[] | null; error?: { message: string } | null }) {
  const calls: Call[] = [];
  const all = (opts.data ?? []) as GroActionRow[];
  const error = opts.error ?? null;
  const sorted = [...all].sort((a, b) =>
    a.due_date !== b.due_date
      ? a.due_date < b.due_date
        ? -1
        : 1
      : a.created_at !== b.created_at
        ? a.created_at < b.created_at
          ? -1
          : 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0,
  );

  function makeBuilder() {
    let orFilter: string | undefined;
    const builder: Record<string, unknown> = {
      select: (...args: unknown[]) => (calls.push({ method: "select", args }), builder),
      eq: (...args: unknown[]) => (calls.push({ method: "eq", args }), builder),
      in: (...args: unknown[]) => (calls.push({ method: "in", args }), builder),
      or: (...args: unknown[]) => {
        calls.push({ method: "or", args });
        orFilter = args[0] as string;
        return builder;
      },
      order: (...args: unknown[]) => (calls.push({ method: "order", args }), builder),
      limit: (size: number) => {
        calls.push({ method: "limit", args: [size] });
        if (error) return Promise.resolve({ data: null, error });
        // Decode the keyset cursor from the last `.or(...)`, if any.
        let after = -1;
        if (orFilter) {
          const m = orFilter.match(/id\.gt\.([^)]+)/);
          const cursorId = m?.[1];
          after = sorted.findIndex((r) => r.id === cursorId);
        }
        const page = sorted.slice(after + 1, after + 1 + size);
        return Promise.resolve({ data: page, error: null });
      },
    };
    return builder;
  }

  const client = {
    from: (table: string) => (calls.push({ method: "from", args: [table] }), makeBuilder()),
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

describe("read contract", () => {
  it("parses a valid view row", () => {
    expect(parseGroActionRow(row())).toEqual(row());
  });

  it("rejects rows violating the contract instead of rendering them", () => {
    expect(() => parseGroActionRow({ ...row(), cycle_id: null })).toThrow(GroActionsReadError);
    expect(() => parseGroActionRow({ ...row(), status: "done" })).toThrow(/status/);
    expect(() => parseGroActionRow({ ...row(), control_hierarchy: "engineering" })).toThrow(
      /control_hierarchy/,
    );
    expect(() => parseGroActionRow({ ...row(), latest_effectiveness_result: "ok" })).toThrow();
  });

  it("reads gro_action_overview with org and cycle filters", async () => {
    const { client, calls } = mockClient({ data: [row()], error: null });
    const rows = await fetchGroActions(client, { organizationId: "org-a", cycleId: "cycle-1" });
    expect(rows).toHaveLength(1);
    expect(calls[0]).toEqual({ method: "from", args: ["gro_action_overview"] });
    expect(calls).toContainEqual({ method: "eq", args: ["organization_id", "org-a"] });
    expect(calls).toContainEqual({ method: "eq", args: ["cycle_id", "cycle-1"] });
  });

  it("applies no cycle filter when none is requested", async () => {
    const { client, calls } = mockClient({ data: [], error: null });
    await fetchGroActions(client, { cycleId: null });
    expect(calls.filter((c) => c.method === "eq")).toEqual([]);
  });

  it("distinguishes empty result from read failure", async () => {
    const empty = mockClient({ data: [], error: null });
    await expect(fetchGroActions(empty.client)).resolves.toEqual([]);
    const failing = mockClient({ data: null, error: { message: "permission denied" } });
    await expect(fetchGroActions(failing.client)).rejects.toBeInstanceOf(GroActionsReadError);
  });

  it("documents load only the requested org and cycle, with labels", async () => {
    const { client, calls } = mockClient({
      data: [row({ status: "effectiveness_reviewed", latest_effectiveness_result: "partial" })],
      error: null,
    });
    const actions = await loadDocumentActions(client, "org-a", "cycle-1");
    expect(calls).toContainEqual({ method: "eq", args: ["organization_id", "org-a"] });
    expect(calls).toContainEqual({ method: "eq", args: ["cycle_id", "cycle-1"] });
    expect(actions).toEqual([
      {
        title: "Ação A",
        dimension: "Demandas quantitativas",
        control_level: "Administrativo",
        status: "Eficácia avaliada (Parcialmente eficaz)",
        owner_name: "Resp",
        // effectiveness_reviewed → no pending dated commitment.
        deadline: "—",
      },
    ]);
  });

  it("reads every page without silently truncating a list larger than one page", async () => {
    const big = Array.from({ length: GRO_ACTION_PAGE_SIZE * 2 + 7 }, (_, i) =>
      row({ id: `a-${String(i).padStart(5, "0")}`, due_date: "2026-10-10" }),
    );
    const { client, calls } = mockClient({ data: big });
    const rows = await fetchGroActions(client);
    expect(rows).toHaveLength(big.length);
    // No duplicates and no gaps: every id present exactly once.
    expect(new Set(rows.map((r) => r.id)).size).toBe(big.length);
    // Pagination actually happened (more than one page fetched, cursor used).
    const pages = calls.filter((c) => c.method === "limit").length;
    expect(pages).toBe(3);
    expect(calls.some((c) => c.method === "or")).toBe(true);
  });

  it("fails loudly instead of truncating past the safety ceiling", async () => {
    const over = Array.from({ length: GRO_ACTION_MAX_ROWS + 1 }, (_, i) =>
      row({ id: `a-${String(i).padStart(6, "0")}`, due_date: "2026-10-10" }),
    );
    const { client } = mockClient({ data: over });
    await expect(fetchGroActions(client)).rejects.toThrow(/more than .* rows/);
  });

  it("document generation fails (does not claim 'no actions') when the read fails", async () => {
    const { client } = mockClient({ data: null, error: { message: "boom" } });
    await expect(loadDocumentActions(client, "org-a", null)).rejects.toThrow("boom");
  });
});

describe("dates", () => {
  it("computes today in America/Sao_Paulo, not UTC", () => {
    // 02:00 UTC on Oct 1st is still Sep 30th in São Paulo (UTC-3).
    expect(operationalToday(new Date("2026-10-01T02:00:00Z"))).toBe("2026-09-30");
    expect(operationalToday(new Date("2026-10-01T04:00:00Z"))).toBe("2026-10-01");
  });

  it("counts calendar days between date-only values", () => {
    expect(daysUntilDate("2026-09-26", TODAY)).toBe(0);
    expect(daysUntilDate("2026-09-25", TODAY)).toBe(-1);
    expect(daysUntilDate("2026-10-03", TODAY)).toBe(7);
    expect(daysUntilDate("2027-02-28", "2026-10-26")).toBe(125); // across DST boundary
  });

  it("formats date-only values without shifting the day", () => {
    expect(formatIsoDate("2026-10-01")).toBe("01/10/2026");
  });
});

describe("deadlines (canonical phases)", () => {
  it("execution statuses are bound by the implementation due date", () => {
    for (const status of ["planned", "in_progress", "blocked"] as const) {
      expect(actionDeadline(row({ status, due_date: "2026-09-25" }), TODAY)).toMatchObject({
        kind: "implementation",
        overdue: true,
        daysLeft: -1,
      });
    }
  });

  it("implemented is bound by the effectiveness review date, not the due date", () => {
    const d = actionDeadline(
      row({ status: "implemented", due_date: "2026-01-01", review_date: "2026-09-30" }),
      TODAY,
    );
    expect(d).toMatchObject({ kind: "effectiveness_review", overdue: false, dueSoon: true });
  });

  it("effectiveness_reviewed and closed carry no pending deadline", () => {
    expect(
      actionDeadline(row({ status: "effectiveness_reviewed", due_date: "2020-01-01" }), TODAY),
    ).toBeNull();
    expect(actionDeadline(row({ status: "closed", due_date: "2020-01-01" }), TODAY)).toBeNull();
  });

  it("due today is due soon, not overdue; due-soon window is 7 days", () => {
    expect(actionDeadline(row({ due_date: TODAY }), TODAY)).toMatchObject({
      overdue: false,
      dueSoon: true,
    });
    expect(actionDeadline(row({ due_date: "2026-10-03" }), TODAY)).toMatchObject({ dueSoon: true });
    expect(actionDeadline(row({ due_date: "2026-10-04" }), TODAY)).toMatchObject({
      dueSoon: false,
    });
  });
});

describe("indicators", () => {
  const rows = [
    row({ id: "p", status: "planned", due_date: "2026-09-20" }), // overdue implementation
    row({ id: "b", status: "blocked", due_date: "2026-09-28" }), // due soon
    row({ id: "i", status: "implemented", review_date: "2026-09-01" }), // overdue effectiveness
    row({ id: "e", status: "effectiveness_reviewed", latest_effectiveness_result: "effective" }),
    row({ id: "c", status: "closed", due_date: "2020-01-01" }),
    row({ id: "n", status: "in_progress", due_date: "2026-12-01" }),
  ];

  it("keeps implemented, effectiveness reviewed and closed distinct", () => {
    const s = summarizeGroActions(rows, TODAY);
    expect(s).toMatchObject({
      total: 6,
      execution: 3,
      blocked: 1,
      awaitingEffectiveness: 1,
      effectivenessReviewed: 1,
      closed: 1,
      open: 5,
      overdue: 2,
      overdueImplementation: 1,
      overdueEffectivenessReview: 1,
      dueSoon: 1,
    });
    expect(s.next?.action.id).toBe("b");
    expect(Object.keys(s.byStatus).sort()).toEqual([...ACTION_STATUS].sort());
  });

  it("an empty plan has zero indicators and no next deadline", () => {
    expect(summarizeGroActions([], TODAY)).toMatchObject({ total: 0, overdue: 0, next: null });
  });

  it("notifications follow the same deadline rule, with per-kind ids", () => {
    const notices = actionNotices(rows, TODAY);
    expect(notices.map((n) => n.id)).toEqual([
      "gro-action-overdue-implementation-p",
      "gro-action-due-implementation-b",
      "gro-action-overdue-effectiveness_review-i",
    ]);
    expect(notices[0]).toMatchObject({ tone: "danger", body: "Ação A · 6d de atraso" });
    expect(notices[1]).toMatchObject({ tone: "warn", body: "Ação A · em 2d" });
  });
});

describe("transitions and labels", () => {
  it("closing is offered only after an effective result; otherwise the corrective loop", () => {
    expect(
      availableActionTransitions(
        row({ status: "effectiveness_reviewed", latest_effectiveness_result: "effective" }),
      ),
    ).toEqual(["closed"]);
    expect(
      availableActionTransitions(
        row({ status: "effectiveness_reviewed", latest_effectiveness_result: "partial" }),
      ),
    ).toEqual(["in_progress"]);
    expect(availableActionTransitions(row({ status: "planned" }))).toEqual([
      "in_progress",
      "blocked",
    ]);
    expect(availableActionTransitions(row({ status: "closed" }))).toEqual([]);
  });

  it("transition table mirrors transition_gro_action", () => {
    const expected: Record<ActionStatus, ActionStatus[]> = {
      planned: ["in_progress", "blocked"],
      blocked: ["in_progress"],
      in_progress: ["implemented", "blocked"],
      implemented: ["effectiveness_reviewed"],
      effectiveness_reviewed: ["closed", "in_progress"],
      closed: [],
    };
    expect(ACTION_TRANSITIONS).toEqual(expected);
  });

  it("shows the effectiveness result only for effectiveness_reviewed", () => {
    expect(
      actionStatusDisplay(row({ status: "implemented", latest_effectiveness_result: "effective" })),
    ).toBe("Implementada");
    expect(
      actionStatusDisplay(
        row({ status: "effectiveness_reviewed", latest_effectiveness_result: "ineffective" }),
      ),
    ).toBe("Eficácia avaliada (Ineficaz)");
  });

  it("maps document rows with canonical labels", () => {
    expect(
      toDocumentActions([
        row({ control_hierarchy: "engineering_organizational", status: "closed" }),
      ])[0],
    ).toMatchObject({
      control_level: "Engenharia/organizacional",
      status: "Encerrada",
      dimension: "Demandas quantitativas",
    });
  });

  it("document deadline cell matches the current phase, not the stale due date", () => {
    // Execution → implementation due date.
    expect(documentDeadlineCell(row({ status: "planned", due_date: "2026-10-10" }))).toBe(
      "Impl.: 10/10/2026",
    );
    // Implemented → effectiveness review date, clearly identified (not the past due date).
    expect(
      documentDeadlineCell(
        row({ status: "implemented", due_date: "2026-01-01", review_date: "2026-11-20" }),
      ),
    ).toBe("Eficácia: 20/11/2026");
    // Reviewed / closed → no pending dated commitment.
    expect(documentDeadlineCell(row({ status: "effectiveness_reviewed" }))).toBe("—");
    expect(documentDeadlineCell(row({ status: "closed" }))).toBe("—");
  });
});

describe("action_write capability (RLS-safe evidence handling)", () => {
  function rolesClient(rows: { role: string }[] | null, error: { message: string } | null = null) {
    const calls: Call[] = [];
    const builder = {
      select: () => builder,
      in: (...args: unknown[]) => (calls.push({ method: "in", args }), builder),
      limit: () => Promise.resolve({ data: rows, error }),
    };
    const client = {
      from: (t: string) => (calls.push({ method: "from", args: [t] }), builder),
    };
    return { client: client as unknown as SupabaseClient<Database>, calls };
  }

  it("owner/manager/admin roles are exactly the DB action_write set", () => {
    expect([...ACTION_WRITE_ROLES]).toEqual(["owner", "admin", "manager"]);
  });

  it("returns true when the caller has a writer role in user_roles", async () => {
    const { client, calls } = rolesClient([{ role: "manager" }]);
    await expect(fetchActionWriteCapability(client)).resolves.toBe(true);
    expect(calls[0]).toEqual({ method: "from", args: ["user_roles"] });
    expect(calls).toContainEqual({ method: "in", args: ["role", ACTION_WRITE_ROLES] });
  });

  it("returns false for a viewer (no writer role rows)", async () => {
    const { client } = rolesClient([]);
    await expect(fetchActionWriteCapability(client)).resolves.toBe(false);
  });

  it("surfaces a read error instead of silently denying", async () => {
    const { client } = rolesClient(null, { message: "down" });
    await expect(fetchActionWriteCapability(client)).rejects.toBeInstanceOf(GroActionsReadError);
  });
});

describe("query invalidation", () => {
  it("every action-derived key shares one root, invalidated once after mutations", async () => {
    const keys = [
      groActionQueryKeys.list(),
      groActionQueryKeys.dashboard(),
      groActionQueryKeys.notifications(),
      groActionQueryKeys.overview(),
      groActionQueryKeys.overviewEvidence(),
      groActionQueryKeys.overviewEffectiveness(),
      groActionQueryKeys.evidence("x"),
      groActionQueryKeys.approvedReviews(),
    ];
    for (const key of keys) expect(key[0]).toBe("gro-actions");
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    await invalidateGroActionQueries({ invalidateQueries });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["gro-actions"] });
  });
});
