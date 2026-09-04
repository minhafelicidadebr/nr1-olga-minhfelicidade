// O-XL: vertical COPSOQ II-Br SHORT smoke through real Track S APIs.
// Synthetic fixture only; no service-role key and no direct final-state writes.
const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const EXPECTED_REF = "fvpsqsoscxcorrtjbode";
const TIMEOUT_MS = Number(process.env.SMOKE_REQUEST_TIMEOUT_MS ?? 15_000);

if (!URL || !ANON || !URL.includes(EXPECTED_REF)) {
  console.error("Track S URL/key ausente ou project ref incorreto.");
  process.exit(2);
}
if (!Number.isFinite(TIMEOUT_MS) || TIMEOUT_MS < 1_000) process.exit(2);

const VERSION_ID = "b2000000-0000-4000-8000-000000000002";
const CONSENT_VERSION = "copsoq2-br-short-synthetic-consent-v1";
const PRIVACY_VERSION = "copsoq2-br-short-privacy-v1";
const ORG_A = "00000000-0000-4000-8000-00005a000001";
const CYCLE_ID = "00000000-0000-4000-8000-0000000c3001";
const INVITATION_ID = "00000000-0000-4000-8000-0000000c5001";
const TOKEN = "o-xl-copsoq-synthetic-v1";
const PASSWORD = "demo-synthetic-2026";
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
function check(name, condition) {
  if (condition) pass += 1;
  else fail += 1;
  results.push(`${condition ? "ok  " : "FAIL"}  ${name}`);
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
    return { status: response.status, text, data };
  } catch (error) {
    return { status: error?.name === "AbortError" ? 599 : 598, text: "", data: null };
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

const ownerLogin = await login("owner.aurora@demo.invalid");
const ownerToken = ownerLogin.data?.access_token;
const ownerId = ownerLogin.data?.user?.id;
check("synthetic owner login", ownerLogin.status === 200 && !!ownerToken && !!ownerId);
if (!ownerToken || !ownerId) {
  console.log(results.join("\n"));
  process.exit(1);
}

const existing = await rest(`cycles?id=eq.${CYCLE_ID}&select=id`, ownerToken);
check("fixture cycle is fresh", existing.status === 200 && existing.data?.length === 0);
if (existing.data?.length) {
  console.log(results.join("\n"));
  console.log("Refusing to overwrite an existing remote fixture.");
  process.exit(1);
}

const cycle = await rest("cycles", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=representation" },
  body: {
    id: CYCLE_ID,
    organization_id: ORG_A,
    name: "O-XL COPSOQ synthetic vertical",
    instrument: "copsoq_short",
    status: "open",
    instrument_version_id: VERSION_ID,
    data_classification: "synthetic",
    created_by: ownerId,
  },
});
check("synthetic canonical cycle created through API", cycle.status === 201);

const invitation = await rest("invitations", ownerToken, {
  method: "POST",
  headers: { Prefer: "return=representation" },
  body: {
    id: INVITATION_ID,
    organization_id: ORG_A,
    cycle_id: CYCLE_ID,
    token: TOKEN,
    max_uses: 20,
    created_by: ownerId,
  },
});
check("synthetic invitation created through API", invitation.status === 201);

const lookup = await rpc("invitation_lookup", { _token: TOKEN });
check("respondent resolves invitation through public RPC", lookup.status === 200);
async function submit(key, answers = ANSWERS, consent = true) {
  return rpc("submit_canonical_response", {
    _token: TOKEN,
    _answers: answers,
    _consent_granted: consent,
    _consent_version: CONSENT_VERSION,
    _consented_at: new Date().toISOString(),
    _privacy_notice_version: PRIVACY_VERSION,
    _idempotency_key: key,
  });
}

const missingConsent = await submit("00000000-0000-4000-8000-0000000c6000", ANSWERS, false);
check("consent fails closed", missingConsent.status >= 400);

const incomplete = { ...ANSWERS };
delete incomplete["23"];
const incompleteResult = await submit("00000000-0000-4000-8000-0000000c6009", incomplete);
check("exact 40 responses enforced", incompleteResult.status >= 400);

let firstResponseId = null;
for (let index = 1; index <= 4; index += 1) {
  const key = `00000000-0000-4000-8000-0000000c610${index}`;
  const submission = await submit(key);
  check(
    `canonical submission ${index}/4`,
    submission.status === 200 && typeof submission.data === "string",
  );
  if (index === 1) firstResponseId = submission.data;
}

const retry = await submit("00000000-0000-4000-8000-0000000c6101");
check(
  "idempotent retry returns same response",
  retry.status === 200 && retry.data === firstResponseId,
);

const suppressed = await rpc(
  "copsoq_br_short_cycle_aggregate",
  { _cycle_id: CYCLE_ID },
  ownerToken,
);
check(
  "n<5 aggregate is fully suppressed",
  suppressed.status === 200 && suppressed.data?.length === 0,
);

const fifth = await submit("00000000-0000-4000-8000-0000000c6105");
check("canonical submission 5/5", fifth.status === 200 && typeof fifth.data === "string");

const aggregate = await rpc("copsoq_br_short_cycle_aggregate", { _cycle_id: CYCLE_ID }, ownerToken);
const aggregateRows = Array.isArray(aggregate.data) ? aggregate.data : [];
check(
  "n>=5 exposes exactly 23 aggregate signals",
  aggregate.status === 200 && aggregateRows.length === 23,
);
check(
  "aggregate cohort is exactly five",
  aggregateRows.every((row) => row.n_responses === 5),
);
const quantitative = aggregateRows.find((row) => row.dimension_key === "demandas_quantitativas");
check("canonical source-coded sum scoring", Number(quantitative?.mean_score) === 0);
const offensive = aggregateRows.filter((row) => row.signal_kind === "offensive_occurrence");
check(
  "offensive signals have no score",
  offensive.length === 4 && offensive.every((row) => row.mean_score === null),
);

const counts = await rpc("cycle_response_counts", {}, ownerToken);
const countRow = Array.isArray(counts.data)
  ? counts.data.find((row) => row.cycle_id === CYCLE_ID)
  : null;
check("idempotency persists exactly five responses", Number(countRow?.n_responses) === 5);

const riskScores = await rest(`risk_scores?cycle_id=eq.${CYCLE_ID}&select=id`, ownerToken);
check(
  "canonical flow creates no final risk",
  riskScores.status === 200 && riskScores.data?.length === 0,
);
const otherLogin = await login("owner.horizonte@demo.invalid");
const otherToken = otherLogin.data?.access_token;
check("second synthetic tenant login", otherLogin.status === 200 && !!otherToken);
if (otherToken) {
  const crossTenant = await rpc(
    "copsoq_br_short_cycle_aggregate",
    { _cycle_id: CYCLE_ID },
    otherToken,
  );
  check("cross-tenant aggregate denied", crossTenant.status >= 400);
}

console.log(results.join("\n"));
console.log("---");
console.log(`pass=${pass} fail=${fail}`);
console.log(fail === 0 ? "COPSOQ_REMOTE_E2E=PASS" : "COPSOQ_REMOTE_E2E=FAIL");
process.exit(fail === 0 ? 0 : 1);
