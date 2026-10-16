#!/usr/bin/env node
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  assertCommercialE2EEnvironment,
  assertSafeRuntimeRequest,
} from "./check-e2e-network-safety.mjs";
import { createLocalBackendServer } from "./e2e-local-backend.mjs";

assertCommercialE2EEnvironment(process.env);
const backend = createLocalBackendServer(54321);
await backend.start();
console.log("E2E backend effective URL: http://127.0.0.1:54321");

const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, init) => {
  const value = typeof input === "string" ? input : input?.url;
  assertSafeRuntimeRequest(value);
  return nativeFetch(input, init);
};

const outputRoot = resolve(process.cwd(), ".output");
const publicRoot = resolve(outputRoot, "public");
const serverModule = await import(pathToFileURL(resolve(outputRoot, "server/index.mjs")).href);
const application = serverModule.default;
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".xml": "application/xml; charset=utf-8",
};

function publicAsset(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const candidate = resolve(publicRoot, `.${decoded}`);
  if (!candidate.startsWith(`${publicRoot}${sep}`) && candidate !== publicRoot) return null;
  if (!existsSync(candidate) || !statSync(candidate).isFile()) return null;
  return candidate;
}

async function toRequest(request, url) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const method = request.method.toUpperCase();
  return new Request(url, {
    method,
    headers: request.headers,
    body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://127.0.0.1:4173");
    const asset = publicAsset(url.pathname);
    if (asset) {
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": MIME_TYPES[extname(asset).toLowerCase()] || "application/octet-stream",
      });
      response.end(readFileSync(asset));
      return;
    }

    const fetchRequest = await toRequest(request, url);
    const fetchResponse = await application.fetch(fetchRequest, {}, { waitUntil() { } });
    response.writeHead(fetchResponse.status, Object.fromEntries(fetchResponse.headers.entries()));
    response.end(Buffer.from(await fetchResponse.arrayBuffer()));
  } catch (error) {
    console.error("E2E local SSR error", error);
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("local SSR error");
  }
});

await new Promise((resolveServer, reject) => {
  server.once("error", reject);
  server.listen(4173, "127.0.0.1", resolveServer);
});
console.log("E2E local SSR effective URL: http://127.0.0.1:4173");

function shutdown(code = 0) {
  backend.server.close();
  server.close(() => process.exit(code));
}
process.on("SIGINT", () => shutdown(130));
process.on("SIGTERM", () => shutdown(143));
