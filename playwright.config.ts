import { defineConfig, devices } from "@playwright/test";
import { STORAGE } from "./e2e/global-setup";
import { assertCommercialE2EEnvironment } from "./scripts/check-e2e-network-safety.mjs";

/**
 * Playwright E2E — App Base NR-1 (P2.2 authenticated).
 *
 * Runs against `vite preview` (:4173), built with the LOCAL Supabase so real
 * auth + RLS apply. Public smoke specs run unauthenticated; authenticated
 * specs run under a per-role storageState produced by global-setup.
 *
 * Local run:
 *   supabase start && supabase db reset --local
 *   VITE_SUPABASE_URL=http://127.0.0.1:54321 \
 *   VITE_SUPABASE_PUBLISHABLE_KEY=<local anon> npm run build
 *   npx playwright test
 */
const BASE_URL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:4173";

// Commercial journey E2E (`npm run test:e2e:commercial`): enabled ONLY by
// scripts/with-local-e2e-env.mjs. Everything below the authenticated config is
// the unchanged P2.2 setup; this flag selects the separate commercial config
// at the bottom of the file.
const COMMERCIAL_E2E = process.env.COMMERCIAL_E2E === "1";
const COMMERCIAL_BASE_URL = "http://127.0.0.1:4173";

function isLoopback(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(hostname);
  } catch {
    return false;
  }
}

// Runs while the config is loaded, i.e. BEFORE Playwright starts any webServer
// or sends any request.
if (COMMERCIAL_E2E) {
  assertCommercialE2EEnvironment(process.env);
} else {
  const externalCiAuthorization =
    process.env.CI === "true" && process.env.E2E_ALLOW_EXTERNAL_CI === "1";
  if (!isLoopback(BASE_URL) && !externalCiAuthorization) {
    throw new Error("E2E abortado: BASE_URL precisa ser loopback ou CI explicitamente autorizado.");
  }
}

const authenticatedConfig = defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI
    ? [["html", { open: "never" }], ["list"]]
    : [["html", { open: "never" }], ["list"]],
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    // Public (unauthenticated) smoke — desktop only.
    {
      name: "public-desktop",
      testMatch: /smoke\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },

    // Authenticated — desktop. One project per role via storageState.
    {
      name: "owner-desktop",
      testMatch: /authenticated\/.*\.owner\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: STORAGE.owner },
    },
    {
      name: "manager-desktop",
      testMatch: /authenticated\/.*\.manager\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: STORAGE.manager },
    },
    {
      name: "viewer-desktop",
      testMatch: /authenticated\/.*\.viewer\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: STORAGE.viewer },
    },

    // Authenticated — mobile (Pixel 5 viewport) for owner lifecycle + viewer.
    {
      name: "owner-mobile",
      testMatch: /authenticated\/.*\.mobile\.spec\.ts/,
      use: { ...devices["Pixel 5"], storageState: STORAGE.owner },
    },
    {
      name: "viewer-mobile",
      testMatch: /authenticated\/.*\.viewer\.spec\.ts/,
      use: { ...devices["Pixel 5"], storageState: STORAGE.viewer },
    },
  ],
  webServer: {
    // TanStack Start is SSR (nitro, cloudflare preset) — `vite preview` cannot
    // serve the build. `vite dev` runs the full app and bakes VITE_* from the
    // environment (see vite.config resolvePublicBackend), so E2E hits the LOCAL
    // Supabase. Slower than a static preview, but correct for this stack.
    command: "npx vite dev --port 4173 --strictPort --host 127.0.0.1",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
    // Pass the LOCAL Supabase explicitly to the dev server so the bundle is
    // baked against it and NEVER the production fallback (vite.config). Relying
    // on env inheritance alone is too fragile for a safety-critical guard.
    env: {
      VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL ?? "",
      VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
    },
  },
});

// Commercial journey: built bundle served by scripts/e2e-preview-server.mjs with
// an in-memory loopback backend (no Supabase, no gateway), three viewports, no
// retries. The request guards live in e2e/fixtures.ts.
const commercialConfig = defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: process.env.CI ? 1 : undefined,
  globalTeardown: "./e2e/commercial-global-teardown.mjs",
  reporter: [["list"], ["./scripts/commercial-e2e-reporter.mjs"]],
  use: {
    baseURL: COMMERCIAL_BASE_URL,
    trace: "on-first-retry",
    launchOptions: {
      // Preconnect hints (the web-font links in the root route) open sockets without
      // a request Playwright can route. Resolve only loopback names, so this
      // journey cannot reach any other host at the network layer. Font requests
      // themselves are stubbed in e2e/fixtures.ts.
      args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"],
    },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
    },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 900 } },
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: "node scripts/e2e-preview-server.mjs",
    url: COMMERCIAL_BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

export default COMMERCIAL_E2E ? commercialConfig : authenticatedConfig;
