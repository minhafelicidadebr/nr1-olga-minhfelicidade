// P2.2 — governed synthetic fixtures for the authenticated E2E suite.
//
// Builds, through the LOCAL product API (same path as the user), the governed
// chain the UI needs: canonical cohort -> frozen signals -> qualified human
// approval. Owner creates it; the UI tests then create/transition actions
// themselves. Reuses the exact flow proven by scripts/smoke-gro-actions-journey.mjs.
//
// Refuses non-local URLs. Deterministic fixture IDs; idempotent per reset.
export const LOCAL_URL = process.env.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
export const PASSWORD = "demo-synthetic-2026";

export const USERS = {
  owner: "owner.aurora@demo.invalid",
  manager: "gestor.aurora@demo.invalid",
  viewer: "viewer.aurora@demo.invalid",
  ownerB: "owner.horizonte@demo.invalid",
} as const;

export const ORG_AURORA = "00000000-0000-4000-8000-00005a000001";
export const ORG_HORIZONTE = "00000000-0000-4000-8000-00005b000001";
const VERSION_ID = "b2000000-0000-4000-8000-000000000002";
const CONSENT_VERSION = "copsoq2-br-short-synthetic-consent-v1";
const PRIVACY_VERSION = "copsoq2-br-short-privacy-v1";

// Deterministic fixture cycles created by the E2E setup (distinct from the
// seed's open cycles and from the journey/rehearsal ids).
export const CYCLE_AURORA = "00000000-0000-4000-8000-00000e2e0a01";
export const CYCLE_AURORA_SECOND = "00000000-0000-4000-8000-00000e2e0a02";
export const CYCLE_HORIZONTE = "00000000-0000-4000-8000-00000e2e0b01";
export const CYCLE_AURORA_NAME = "E2E aurora";
export const CYCLE_AURORA_SECOND_NAME = "E2E aurora-second";
export const CYCLE_HORIZONTE_NAME = "E2E horizonte";
export const AURORA_ACTION_TITLE = "E2E Aurora ação com evidência";
export const AURORA_SECOND_ACTION_TITLE = "E2E Aurora segunda ação";
export const AURORA_EVIDENCE_REFERENCE = "evidence://e2e/aurora-known";
export const AURORA_NOTICE_ACTION_TITLE = "E2E Aurora ação para atualização";
export const AURORA_NOTICE_EVIDENCE_REFERENCE = "evidence://e2e/aurora-notice";
export const AURORA_EFFECTIVENESS_ACTION_TITLE = "E2E Aurora ação avaliada";
export const AURORA_EFFECTIVENESS_EVIDENCE_REFERENCE = "evidence://e2e/aurora-effectiveness";
export const HORIZONTE_ACTION_TITLE = "E2E Horizonte isolada";
export const HORIZONTE_ORGANIZATION_NAME = "Horizonte Saúde Integrada (demonstração sintética)";

const ITEM_IDS = [
  "1A",
  "1B",
  "2A",
  "2B",
  "3A",
  "3B",
  "4A",
  "4B",
  "5A",
  "5B",
  "6A",
  "6B",
  "7A",
  "7B",
  "8A",
  "8B",
  "9A",
  "9B",
  "10A",
  "10B",
  "11A",
  "11B",
  "12A",
  "12B",
  "13",
  "14A",
  "14B",
  "15A",
  "15B",
  "16A",
  "16B",
  "17",
  "18A",
  "18B",
  "19A",
  "19B",
  "20",
  "21",
  "22",
  "23",
];
const ANSWERS = Object.fromEntries(ITEM_IDS.map((id) => [id, 0]));

export function assertLocal(): void {
  // Must be set explicitly: a missing env would let the app bundle fall back to
  // the PRODUCTION Supabase (see vite.config FALLBACK_BACKEND_URL) while this
  // check silently passed on the default. Require it, and require it local.
  const fromEnv = process.env.VITE_SUPABASE_URL;
  if (!fromEnv) {
    throw new Error(
      "E2E requires VITE_SUPABASE_URL to be set to the LOCAL Supabase; refusing to run " +
        "without it (the app bundle would otherwise target the production fallback).",
    );
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(fromEnv)) {
    throw new Error(`E2E fixtures require a local Supabase URL; refusing ${fromEnv}`);
  }
}

