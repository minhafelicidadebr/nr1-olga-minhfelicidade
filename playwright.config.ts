import { defineConfig, devices } from "@playwright/test";
import { assertCommercialE2EEnvironment } from "./scripts/check-e2e-network-safety.mjs";

const STORAGE = {
  owner: "e2e/.auth/owner.json",
  manager: "e2e/.auth/manager.json",
  viewer: "e2e/.auth/viewer.json",
} as const;

const COMMERCIAL_E2E = process.env.COMMERCIAL_E2E === "1";
const BASE_URL = COMMERCIAL_E2E
  ? "http://127.0.0.1:4173"
  : (process.env.E2E_BASE_URL ?? "http://127.0.0.1:4173");

function isLoopback(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(hostname);
  } catch {
    return false;
  }
}

if (COMMERCIAL_E2E) {
  // This runs while loading the config, before Playwright starts its webServer.
  assertCommercialE2EEnvironment(process.env);
} else {
  const externalCiAuthorization =
    process.env.CI === "true" && process.env.E2E_ALLOW_EXTERNAL_CI === "1";
  if (!isLoopback(BASE_URL) && !externalCiAuthorization) {
    throw new Error("E2E abortado: BASE_URL precisa ser loopback ou CI explicitamente autorizado.");
  }
}

const commercialProjects = [
  {
    name: "desktop",
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: 1280, height: 900 },
    },
  },
  {
    name: "tablet",
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: 768, height: 900 },
    },
  },
  {
    name: "mobile",
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: 390, height: 844 },
      isMobile: true,
    },
  },
];

const authenticatedProjects = [
  {
    name: "public-desktop",
    testMatch: /smoke\.spec\.ts/,
    use: { ...devices["Desktop Chrome"] },
  },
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
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: COMMERCIAL_E2E,
  forbidOnly: true,
  retries: 0,
  workers: process.env.CI ? 1 : undefined,
  globalSetup: COMMERCIAL_E2E ? undefined : "./e2e/global-setup.ts",
  globalTeardown: COMMERCIAL_E2E ? "./e2e/commercial-global-teardown.mjs" : undefined,
  reporter: COMMERCIAL_E2E
    ? [["list"], ["./scripts/commercial-e2e-reporter.mjs"]]
    : [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: COMMERCIAL_E2E ? commercialProjects : authenticatedProjects,
  // prettier-ignore
  webServer: COMMERCIAL_E2E
    ? {
      command: "node scripts/e2e-preview-server.mjs",
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
    }
    : {
      command: "npx vite dev --port 4173 --strictPort --host 127.0.0.1",
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL ?? "",
        VITE_SUPABASE_PUBLISHABLE_KEY:
          process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
      },
    },
});
