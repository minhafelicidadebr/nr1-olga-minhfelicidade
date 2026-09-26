// O-XL remote synthetic rehearsal after migration 43.
// Uses the persistent COPSOQ synthetic cycle and real PostgREST/RPC contracts.
// No service-role key, direct final-state writes, or real-worker data.
const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const EXPECTED_REF = "fvpsqsoscxcorrtjbode";
const TIMEOUT_MS = Number(process.env.SMOKE_REQUEST_TIMEOUT_MS ?? 15_000);
const ORG_A = "00000000-0000-4000-8000-00005a000001";
const CYCLE_ID = "00000000-0000-4000-8000-0000000c3001";
const TOKEN = "o-xl-copsoq-synthetic-v1";
const PASSWORD = "demo-synthetic-2026";
const CONSENT_VERSION = "copsoq2-br-short-synthetic-consent-v1";
const PRIVACY_VERSION = "copsoq2-br-short-privacy-v1";
const ANSWERS = Object.fromEntries(
  [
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
  ].map((id) => [id, 0]),
);
if (!URL || !ANON || !URL.includes(EXPECTED_REF) || TIMEOUT_MS < 1000) process.exit(2);
let pass = 0;
let fail = 0;
const results = [];
function check(name, condition) {
  if (condition) pass += 1;
  else fail += 1;
  results.push(`${condition ? "ok  " : "FAIL"}  ${name}`);
}
async function request(path, { token = ANON, method = "GET", body } = {}) {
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
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* sanitized */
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
async function submit(token, key, answers = ANSWERS, consent = true) {
  return rpc(
    "submit_canonical_response",
    {
      _token: TOKEN,
      _answers: answers,
      _consent_granted: consent,
      _consent_version: CONSENT_VERSION,
      _consented_at: new Date().toISOString(),
      _privacy_notice_version: PRIVACY_VERSION,
      _idempotency_key: key,
    },
    token,
  );
}
const ownerLogin = await login("owner.aurora@demo.invalid");
const ownerToken = ownerLogin.data?.access_token;
const ownerId = ownerLogin.data?.user?.id;
check("remote synthetic owner login", ownerLogin.status === 200 && !!ownerToken && !!ownerId);
if (!ownerToken) process.exit(1);
const cycle = await rest(`cycles?id=eq.${CYCLE_ID}&select=id,status,organization_id`, ownerToken);
check(
  "persistent synthetic cycle resolves",
  cycle.status === 200 && cycle.data?.[0]?.organization_id === ORG_A,
);
const existingSignals = await rest(
  `psychosocial_signals?cycle_id=eq.${CYCLE_ID}&select=id`,
  ownerToken,
);
check(
  "migration 43 rehearsal starts before or after signal freeze",
  existingSignals.status === 200 && [0, 23].includes(existingSignals.data?.length ?? -1),
);
const incomplete = { ...ANSWERS };
delete incomplete["23"];
const missingConsent = await submit(
  ownerToken,
  "00000000-0000-4000-8000-0000000c6200",
  ANSWERS,
  false,
);
check("remote consent failure remains closed", missingConsent.status >= 400);
const incompleteResult = await submit(
  ownerToken,
  "00000000-0000-4000-8000-0000000c6209",
  incomplete,
);
check("remote 40-item validation remains closed", incompleteResult.status >= 400);
const close = await rest(`cycles?id=eq.${CYCLE_ID}`, ownerToken, {
  method: "PATCH",
  body: { status: "closed" },
});
check("persistent synthetic cycle closes through API", close.status < 300);
const freeze = await rpc("freeze_canonical_cycle_signals", { _cycle_id: CYCLE_ID }, ownerToken);
check(
  "closed k>=5 cohort freezes through migration 43 RPC",
  freeze.status === 200 && freeze.data === 23,
);
const repeatedFreeze = await rpc(
  "freeze_canonical_cycle_signals",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check("signal freeze is idempotent", repeatedFreeze.status === 200 && repeatedFreeze.data === 23);
const rawAggregate = await rpc(
  "copsoq_br_short_cycle_aggregate",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check("raw aggregate RPC is revoked after migration 43", rawAggregate.status >= 400);
const signals = await rest(
  `psychosocial_signals?cycle_id=eq.${CYCLE_ID}&select=id,dimension_key&order=dimension_position`,
  ownerToken,
);
const signal = signals.data?.[0];
check(
  "exactly 23 immutable signals are readable",
  signals.status === 200 && signals.data?.length === 23,
);
if (!signal) {
  console.log(results.join("\n"));
  process.exit(1);
}
const otherLogin = await login("owner.horizonte@demo.invalid");
const otherToken = otherLogin.data?.access_token;
check("second synthetic tenant login", otherLogin.status === 200 && !!otherToken);
if (otherToken) {
  const crossSignals = await rest(
    `psychosocial_signals?cycle_id=eq.${CYCLE_ID}&select=id`,
    otherToken,
  );
  check(
    "cross-tenant signals remain hidden",
    crossSignals.status === 200 && crossSignals.data?.length === 0,
  );
  const crossFreeze = await rpc(
    "freeze_canonical_cycle_signals",
    { _cycle_id: CYCLE_ID },
    otherToken,
  );
  check("cross-tenant freeze remains denied", crossFreeze.status >= 400);
  const crossReview = await rpc(
    "start_gro_review",
    { _signal_id: signal.id, _context: {} },
    otherToken,
  );
  check("cross-tenant review remains denied", crossReview.status >= 400);
}
const reviewRows = await rest(
  `gro_review_versions?signal_id=eq.${signal.id}&select=id,status,version&order=version.desc`,
  ownerToken,
);
let currentReview = reviewRows.data?.[0] ?? null;
if (!currentReview) {
  const started = await rpc(
    "start_gro_review",
    { _signal_id: signal.id, _context: {} },
    ownerToken,
  );
  currentReview = started.status === 200 ? { id: started.data, status: "draft", version: 1 } : null;
  check("review starts as draft", started.status === 200 && typeof started.data === "string");
} else {
  check(
    "review starts as draft",
    ["draft", "context_required", "technical_review", "approved"].includes(currentReview.status),
  );
}
const context = {
  activity: "Atividade sintética remota",
  work_context: "Coorte fechada",
  exposed_group: "Grupo sintético",
  frequency: "Diária",
  duration: "Jornada completa",
  exposure: "Demandas organizacionais",
  organizational_context: "O-XL Track S",
  existing_controls: "Pausas programadas",
  evidence_references: ["evidence://track-s/context-v1"],
};
if (currentReview && currentReview.status === "draft") {
  const contextRequired = await rpc(
    "transition_gro_review",
    {
      _review_id: currentReview.id,
      _expected_version: currentReview.version,
      _to_status: "context_required",
      _reviewer_role: "",
      _decision: "",
      _rationale: "Contexto solicitado na revisão remota.",
      _context: {},
    },
    ownerToken,
  );
  check(
    "review requires context",
    contextRequired.status === 200 && typeof contextRequired.data === "string",
  );
  if (contextRequired.status === 200)
    currentReview = {
      id: currentReview.id,
      status: "context_required",
      version: currentReview.version + 1,
    };
} else {
  check(
    "review requires context",
    ["context_required", "technical_review", "approved"].includes(currentReview?.status),
  );
}
if (currentReview && currentReview.version > 1) {
  const stale = await rpc(
    "transition_gro_review",
    {
      _review_id: currentReview.id,
      _expected_version: currentReview.version - 1,
      _to_status: "context_required",
      _reviewer_role: "",
      _decision: "",
      _rationale: "stale retry",
      _context: {},
    },
    ownerToken,
  );
  check("stale review version remains denied", stale.status >= 400);
}
if (currentReview?.status === "context_required") {
  const technical = await rpc(
    "transition_gro_review",
    {
      _review_id: currentReview.id,
      _expected_version: currentReview.version,
      _to_status: "technical_review",
      _reviewer_role: "",
      _decision: "",
      _rationale: "Contexto completo para revisão técnica.",
      _context: context,
    },
    ownerToken,
  );
  check(
    "context enters technical review",
    technical.status === 200 && typeof technical.data === "string",
  );
  if (technical.status === 200)
    currentReview = {
      ...currentReview,
      status: "technical_review",
      version: currentReview.version + 1,
    };
} else {
  check(
    "context enters technical review",
    ["technical_review", "approved"].includes(currentReview?.status),
  );
}
let approvedId = currentReview?.status === "approved" ? currentReview.id : null;
if (currentReview?.status === "technical_review") {
  const approved = await rpc(
    "transition_gro_review",
    {
      _review_id: currentReview.id,
      _expected_version: currentReview.version,
      _to_status: "approved",
      _reviewer_role: "sst",
      _decision: "Aprovação humana sintética remota",
      _rationale: "Decisão explícita de profissional qualificado.",
      _context: {
        ...context,
        probability: 3,
        severity: 4,
        risk_classification: "moderado_por_decisao_humana",
      },
    },
    ownerToken,
  );
  approvedId = approved.status === 200 ? approved.data : null;
  check(
    "qualified human approval remains explicit",
    approved.status === 200 && typeof approved.data === "string",
  );
} else {
  check("qualified human approval remains explicit", typeof approvedId === "string");
}
if (!approvedId) {
  console.log(results.join("\n"));
  process.exit(1);
}
const action = await rpc(
  "create_gro_action",
  {
    _approved_review_id: approvedId,
    _title: "Controle remoto sintético",
    _description: "Ação do rehearsal O-XL.",
    _control_hierarchy: "engineering_organizational",
    _owner_name: "Responsável sintético",
    _due_date: "2026-12-31",
    _resources: "Recursos sintéticos",
    _effectiveness_criterion: "Critério verificado",
    _review_date: "2027-01-15",
  },
  ownerToken,
);
const actionId = action.data;
check(
  "approved review creates governed action",
  action.status === 200 && typeof actionId === "string",
);
const startedAction = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 1,
    _to_status: "in_progress",
    _notes: "início remoto",
  },
  ownerToken,
);
check("action enters in_progress", startedAction.status === 200 && startedAction.data === 2);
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
check("implementation without evidence remains denied", noEvidence.status >= 400);
const evidence = await rpc(
  "add_gro_action_evidence",
  {
    _action_id: actionId,
    _artifact_kind: "record",
    _reference: "evidence://track-s/implementation-v1",
    _description: "Registro sintético remoto.",
    _content_hash: "b".repeat(64),
  },
  ownerToken,
);
const evidenceId = evidence.data;
check(
  "implementation evidence is appended",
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
check("evidence permits implementation", implemented.status === 200 && implemented.data === 3);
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
  "effectiveness review requires evidence",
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
check("action enters effectiveness_reviewed", reviewed.status === 200 && reviewed.data === 4);
const closed = await rpc(
  "transition_gro_action",
  {
    _action_id: actionId,
    _expected_version: 4,
    _to_status: "closed",
    _notes: "PDCA concluído",
  },
  ownerToken,
);
check("effective action closes", closed.status === 200 && closed.data === 5);
const reassessment = await rpc(
  "plan_gro_reassessment",
  {
    _action_id: actionId,
    _reassessment_signal_id: null,
    _rationale: "Nova medição sintética planejada.",
  },
  ownerToken,
);
check(
  "closed action plans reassessment",
  reassessment.status === 200 && typeof reassessment.data === "string",
);
const lineage = await rest(
  `gro_evidence_lineage?signal_id=eq.${signal.id}&action_id=eq.${actionId}&select=review_status,action_status,effectiveness_result`,
  ownerToken,
);
check(
  "evidence lineage is queryable",
  lineage.status === 200 && lineage.data?.some((row) => row.effectiveness_result === "effective"),
);
const health = await rpc("operational_health", {}, ownerToken);
check(
  "operational health keeps risk engine off",
  health.status === 200 && health.data?.risk_engine === false,
);
const riskScores = await rest(`risk_scores?cycle_id=eq.${CYCLE_ID}&select=id`, ownerToken);
check(
  "remote rehearsal creates no final risk score",
  riskScores.status === 200 && riskScores.data?.length === 0,
);
console.log(results.join("\n"));
console.log("---");
console.log(`pass=${pass} fail=${fail}`);
console.log(fail === 0 ? "OXL_TRACK_S_REHEARSAL=PASS" : "OXL_TRACK_S_REHEARSAL=FAIL");
process.exit(fail === 0 ? 0 : 1);
