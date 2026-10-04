// P2.1 — Integrated GRO action journey through the LOCAL APIs (synthetic only).
//
// Builds governed chains (canonical responses → frozen signals → qualified
// human approval) in two Aurora cycles and one Horizonte cycle, creates actions
// through create_gro_action, walks one action through every canonical state
// (incl. blocked and the corrective loop) and, after each step, re-reads the
// data exactly as the surfaces do: it imports src/lib/gro/actions.ts (Node type
// stripping) and calls the same fetchGroActions / summarizeGroActions /
// actionNotices / loadDocumentActions used by /actions, dashboard, bell,
// cockpit and the PDF generators — authenticated as real synthetic users, so
// RLS is enforced by the database.
//
// Refuses non-local URLs and pre-existing fixtures. Reset the local DB to rerun.
import { createClient } from "@supabase/supabase-js";
import {
  availableActionTransitions,
  evidenceAwaitingState,
  fetchActionIdsWithEvidence,
  fetchActionWriteCapability,
  fetchGroActions,
  loadDocumentActions,
  actionNotices,
  formatIsoDate,
  operationalToday,
  summarizeGroActions,
} from "../src/lib/gro/actions.ts";

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON =
  process.env.SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL)) {
  console.error("Journey requires a local Supabase URL; refusing remote execution.");
  process.exit(2);
}

const VERSION_ID = "b2000000-0000-4000-8000-000000000002";
const PASSWORD = "demo-synthetic-2026";
const ORG_A = "00000000-0000-4000-8000-00005a000001";
const ORG_B = "00000000-0000-4000-8000-00005b000001";
const CYCLE_A1 = "00000000-0000-4000-8000-0000000e9101";
const CYCLE_A2 = "00000000-0000-4000-8000-0000000e9102";
const CYCLE_B1 = "00000000-0000-4000-8000-0000000e9201";
const CONSENT_VERSION = "copsoq2-br-short-synthetic-consent-v1";
const PRIVACY_VERSION = "copsoq2-br-short-privacy-v1";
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

let pass = 0;
let fail = 0;
const results = [];
function check(name, condition, detail) {
  if (condition) pass += 1;
  else fail += 1;
  results.push(
    `${condition ? "ok  " : "FAIL"}  ${name}${!condition && detail ? ` — ${detail}` : ""}`,
  );
}
function finish() {
  console.log(results.join("\n"));
  console.log("---");
  console.log(`pass=${pass} fail=${fail}`);
  console.log(fail ? "GRO_ACTIONS_JOURNEY=FAIL" : "GRO_ACTIONS_JOURNEY=PASS");
  process.exit(fail ? 1 : 0);
}