type Json = Record<string, unknown> | unknown[] | string | number | boolean | null;
async function http(
  path: string,
  opts: { token?: string; method?: string; body?: unknown; prefer?: string } = {},
): Promise<{ status: number; data: Json }> {
  const res = await fetch(`${LOCAL_URL}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${opts.token ?? ANON_KEY}`,
      "Content-Type": "application/json",
      ...(opts.prefer ? { Prefer: opts.prefer } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let data: Json = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}
const rpc = (name: string, body: unknown, token?: string) =>
  http(`/rest/v1/rpc/${name}`, { method: "POST", body, token });

export type SessionUser = { token: string; userId: string };
export async function loginApi(email: string): Promise<SessionUser> {
  const r = await http("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password: PASSWORD },
  });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  const d = r.data as { access_token: string; user: { id: string } };
  return { token: d.access_token, userId: d.user.id };
}

/** True when the fixture cycle already exists (reset not run). */
async function cycleExists(cycleId: string, token: string): Promise<boolean> {
  const r = await http(`/rest/v1/cycles?id=eq.${cycleId}&select=id`, { token });
  return r.status === 200 && Array.isArray(r.data) && r.data.length > 0;
}

/** Returns the approved head review id for a fixture cycle (if already built). */
async function approvedReviewFor(cycleId: string, token: string): Promise<string | null> {
  const r = await http(
    `/rest/v1/gro_review_versions?cycle_id=eq.${cycleId}&status=eq.approved&select=id,supersedes_id`,
    { token },
  );
  if (r.status !== 200 || !Array.isArray(r.data) || r.data.length === 0) return null;
  const rows = r.data as { id: string; supersedes_id: string | null }[];
  const superseded = new Set(rows.map((x) => x.supersedes_id).filter(Boolean));
  return rows.find((x) => !superseded.has(x.id))?.id ?? rows[0].id;
}

/**
 * Builds (idempotently) a governed approved review in `cycleId` of `orgId`,
 * created by `owner`. Returns the approved head review id.
 */
export async function buildGovernedApproval(
  owner: SessionUser,
  orgId: string,
  cycleId: string,
  tokenSuffix: string,
): Promise<string> {
  if (await cycleExists(cycleId, owner.token)) {
    const existing = await approvedReviewFor(cycleId, owner.token);
    if (existing) return existing;
  }
  const inviteToken = `e2e-${tokenSuffix}`;
  await http("/rest/v1/cycles", {
    method: "POST",
    token: owner.token,
    prefer: "return=minimal",
    body: {
      id: cycleId,
      organization_id: orgId,
      name: `E2E ${tokenSuffix}`,
      instrument: "copsoq_short",
      status: "open",
      instrument_version_id: VERSION_ID,
      data_classification: "synthetic",
      created_by: owner.userId,
    },
  });
  await http("/rest/v1/invitations", {
    method: "POST",
    token: owner.token,
    prefer: "return=minimal",
    body: {
      organization_id: orgId,
      cycle_id: cycleId,
      token: inviteToken,
      max_uses: 20,
      created_by: owner.userId,
    },
  });
  for (let i = 1; i <= 5; i += 1) {
    const r = await rpc("submit_canonical_response", {
      _token: inviteToken,
      _answers: ANSWERS,
      _consent_granted: true,
      _consent_version: CONSENT_VERSION,
      _consented_at: new Date().toISOString(),
      _privacy_notice_version: PRIVACY_VERSION,
      _idempotency_key: `00000000-0000-4000-8000-00000e2e6${tokenSuffix.slice(-1)}0${i}`,
    });
    if (r.status !== 200) throw new Error(`response ${i}: ${r.status} ${JSON.stringify(r.data)}`);
  }
  await http(`/rest/v1/cycles?id=eq.${cycleId}`, {
    method: "PATCH",
    token: owner.token,
    prefer: "return=minimal",
    body: { status: "closed" },
  });
  const frozen = await rpc("freeze_canonical_cycle_signals", { _cycle_id: cycleId }, owner.token);
  if ((frozen.data as number) !== 23)
    throw new Error(`freeze: ${frozen.status} ${JSON.stringify(frozen.data)}`);
  const sig = await http(
    `/rest/v1/psychosocial_signals?cycle_id=eq.${cycleId}&select=id&order=dimension_position&limit=1`,
    { token: owner.token },
  );
  const signalId = (sig.data as { id: string }[])[0].id;
  const ctx = {
    activity: "Atividade sintética",
    work_context: "Coorte local fechada",
    exposed_group: "Grupo sintético",
    frequency: "Diária",
    duration: "Jornada completa",
    exposure: "Demandas organizacionais",
    organizational_context: "E2E P2.2",
    existing_controls: "Pausas programadas",
    evidence_references: [`evidence://e2e/${tokenSuffix}`],
  };
  const step = (
    id: string,
    v: number,
    to: string,
    role: string,
    decision: string,
    rationale: string,
    context: Record<string, unknown>,
  ) =>
    rpc(
      "transition_gro_review",
      {
        _review_id: id,
        _expected_version: v,
        _to_status: to,
        _reviewer_role: role,
        _decision: decision,
        _rationale: rationale,
        _context: context,
      },
      owner.token,
    );
  const draft = await rpc("start_gro_review", { _signal_id: signalId, _context: {} }, owner.token);
  const c1 = await step(draft.data as string, 1, "context_required", "", "", "Contexto.", {});
  const c2 = await step(c1.data as string, 2, "technical_review", "", "", "Completo.", ctx);
  const ap = await step(c2.data as string, 3, "approved", "sst", "Aprovação humana", "Decisão.", {
    ...ctx,
    probability: 3,
    severity: 4,
    risk_classification: "moderado_por_decisao_humana",
  });
  if (ap.status !== 200) throw new Error(`approval: ${ap.status} ${JSON.stringify(ap.data)}`);
  return ap.data as string;
}

type ActionState = { id: string; status: string; version: number };

async function findAction(
  owner: SessionUser,
  approvedReviewId: string,
  title: string,
): Promise<ActionState | null> {
  const r = await http(
    `/rest/v1/gro_action_overview?approved_review_id=eq.${approvedReviewId}&title=eq.${encodeURIComponent(title)}&select=id,status,version`,
    { token: owner.token },
  );
  if (r.status !== 200) throw new Error(`find action: ${r.status} ${JSON.stringify(r.data)}`);
  const rows = r.data as ActionState[];
  return rows[0] ?? null;
}

/** Creates one governed action idempotently for a deterministic fixture. */
export async function createAction(
  owner: SessionUser,
  approvedReviewId: string,
  title: string,
  dates: { dueDays?: number; reviewDays?: number } = {},
): Promise<string> {
  const existing = await findAction(owner, approvedReviewId, title);
  if (existing) return existing.id;

  const plus = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  const dueDate = plus(dates.dueDays ?? 10);
  const reviewDate = plus(dates.reviewDays ?? 30);
  const r = await rpc(
    "create_gro_action",
    {
      _approved_review_id: approvedReviewId,
      _title: title,
      _description: "E2E",
      _control_hierarchy: "administrative",
      _owner_name: "Responsável E2E",
      _due_date: dueDate,
      _resources: "Equipe E2E",
      _effectiveness_criterion: "Critério E2E",
      _review_date: reviewDate,
    },
    owner.token,
  );
  if (r.status !== 200 || typeof r.data !== "string")
    throw new Error(`create_gro_action: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

/** Advances a deterministic fixture action once, without duplicating transitions. */
export async function transitionAction(
  owner: SessionUser,
  actionId: string,
  toStatus: "in_progress" | "implemented" | "effectiveness_reviewed",
): Promise<void> {
  const r = await http(`/rest/v1/gro_action_overview?id=eq.${actionId}&select=id,status,version`, {
    token: owner.token,
  });
  if (r.status !== 200) throw new Error(`read action state: ${r.status} ${JSON.stringify(r.data)}`);
  const current = (r.data as ActionState[])[0];
  if (!current) throw new Error(`action ${actionId} not found`);
  const rank: Record<string, number> = {
    planned: 0,
    in_progress: 1,
    blocked: 1,
    implemented: 2,
    effectiveness_reviewed: 3,
    closed: 4,
  };
  // The fixture setup is intentionally idempotent. A previously completed
  // step is already good enough; never attempt a backwards transition.
  if (
    current.status === toStatus ||
    (current.status !== "blocked" && (rank[current.status] ?? -1) >= (rank[toStatus] ?? -1))
  )
    return;
  const allowed: Record<
    string,
    "in_progress" | "implemented" | "effectiveness_reviewed" | undefined
  > = {
    planned: "in_progress",
    in_progress: "implemented",
    implemented: "effectiveness_reviewed",
  };
  if (allowed[current.status] !== toStatus) {
    throw new Error(`cannot transition ${actionId} from ${current.status} to ${toStatus}`);
  }
  const changed = await rpc(
    "transition_gro_action",
    {
      _action_id: actionId,
      _expected_version: current.version,
      _to_status: toStatus,
      _notes: "E2E governed fixture",
    },
    owner.token,
  );
  if (changed.status !== 200) {
    throw new Error(`transition_gro_action: ${changed.status} ${JSON.stringify(changed.data)}`);
  }
}

/** Inserts known evidence once, preserving the fixture across repeated setup. */
export async function addEvidence(
  owner: SessionUser,
  actionId: string,
  reference: string,
): Promise<string> {
  const existing = await http(
    `/rest/v1/gro_action_evidence?action_id=eq.${actionId}&reference=eq.${encodeURIComponent(reference)}&select=id`,
    { token: owner.token },
  );
  if (existing.status !== 200) {
    throw new Error(`find evidence: ${existing.status} ${JSON.stringify(existing.data)}`);
  }
  const rows = existing.data as { id: string }[];
  if (rows[0]) return rows[0].id;
  const r = await rpc(
    "add_gro_action_evidence",
    {
      _action_id: actionId,
      _artifact_kind: "record",
      _reference: reference,
      _description: "Evidência conhecida da fixture Aurora",
      _content_hash: "a".repeat(64),
    },
    owner.token,
  );
  if (r.status !== 200 || typeof r.data !== "string") {
    throw new Error(`add_gro_action_evidence: ${r.status} ${JSON.stringify(r.data)}`);
  }
  return r.data;
}

/** Records a deterministic effectiveness review once for a fixture action. */
export async function addEffectiveness(
  owner: SessionUser,
  actionId: string,
  evidenceId: string,
  result: "effective" | "ineffective",
): Promise<string> {
  const existing = await http(
    `/rest/v1/gro_effectiveness_reviews?action_id=eq.${actionId}&result=eq.${result}&select=id&order=version.desc&limit=1`,
    { token: owner.token },
  );
  if (existing.status !== 200) {
    throw new Error(`find effectiveness: ${existing.status} ${JSON.stringify(existing.data)}`);
  }
  const rows = existing.data as { id: string }[];
  if (rows[0]) return rows[0].id;
  const r = await rpc(
    "review_gro_action_effectiveness",
    {
      _action_id: actionId,
      _evidence_id: evidenceId,
      _result: result,
      _criterion_result: result === "effective" ? "Critério atingido" : "Critério em correção",
      _reviewer_role: "sst",
      _next_review_date: null,
    },
    owner.token,
  );
  if (r.status !== 200 || typeof r.data !== "string") {
    throw new Error(`review_gro_action_effectiveness: ${r.status} ${JSON.stringify(r.data)}`);
  }
  return r.data;
}
