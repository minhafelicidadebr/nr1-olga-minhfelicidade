#!/usr/bin/env node
import { createServer } from "node:http";
import { SYNTHETIC_E2E_KEY } from "./check-e2e-network-safety.mjs";

export const LOCAL_BACKEND_URL = "http://127.0.0.1:54321";
const RPC_PATH = "/rest/v1/rpc/submit_lead";

export function createLocalBackendServer(port = 54321) {
  const records = [];
  const server = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:4173");
    response.setHeader("Access-Control-Allow-Headers", "content-type, apikey");
    response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (
      request.method !== "POST" ||
      new URL(request.url || "/", LOCAL_BACKEND_URL).pathname !== RPC_PATH
    ) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "local route not found" }));
      return;
    }
    if (request.headers.apikey !== SYNTHETIC_E2E_KEY) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "synthetic_key_required" }));
      return;
    }

    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "invalid_payload" }));
      return;
    }

    const allowed = [
      "_email",
      "_organization_name",
      "_headcount",
      "_sector",
      "_plan_interest",
      "_note",
      "_source",
    ];
    const keys = Object.keys(payload);
    if (keys.some((key) => !allowed.includes(key)) || payload._plan_interest !== null) {
      response.writeHead(422, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "invalid_payload" }));
      return;
    }
    if (
      typeof payload._note === "string" &&
      /respostas?|dados de sa[uú]de|identificador de trabalhador/i.test(payload._note)
    ) {
      response.writeHead(422, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "worker_data_blocked" }));
      return;
    }

    records.push({ ...payload });
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ accepted: true, id: `synthetic-lead-${records.length}` }));
  });

  return {
    server,
    records,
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