async function http(path, { token = ANON, method = "GET", body, prefer } = {}) {
  const res = await fetch(`${URL}${path}`, {
    method,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}
const rpc = (name, body, token) => http(`/rest/v1/rpc/${name}`, { method: "POST", body, token });

async function login(email) {
  const r = await http("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password: PASSWORD },
  });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  const token = r.data.access_token;
  const client = createClient(URL, ANON, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { token, userId: r.data.user.id, client };
}

const formatBr = (iso) => formatIsoDate(iso); // dd/mm/aaaa, no TZ shift
function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Canonical cohort → frozen signals → qualified human approval. Returns the approved head review. */
async function governedApproval(user, orgId, cycleId, n) {
  const created = await http("/rest/v1/cycles", {
    method: "POST",
    token: user.token,
    prefer: "return=minimal",
    body: {
      id: cycleId,
      organization_id: orgId,
      name: `P2.1 jornada ${n}`,
      instrument: "copsoq_short",
      status: "open",
      instrument_version_id: VERSION_ID,
      data_classification: "synthetic",
      created_by: user.userId,
    },
  });
  if (created.status !== 201)
    throw new Error(`cycle ${n}: ${created.status} ${JSON.stringify(created.data)}`);
  const inviteToken = `p21-journey-${n}`;
  const inv = await http("/rest/v1/invitations", {
    method: "POST",
    token: user.token,
    prefer: "return=minimal",
    body: {
      organization_id: orgId,
      cycle_id: cycleId,
      token: inviteToken,
      max_uses: 20,
      created_by: user.userId,
    },
  });
  if (inv.status !== 201) throw new Error(`invitation ${n}: ${inv.status}`);
  for (let i = 1; i <= 5; i += 1) {
    const r = await rpc("submit_canonical_response", {
      _token: inviteToken,
      _answers: ANSWERS,
      _consent_granted: true,
      _consent_version: CONSENT_VERSION,
      _consented_at: new Date().toISOString(),
      _privacy_notice_version: PRIVACY_VERSION,
      _idempotency_key: `00000000-0000-4000-8000-0000000e9${n}0${i}`,
    });
    if (r.status !== 200)
      throw new Error(`response ${n}/${i}: ${r.status} ${JSON.stringify(r.data)}`);
  }
  const close = await http(`/rest/v1/cycles?id=eq.${cycleId}`, {
    method: "PATCH",
    token: user.token,
    prefer: "return=minimal",
    body: { status: "closed" },
  });
  if (close.status >= 300) throw new Error(`close ${n}: ${close.status}`);
  const frozen = await rpc("freeze_canonical_cycle_signals", { _cycle_id: cycleId }, user.token);
  if (frozen.data !== 23)
    throw new Error(`freeze ${n}: ${frozen.status} ${JSON.stringify(frozen.data)}`);
  const sig = await http(
    `/rest/v1/psychosocial_signals?cycle_id=eq.${cycleId}&select=id,dimension_label&order=dimension_position&limit=1`,
    { token: user.token },
  );
  const signal = sig.data?.[0];
  const draft = await rpc("start_gro_review", { _signal_id: signal.id, _context: {} }, user.token);
  const ctx = {
    activity: "Atividade sintética",
    work_context: "Coorte local fechada",
    exposed_group: "Grupo sintético",
    frequency: "Diária",
    duration: "Jornada completa",
    exposure: "Demandas organizacionais",
    organizational_context: "Jornada P2.1",
    existing_controls: "Pausas programadas",
    evidence_references: [`evidence://p21/context-${n}`],
  };
  const step = (id, v, to, role, decision, rationale, context) =>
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
      user.token,
    );
  const c1 = await step(draft.data, 1, "context_required", "", "", "Contexto solicitado.", {});
  const c2 = await step(c1.data, 2, "technical_review", "", "", "Contexto completo.", ctx);
  const ap = await step(
    c2.data,
    3,
    "approved",
    "sst",
    "Aprovação humana sintética",
    "Decisão de profissional qualificado.",
    {
      ...ctx,
      probability: 3,
      severity: 4,
      risk_classification: "moderado_por_decisao_humana",
    },
  );
  if (ap.status !== 200) throw new Error(`approval ${n}: ${ap.status} ${JSON.stringify(ap.data)}`);
  return { approvedId: ap.data, signalId: signal.id, dimensionLabel: signal.dimension_label };
}

async function createAction(user, approvedId, title, dueDate, reviewDate) {
  return rpc(
    "create_gro_action",
    {
      _approved_review_id: approvedId,
      _title: title,
      _description: "Ação da jornada P2.1",
      _control_hierarchy: "engineering_organizational",
      _owner_name: "Responsável sintético",
      _due_date: dueDate,
      _resources: "Equipe sintética",
      _effectiveness_criterion: "Exposição verificada reduzida",
      _review_date: reviewDate,
    },
    user.token,
  );
}

// ─── setup ───────────────────────────────────────────────────────────────────
const ownerA = await login("owner.aurora@demo.invalid");
const managerA = await login("gestor.aurora@demo.invalid");
const ownerB = await login("owner.horizonte@demo.invalid");
const today = operationalToday();

const existing = await http(`/rest/v1/cycles?id=in.(${CYCLE_A1},${CYCLE_A2})&select=id`, {
  token: ownerA.token,
});
check("journey fixtures are fresh", existing.status === 200 && existing.data?.length === 0);
if (existing.data?.length) finish();
check(
  "baseline: owner A reads an empty governed plan (not an error)",
  (await fetchGroActions(ownerA.client)).length === 0,
);

const chainA1 = await governedApproval(ownerA, ORG_A, CYCLE_A1, 1);
const chainA2 = await governedApproval(ownerA, ORG_A, CYCLE_A2, 2);
const chainB1 = await governedApproval(ownerB, ORG_B, CYCLE_B1, 3);
check(
  "three governed approvals built through product RPCs",
  !!(chainA1.approvedId && chainA2.approvedId && chainB1.approvedId),
);

// ─── creation through the governed flow ─────────────────────────────────────
const crossOrg = await createAction(
  ownerB,
  chainA1.approvedId,
  "intrusa",
  addDays(today, 5),
  addDays(today, 20),
);
check("org B cannot create an action from org A's approved review", crossOrg.status >= 400);
const x1 = (
  await createAction(
    ownerA,
    chainA1.approvedId,
    "P2.1 X1 (ciclo 1, vencida)",
    addDays(today, -3),
    addDays(today, 10),
  )
).data;
const x2 = (
  await createAction(
    ownerA,
    chainA2.approvedId,
    "P2.1 X2 (ciclo 2, a vencer)",
    addDays(today, 3),
    addDays(today, 30),
  )
).data;
const xb = (
  await createAction(
    ownerB,
    chainB1.approvedId,
    "P2.1 XB (org B)",
    addDays(today, 5),
    addDays(today, 40),
  )
).data;
check(
  "governed actions created in both orgs",
  [x1, x2, xb].every((id) => typeof id === "string"),
);

// ─── surfaces right after creation ──────────────────────────────────────────
let rowsA = await fetchGroActions(ownerA.client);
check(
  "actions list (owner A): exactly X1 and X2",
  JSON.stringify(rowsA.map((r) => r.id).sort()) === JSON.stringify([x1, x2].sort()),
);
const r1 = rowsA.find((r) => r.id === x1);
check(
  "X1 cycle resolved via review → signal",
  r1?.cycle_id === CYCLE_A1 && r1?.signal_id === chainA1.signalId,
);
check("X1 dimension resolved from the signal", r1?.dimension_label === chainA1.dimensionLabel);
check("X2 belongs to cycle 2", rowsA.find((r) => r.id === x2)?.cycle_id === CYCLE_A2);
let s = summarizeGroActions(rowsA, today);
check(
  "dashboard: 2 actions in execution, 1 overdue, 1 due soon",
  s.total === 2 &&
    s.execution === 2 &&
    s.overdue === 1 &&
    s.overdueImplementation === 1 &&
    s.dueSoon === 1,
  JSON.stringify(s),
);
check("dashboard: next commitment is X2", s.next?.action.id === x2);
let notices = actionNotices(rowsA, today).map((n) => n.id);
check(
  "bell: X1 overdue implementation + X2 due soon",
  notices.includes(`gro-action-overdue-implementation-${x1}`) &&
    notices.includes(`gro-action-due-implementation-${x2}`) &&
    notices.length === 2,
  notices.join(","),
);
const docA1 = await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A1);
const docA2 = await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A2);
check(
  "document cycle 1 contains only X1",
  docA1.length === 1 && docA1[0].title.startsWith("P2.1 X1"),
);
check(
  "document cycle 2 contains only X2",
  docA2.length === 1 && docA2[0].title.startsWith("P2.1 X2"),
);
check(
  "org-level document contains both org A actions",
  (await loadDocumentActions(ownerA.client, ORG_A, null)).length === 2,
);
check(
  "document labels are canonical pt-BR",
  docA1[0].status === "Planejada" &&
    docA1[0].control_level === "Engenharia/organizacional" &&
    docA1[0].dimension === chainA1.dimensionLabel,
);
check(
  "document deadline cell shows the implementation date for an execution-phase action",
  docA1[0].deadline === `Impl.: ${formatBr(addDays(today, -3))}`,
  docA1[0].deadline,
);
check(
  "owner and manager hold action_write (UI shows evidence form)",
  (await fetchActionWriteCapability(ownerA.client)) === true &&
    (await fetchActionWriteCapability(managerA.client)) === true,
);
check(
  "org A document for org B's cycle is empty",
  (await loadDocumentActions(ownerA.client, ORG_A, CYCLE_B1)).length === 0,
);
check(
  "manager A sees the same governed plan",
  (await fetchGroActions(managerA.client)).length === 2,
);
const rowsB = await fetchGroActions(ownerB.client);
check("org B sees only its own action", rowsB.length === 1 && rowsB[0].id === xb);
check(
  "org B gets nothing when asking for org A explicitly",
  (await loadDocumentActions(ownerB.client, ORG_A, CYCLE_A1)).length === 0,
);

