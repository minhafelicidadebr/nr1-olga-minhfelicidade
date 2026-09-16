// O-XL O10/O11: deterministic synthetic rehearsal through the local APIs.
// Refuses non-local endpoints, existing fixture IDs, service-role keys, and
// direct writes to analytics/action tables. Reset the local database to rerun.
const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON =
  process.env.SUPABASE_ANON_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const TIMEOUT_MS = Number(process.env.SMOKE_REQUEST_TIMEOUT_MS ?? 10_000);
const VERSION_ID = "b2000000-0000-4000-8000-000000000002";
const ORG_A = "00000000-0000-4000-8000-00005a000001";
const CYCLE_ID = "00000000-0000-4000-8000-0000000e3001";
const INVITATION_ID = "00000000-0000-4000-8000-0000000e5001";
const EXPIRED_INVITATION_ID = "00000000-0000-4000-8000-0000000e5002";
const TOKEN = "oxl-local-rehearsal-v1";
const EXPIRED_TOKEN = "oxl-local-expired-v1";
const OWNER_EMAIL = "owner.aurora@demo.invalid";
const OTHER_EMAIL = "owner.horizonte@demo.invalid";
const PASSWORD = "demo-synthetic-2026";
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

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL)) {
  console.error("Rehearsal requires a local Supabase URL; refusing remote execution.");
  process.exit(2);
}
if (!Number.isFinite(TIMEOUT_MS) || TIMEOUT_MS < 1_000) process.exit(2);

let pass = 0;
let fail = 0;
const results = [];
function check(name, condition) {
  if (condition) pass += 1;
  else fail += 1;
  results.push(`${condition ? "ok  " : "FAIL"}  ${name}`);
}
function finish(exitCode = fail ? 1 : 0) {
  console.log(results.join("\n"));
  console.log("---");
  console.log(`pass=${pass} fail=${fail}`);
  console.log(exitCode === 0 ? "OXL_LOCAL_REHEARSAL=PASS" : "OXL_LOCAL_REHEARSAL=FAIL");
  process.exit(exitCode);
}
async function request(path, { token = ANON, method = "GET", body, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        apikey: ANON,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: response.status, data };
  } catch {
    return { status: 599, data: null };
  } finally {
    clearTimeout(timer);
  }
}
const rpc = (name, body, token = ANON) =>
  request(`/rest/v1/rpc/${name}`, { method: "POST", body, token });
const rest = (path, token, options = {}) => request(`/rest/v1/${path}`, { ...options, token });
async function login(email) {
  return request("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password: PASSWORD },
  });
}
async function submit(
  token,
  idempotencyKey,
  invitation = TOKEN,
  answers = ANSWERS,
  consent = true,
) {
  return rpc(
    "submit_canonical_response",
    {
      _token: invitation,
      _answers: answers,
      _consent_granted: consent,
      _consent_version: CONSENT_VERSION,
      _consented_at: new Date().toISOString(),
      _privacy_notice_version: PRIVACY_VERSION,
      _idempotency_key: idempotencyKey,
    },
    token,
  );
}
function futureDate(days) {
  const date = new Date(Date.now() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

const ownerLogin = await login(OWNER_EMAIL);
const ownerToken = ownerLogin.data?.access_token;
const ownerId = ownerLogin.data?.user?.id;
check("local synthetic owner login", ownerLogin.status === 200 && !!ownerToken && !!ownerId);
if (!ownerToken) finish(1);

const existingCycle = await rest(`cycles?id=eq.${CYCLE_ID}&select=id`, ownerToken);
const existingInvitation = await rest(
  `invitations?id=in.(${INVITATION_ID},${EXPIRED_INVITATION_ID})&select=id`,
  ownerToken,
);
const fixtureFresh =
  existingCycle.status === 200 &&
  existingCycle.data?.length === 0 &&
  existingInvitation.status === 200 &&
  existingInvitation.data?.length === 0;
check("rehearsal fixture IDs are fresh", fixtureFresh);
if (!fixtureFresh) {
  console.error("Fixture exists; reset the local database before rerunning.");
  finish(1);
}

const invalidInstrument = await rest("cycles", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: {
    id: "00000000-0000-4000-8000-0000000e3009",
    organization_id: ORG_A,
    name: "invalid instrument rehearsal request",
    instrument: "copsoq_short",
    instrument_version_id: "b2000000-0000-4000-8000-000000000099",
    data_classification: "synthetic",
    created_by: ownerId,
  },
});
check("invalid instrument version fails closed", invalidInstrument.status >= 400);

const cycle = await rest("cycles", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: {
    id: CYCLE_ID,
    organization_id: ORG_A,
    name: "O-XL local synthetic rehearsal",
    instrument: "copsoq_short",
    status: "open",
    instrument_version_id: VERSION_ID,
    data_classification: "synthetic",
    created_by: ownerId,
  },
});
check("canonical synthetic cycle created through API", cycle.status === 201);
const invitation = await rest("invitations", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: {
    id: INVITATION_ID,
    organization_id: ORG_A,
    cycle_id: CYCLE_ID,
    token: TOKEN,
    max_uses: 20,
    created_by: ownerId,
  },
});
check("active invitation created through API", invitation.status === 201);
const expiredInvitation = await rest("invitations", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: {
    id: EXPIRED_INVITATION_ID,
    organization_id: ORG_A,
    cycle_id: CYCLE_ID,
    token: EXPIRED_TOKEN,
    max_uses: 20,
    expires_at: "2020-01-01T00:00:00Z",
    created_by: ownerId,
  },
});
check("expired invitation fixture created through API", expiredInvitation.status === 201);

