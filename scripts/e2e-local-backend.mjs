#!/usr/bin/env node
import { createServer } from "node:http";
import { SYNTHETIC_E2E_KEY, SYNTHETIC_LEAD_FIXTURE } from "./check-e2e-network-safety.mjs";

export const LOCAL_BACKEND_URL = "http://127.0.0.1:54321";
const RPC_PATH = "/rest/v1/rpc/submit_lead";
const STATUS_PATH = "/__e2e/status";
const EXPECTED_LEAD_KEYS = [
  "_email",
  "_headcount",
  "_note",
  "_organization_name",
  "_plan_interest",
  "_sector",
  "_source",
].sort();
const WORKER_OR_ANSWER_CONTENT =
  /\b(?:cpf|cnpj|rg|matr[ií]cula|registro funcional|n[uú]mero de funcion[aá]rio|funcion[aá]rio|trabalhador|resposta|question[aá]rio|item\s*\d+|escala|sa[uú]de|sintoma|diagn[oó]stico)\b/iu;
const SYNTHETIC_NOTE = new RegExp(
  `^Fixture: ${SYNTHETIC_LEAD_FIXTURE} \\| Serviço: jornada-prontidao-nr1 \\| Contexto: Interesse na Jornada de Prontidão e Governança NR-1\\. \\| Consentimento registrado em \\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z \\| terms=v0\\.2 \\| privacy=v0\\.2$`,
  "u",
);

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function hasExpectedKeys(payload) {
  const keys = Object.keys(payload).sort();
  return (
    keys.length === EXPECTED_LEAD_KEYS.length &&
    keys.every((key, index) => key === EXPECTED_LEAD_KEYS[index])
  );
}

function isSyntheticLeadPayload(payload) {
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    Object.getPrototypeOf(payload) !== Object.prototype ||
    !hasExpectedKeys(payload)
  ) {
    return false;
  }

  const stringValues = Object.values(payload).filter((value) => typeof value === "string");
  if (stringValues.some((value) => WORKER_OR_ANSWER_CONTENT.test(value))) return false;

  return (
    payload._email === "synthetic-buyer@example.test" &&
    payload._organization_name === "Organização sintética" &&
    payload._headcount === 200 &&
    payload._sector === "Tecnologia" &&
    payload._plan_interest === null &&
    payload._source === "services_page" &&
    typeof payload._note === "string" &&
    SYNTHETIC_NOTE.test(payload._note)
  );
}

export function createLocalBackendServer(port = 54321) {
  const records = [];
  const rejections = [];
  const server = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:4173");
    response.setHeader("Access-Control-Allow-Headers", "content-type, apikey");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    const pathname = new URL(request.url || "/", LOCAL_BACKEND_URL).pathname;

    if (request.method === "GET" && pathname === STATUS_PATH) {
      sendJson(response, 200, {
        acceptedCount: records.length,
        rejectedCount: rejections.length,
        rejectionCodes: [...rejections],
      });
      return;
    }
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.method !== "POST" || pathname !== RPC_PATH) {
      sendJson(response, 404, { error: "local route not found" });
      return;
    }
    if (request.headers.apikey !== SYNTHETIC_E2E_KEY) {
      rejections.push("synthetic_key_required");
      sendJson(response, 401, { error: "synthetic_key_required" });
      return;
    }

    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      rejections.push("invalid_payload");
      sendJson(response, 400, { error: "invalid_payload" });
      return;
    }

    if (!isSyntheticLeadPayload(payload)) {
      rejections.push("synthetic_fixture_required");
      sendJson(response, 422, { error: "synthetic_fixture_required" });
      return;
    }

    records.push({ ...payload });
    sendJson(response, 200, { accepted: true, id: `synthetic-lead-${records.length}` });
  });

  return {
    server,
    records,
    rejections,
    start: () =>
      new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve());
      }),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const backend = createLocalBackendServer(Number(process.env.LOCAL_BACKEND_PORT || 54321));
  await backend.start();
  console.log(`E2E local backend: ${LOCAL_BACKEND_URL}`);
}