// ─── state machine on X1, re-reading after each mutation ────────────────────
let version = 1;
async function move(to, expectOk = true) {
  const r = await rpc(
    "transition_gro_action",
    { _action_id: x1, _expected_version: version, _to_status: to, _notes: "jornada P2.1" },
    ownerA.token,
  );
  if (r.status === 200) version = r.data;
  check(
    `X1 → ${to} ${expectOk ? "accepted" : "rejected"}`,
    expectOk ? r.status === 200 : r.status >= 400,
    `${r.status} ${JSON.stringify(r.data)}`,
  );
}
async function reread() {
  rowsA = await fetchGroActions(ownerA.client);
  s = summarizeGroActions(rowsA, today);
  notices = actionNotices(rowsA, today).map((n) => n.id);
  return rowsA.find((r) => r.id === x1);
}
async function evidence(ref) {
  const r = await rpc(
    "add_gro_action_evidence",
    {
      _action_id: x1,
      _artifact_kind: "record",
      _reference: ref,
      _description: "Registro sintético",
      _content_hash: "b".repeat(64),
    },
    ownerA.token,
  );
  return r.data;
}
async function effectiveness(evidenceId, result) {
  return rpc(
    "review_gro_action_effectiveness",
    {
      _action_id: x1,
      _evidence_id: evidenceId,
      _result: result,
      _criterion_result: `Resultado ${result}`,
      _reviewer_role: "sst",
      _next_review_date: null,
    },
    ownerA.token,
  );
}