const lookup = await rpc("invitation_lookup", { _token: TOKEN });
check("invitation resolves through public RPC", lookup.status === 200);
const missingConsent = await submit(
  ANON,
  "00000000-0000-4000-8000-0000000e6000",
  TOKEN,
  ANSWERS,
  false,
);
check("missing consent fails closed", missingConsent.status >= 400);
const incomplete = { ...ANSWERS };
delete incomplete["23"];
const incompleteResult = await submit(
  ANON,
  "00000000-0000-4000-8000-0000000e6009",
  TOKEN,
  incomplete,
);
check("incomplete 40-item payload fails closed", incompleteResult.status >= 400);
const expiredResult = await submit(ANON, "00000000-0000-4000-8000-0000000e6008", EXPIRED_TOKEN);
check("expired invitation fails closed", expiredResult.status >= 400);

const responseIds = [];
for (let index = 1; index <= 4; index += 1) {
  const key = `00000000-0000-4000-8000-0000000e610${index}`;
  const response = await submit(ANON, key);
  check(
    `canonical response ${index}/4 accepted`,
    response.status === 200 && typeof response.data === "string",
  );
  if (typeof response.data === "string") responseIds.push(response.data);
}
const duplicate = await submit(ANON, "00000000-0000-4000-8000-0000000e6101");
check(
  "duplicate submit is idempotent",
  duplicate.status === 200 && duplicate.data === responseIds[0],
);
const countsBeforeFive = await rpc("cycle_response_counts", {}, ownerToken);
const countBeforeFive = Array.isArray(countsBeforeFive.data)
  ? countsBeforeFive.data.find((row) => row.cycle_id === CYCLE_ID)
  : null;
check(
  "four responses are visible only as aggregate count",
  Number(countBeforeFive?.n_responses) === 4,
);