await move("in_progress");
let a = await reread();
check(
  "in_progress: still execution and still implementation-overdue",
  a.status === "in_progress" && s.execution === 2 && s.overdueImplementation === 1,
);
await move("blocked");
a = await reread();
check(
  "blocked: counted as blocked execution, still overdue",
  a.status === "blocked" && s.blocked === 1 && s.overdue === 1,
);
await move("in_progress");
await move("implemented", false); // no evidence yet
const ev1 = await evidence("evidence://p21/impl-v1");
await move("implemented");
a = await reread();
check(
  "implemented: leaves implementation deadline, awaits effectiveness (review date in future)",
  a.status === "implemented" &&
    s.awaitingEffectiveness === 1 &&
    s.overdue === 0 &&
    s.execution === 1,
  JSON.stringify(s),
);
check("bell: X1 no longer overdue", !notices.some((id) => id.endsWith(x1)));
{
  const doc = (await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A1))[0];
  check("document shows 'Implementada'", doc?.status === "Implementada");
  // Phase changed: the deadline cell must now point to the effectiveness review
  // date, not the (past) implementation date.
  check(
    "document deadline cell switches to the effectiveness review date once implemented",
    doc?.deadline === `Eficácia: ${formatBr(addDays(today, 10))}`,
    doc?.deadline,
  );
}
await effectiveness(ev1, "ineffective");
await move("effectiveness_reviewed");
a = await reread();
check(
  "effectiveness_reviewed (ineffective): distinct from implemented and closed",
  a.status === "effectiveness_reviewed" &&
    a.latest_effectiveness_result === "ineffective" &&
    s.effectivenessReviewed === 1 &&
    s.awaitingEffectiveness === 0 &&
    s.closed === 0,
);
check(
  "UI offers only the corrective loop after an ineffective result",
  JSON.stringify(availableActionTransitions(a)) === JSON.stringify(["in_progress"]),
);
check(
  "document shows 'Eficácia avaliada (Ineficaz)'",
  (await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A1))[0]?.status ===
    "Eficácia avaliada (Ineficaz)",
);
await move("closed", false); // DB agrees: close requires an effective result
await move("in_progress");
a = await reread();
check(
  "corrective loop re-binds the (past) implementation deadline",
  a.status === "in_progress" && s.overdueImplementation === 1,
);
const ev2 = await evidence("evidence://p21/impl-v2");
await move("implemented");
await effectiveness(ev2, "effective");
await move("effectiveness_reviewed");
a = await reread();
check(
  "UI offers closing only after an effective result",
  JSON.stringify(availableActionTransitions(a)) === JSON.stringify(["closed"]),
);
await move("closed");
a = await reread();
check(
  "closed: PDCA concluded, open=1, no overdue",
  a.status === "closed" && a.version === 10 && s.closed === 1 && s.open === 1 && s.overdue === 0,
  JSON.stringify({ v: a.version, ...s }),
);
check(
  "document cycle 1 shows 'Encerrada'; cycle 2 unaffected",
  (await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A1))[0]?.status === "Encerrada" &&
    (await loadDocumentActions(ownerA.client, ORG_A, CYCLE_A2))[0]?.status === "Planejada",
);
check(
  "bell: only X2 remains (due soon)",
  notices.length === 1 && notices[0] === `gro-action-due-implementation-${x2}`,
);
check(
  "org B still sees exactly its own action after org A's journey",
  (await fetchGroActions(ownerB.client)).map((r) => r.id).join() === xb,
);

// ─── evidence read completeness: > 1000 rows, beyond page 1 (criterion 1) ───
// A third action gets more than one 500-row page of evidence; X2 stays without
// any. Proves fetchActionIdsWithEvidence returns the full set under RLS and
// that evidenceAwaitingState then excludes the evidenced action.
{
  const EVIDENCE_COUNT = 1001; // > GRO_ACTION_PAGE_SIZE (500) → at least 3 pages
  const x3 = (
    await createAction(
      ownerA,
      chainA2.approvedId,
      "P2.1 X3 (muitas evidências)",
      addDays(today, 5),
      addDays(today, 30),
    )
  ).data;
  check("third action created for the >1000-evidence read test", typeof x3 === "string");
  await rpc(
    "transition_gro_action",
    { _action_id: x3, _expected_version: 1, _to_status: "in_progress", _notes: "evid-scale" },
    ownerA.token,
  );
  // Attach >1000 evidence rows through the governed RPC (bounded concurrency).
  let added = 0;
  const BATCH = 50;
  for (let start = 0; start < EVIDENCE_COUNT; start += BATCH) {
    const batch = [];
    for (let i = start; i < Math.min(start + BATCH, EVIDENCE_COUNT); i += 1) {
      batch.push(
        rpc(
          "add_gro_action_evidence",
          {
            _action_id: x3,
            _artifact_kind: "record",
            _reference: `evidence://p21/scale/${i}`,
            _description: `scale ${i}`,
            _content_hash: i.toString(16).padStart(64, "0"),
          },
          ownerA.token,
        ).then((r) => {
          if (r.status === 200 && typeof r.data === "string") added += 1;
        }),
      );
    }
    await Promise.all(batch);
  }
  check(
    `attached ${EVIDENCE_COUNT} evidence rows via RPC`,
    added === EVIDENCE_COUNT,
    `added=${added}`,
  );

  const withEvidence = await fetchActionIdsWithEvidence(ownerA.client);
  check("paginated evidence read returns the action with >1000 evidences", withEvidence.has(x3));
  check(
    "paginated evidence read excludes the action that truly has none (X2)",
    !withEvidence.has(x2),
  );

  // The cockpit metric uses the complete set: X3 (in_progress, has evidence) is
  // NOT awaiting; X2 is planned (not in_progress) so it is not awaiting either.
  const rowsNow = await fetchGroActions(ownerA.client);
  const metric = evidenceAwaitingState({
    capability: { status: "success", canWrite: true },
    actionsStatus: "success",
    actions: rowsNow,
    evidenceStatus: "success",
    actionIdsWithEvidence: withEvidence,
  });
  check(
    "evidence metric ready and does not flag the >1000-evidence action",
    metric.kind === "ready",
    JSON.stringify(metric),
  );
}

finish();