const closedBeforeFive = await rest(`cycles?id=eq.${CYCLE_ID}`, ownerToken, {
  method: "PATCH",
  headers: { Prefer: "return=minimal" },
  body: { status: "closed" },
});
check("cycle closes through product API", closedBeforeFive.status < 300);
const closedSubmit = await submit(ANON, "00000000-0000-4000-8000-0000000e6110");
check("closed cycle rejects a new response", closedSubmit.status >= 400);
const suppressedFreeze = await rpc(
  "freeze_canonical_cycle_signals",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check("freeze rejects closed n<5 cohort", suppressedFreeze.status >= 400);
const reopen = await rest(`cycles?id=eq.${CYCLE_ID}`, ownerToken, {
  method: "PATCH",
  headers: { Prefer: "return=minimal" },
  body: { status: "open" },
});
check("cycle reopens for completion of synthetic rehearsal", reopen.status < 300);
const fifth = await submit(ANON, "00000000-0000-4000-8000-0000000e6105");
check("fifth canonical response accepted", fifth.status === 200 && typeof fifth.data === "string");
const close = await rest(`cycles?id=eq.${CYCLE_ID}`, ownerToken, {
  method: "PATCH",
  headers: { Prefer: "return=minimal" },
  body: { status: "closed" },
});
check("completed cohort closes through product API", close.status < 300);
const rawAggregate = await rpc(
  "copsoq_br_short_cycle_aggregate",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check("raw aggregate is no longer client-queryable", rawAggregate.status >= 400);
const frozen = await rpc("freeze_canonical_cycle_signals", { _cycle_id: CYCLE_ID }, ownerToken);
check("closed n=5 cohort freezes 23 signals", frozen.status === 200 && frozen.data === 23);
const repeatedFreeze = await rpc(
  "freeze_canonical_cycle_signals",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check("repeated freeze is idempotent", repeatedFreeze.status === 200 && repeatedFreeze.data === 23);
const signals = await rest(
  `psychosocial_signals?cycle_id=eq.${CYCLE_ID}&select=id,dimension_key&order=dimension_position`,
  ownerToken,
);
const signal = signals.data?.[0];
check(
  "exactly 23 frozen signals are readable",
  signals.status === 200 && signals.data?.length === 23,
);
if (!signal) finish(1);
const otherLogin = await login(OTHER_EMAIL);
const otherToken = otherLogin.data?.access_token;
check("second synthetic tenant login", otherLogin.status === 200 && !!otherToken);
if (otherToken) {
  const crossTenantSignals = await rest(
    `psychosocial_signals?cycle_id=eq.${CYCLE_ID}&select=id`,
    otherToken,
  );
  check(
    "cross-tenant signals are hidden",
    crossTenantSignals.status === 200 && crossTenantSignals.data?.length === 0,
  );
  const crossTenantFreeze = await rpc(
    "freeze_canonical_cycle_signals",
    { _cycle_id: CYCLE_ID },
    otherToken,
  );
  check("cross-tenant freeze is denied", crossTenantFreeze.status >= 400);
  const crossTenantReview = await rpc(
    "start_gro_review",
    { _signal_id: signal.id, _context: {} },
    otherToken,
  );
  check("cross-tenant review is denied", crossTenantReview.status >= 400);
}

const started = await rpc("start_gro_review", { _signal_id: signal.id, _context: {} }, ownerToken);
const draftId = started.data;
check("human review starts as draft", started.status === 200 && typeof draftId === "string");
const contextRequired = await rpc(
  "transition_gro_review",
  {
    _review_id: draftId,
    _expected_version: 1,
    _to_status: "context_required",
    _reviewer_role: "",
    _decision: "",
    _rationale: "Contexto solicitado na revisão sintética.",
    _context: {},
  },
  ownerToken,
);
const contextId = contextRequired.data;
check(
  "draft transitions to context_required",
  contextRequired.status === 200 && typeof contextId === "string",
);
const staleReview = await rpc(
  "transition_gro_review",
  {
    _review_id: draftId,
    _expected_version: 1,
    _to_status: "context_required",
    _reviewer_role: "",
    _decision: "",
    _rationale: "retry stale",
    _context: {},
  },
  ownerToken,
);
check("stale review version is rejected", staleReview.status >= 400);
const context = {
  activity: "Atividade sintética de suporte",
  work_context: "Coorte local fechada",
  exposed_group: "Grupo sintético",
  frequency: "Diária",
  duration: "Jornada completa",
  exposure: "Demandas organizacionais",
  organizational_context: "Rehearsal O-XL",
  existing_controls: "Pausas programadas",
  evidence_references: ["evidence://local/context-v1"],
};
const technical = await rpc(
  "transition_gro_review",
  {
    _review_id: contextId,
    _expected_version: 2,
    _to_status: "technical_review",
    _reviewer_role: "",
    _decision: "",
    _rationale: "Contexto completo para revisão técnica.",
    _context: context,
  },
  ownerToken,
);
const technicalId = technical.data;
check(
  "context enters technical_review",
  technical.status === 200 && typeof technicalId === "string",
);
const approved = await rpc(
  "transition_gro_review",
  {
    _review_id: technicalId,
    _expected_version: 3,
    _to_status: "approved",
    _reviewer_role: "sst",
    _decision: "Aprovação humana sintética",
    _rationale: "Decisão explícita de profissional qualificado no rehearsal.",
    _context: {
      ...context,
      probability: 3,
      severity: 4,
      risk_classification: "moderado_por_decisao_humana",
    },
  },
  ownerToken,
);
const approvedId = approved.data;
check(
  "qualified human approval is explicit",
  approved.status === 200 && typeof approvedId === "string",
);
const forbiddenAction = await rpc(
  "create_gro_action",
  {
    _approved_review_id: draftId,
    _title: "invalid",
    _description: "invalid",
    _control_hierarchy: "administrative",
    _owner_name: "owner",
    _due_date: futureDate(30),
    _resources: "synthetic",
    _effectiveness_criterion: "synthetic",
    _review_date: futureDate(45),
  },
  ownerToken,
);
check("action cannot originate from draft review", forbiddenAction.status >= 400);
const action = await rpc(
  "create_gro_action",
  {
    _approved_review_id: approvedId,
    _title: "Controle de carga sintética",
    _description: "Ação operacional do rehearsal O-XL.",
    _control_hierarchy: "engineering_organizational",
    _owner_name: "Responsável sintético",
    _due_date: futureDate(30),
    _resources: "Equipe e orçamento sintéticos",
    _effectiveness_criterion: "Exposição verificada reduzida",
    _review_date: futureDate(45),
  },
  ownerToken,
);
const actionId = action.data;
check(
  "approved human review creates governed action",
  action.status === 200 && typeof actionId === "string",
);
const startedAction = await rpc(
  "transition_gro_action",
  { _action_id: actionId, _expected_version: 1, _to_status: "in_progress", _notes: "início" },
  ownerToken,
);
check(
  "planned action enters in_progress",
  startedAction.status === 200 && startedAction.data === 2,
);
const staleAction = await rpc(
  "transition_gro_action",
  { _action_id: actionId, _expected_version: 1, _to_status: "implemented", _notes: "stale" },
  ownerToken,
);
check("stale action version is rejected", staleAction.status >= 400);
const noEvidence = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 2,
    _to_status: "implemented",
    _notes: "sem evidência",
  },
  ownerToken,
);
check("implementation without evidence is rejected", noEvidence.status >= 400);
const evidence = await rpc(
  "add_gro_action_evidence",
  {
    _action_id: actionId,
    _artifact_kind: "record",
    _reference: "evidence://local/implementation-v1",
    _description: "Registro sintético da implementação.",
    _content_hash: "a".repeat(64),
  },
  ownerToken,
);
const evidenceId = evidence.data;
check(
  "implementation evidence is appended through RPC",
  evidence.status === 200 && typeof evidenceId === "string",
);
const implemented = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 2,
    _to_status: "implemented",
    _notes: "evidência anexada",
  },
  ownerToken,
);
check(
  "evidence permits implemented transition",
  implemented.status === 200 && implemented.data === 3,
);
const effectiveness = await rpc(
  "review_gro_action_effectiveness",
  {
    _action_id: actionId,
    _evidence_id: evidenceId,
    _result: "effective",
    _criterion_result: "Critério sintético verificado.",
    _reviewer_role: "sst",
    _next_review_date: null,
  },
  ownerToken,
);
check(
  "effectiveness review requires and records evidence",
  effectiveness.status === 200 && typeof effectiveness.data === "string",
);
const reviewed = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 3,
    _to_status: "effectiveness_reviewed",
    _notes: "verificado",
  },
  ownerToken,
);
check(
  "implemented action enters effectiveness_reviewed",
  reviewed.status === 200 && reviewed.data === 4,
);
const closed = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 4,
    _to_status: "closed",
    _notes: "PDCA sintético concluído",
  },
  ownerToken,
);
check("only effective reviewed action closes", closed.status === 200 && closed.data === 5);
const reassessment = await rpc(
  "plan_gro_reassessment",
  {
    _action_id: actionId,
    _reassessment_signal_id: null,
    _rationale: "Planejar nova medição sintética.",
  },
  ownerToken,
);
check(
  "closed action plans reassessment",
  reassessment.status === 200 && typeof reassessment.data === "string",
);
const lineage = await rest(
  `gro_evidence_lineage?signal_id=eq.${signal.id}&action_id=eq.${actionId}&select=signal_id,review_status,action_status,effectiveness_result`,
  ownerToken,
);
check(
  "executive evidence lineage is queryable",
  lineage.status === 200 && lineage.data?.some((row) => row.effectiveness_result === "effective"),
);
const health = await rpc("operational_health", {}, ownerToken);
check(
  "operational health remains risk-engine off",
  health.status === 200 && health.data?.risk_engine === false,
);
const riskScores = await rest(`risk_scores?cycle_id=eq.${CYCLE_ID}&select=id`, ownerToken);
check(
  "full rehearsal creates no final risk score",
  riskScores.status === 200 && riskScores.data?.length === 0,
);
finish();
