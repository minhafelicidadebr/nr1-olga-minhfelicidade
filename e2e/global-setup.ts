// P2.2 — Playwright global setup.
//
// 1) Builds the governed synthetic fixtures through the local product API
//    (owner-authenticated), reusing the proven GRO chain. Horizonte also gets
//    one governed action, for cross-org/cycle isolation tests.
// 2) Logs in each role through the REAL login form against the local app and
//    saves a storageState per role, so specs run with real sessions + RLS.
//
// Local-only; refuses non-local Supabase URLs.
import { chromium, type FullConfig } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  addEffectiveness,
  addEvidence,
  assertLocal,
  AURORA_ACTION_TITLE,
  AURORA_EVIDENCE_REFERENCE,
  AURORA_EFFECTIVENESS_ACTION_TITLE,
  AURORA_EFFECTIVENESS_EVIDENCE_REFERENCE,
  AURORA_NOTICE_ACTION_TITLE,
  AURORA_NOTICE_EVIDENCE_REFERENCE,
  AURORA_SECOND_ACTION_TITLE,
  buildGovernedApproval,
  createAction,
  CYCLE_AURORA,
  CYCLE_AURORA_NAME,
  CYCLE_AURORA_SECOND,
  CYCLE_AURORA_SECOND_NAME,
  CYCLE_HORIZONTE,
  CYCLE_HORIZONTE_NAME,
  HORIZONTE_ACTION_TITLE,
  HORIZONTE_ORGANIZATION_NAME,
  loginApi,
  ORG_AURORA,
  ORG_HORIZONTE,
  PASSWORD,
  transitionAction,
  USERS,
} from "./fixtures/governed";

export const STORAGE = {
  owner: resolve("e2e/.auth/owner.json"),
  manager: resolve("e2e/.auth/manager.json"),
  viewer: resolve("e2e/.auth/viewer.json"),
  ownerB: resolve("e2e/.auth/ownerB.json"),
} as const;

export const FIXTURE_IDS = {
  cycleAurora: CYCLE_AURORA,
  cycleAuroraName: CYCLE_AURORA_NAME,
  cycleAuroraSecond: CYCLE_AURORA_SECOND,
  cycleAuroraSecondName: CYCLE_AURORA_SECOND_NAME,
  cycleHorizonte: CYCLE_HORIZONTE,
  cycleHorizonteName: CYCLE_HORIZONTE_NAME,
  auroraActionTitle: AURORA_ACTION_TITLE,
  auroraSecondActionTitle: AURORA_SECOND_ACTION_TITLE,
  auroraEvidenceReference: AURORA_EVIDENCE_REFERENCE,
  auroraNoticeActionTitle: AURORA_NOTICE_ACTION_TITLE,
  auroraNoticeEvidenceReference: AURORA_NOTICE_EVIDENCE_REFERENCE,
  auroraEffectivenessActionTitle: AURORA_EFFECTIVENESS_ACTION_TITLE,
  auroraEffectivenessEvidenceReference: AURORA_EFFECTIVENESS_EVIDENCE_REFERENCE,
  horizonteActionTitle: HORIZONTE_ACTION_TITLE,
  horizonteOrganizationName: HORIZONTE_ORGANIZATION_NAME,
};

async function saveSignedInState(baseURL: string, email: string, file: string) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    const authErrors: string[] = [];
    // Capture any failed GoTrue token request for diagnostics.
    page.on("response", (res) => {
      if (res.url().includes("/auth/v1/token") && !res.ok()) {
        authErrors.push(`token ${res.status()} ${res.url()}`);
      }
    });
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByLabel("E-mail corporativo").fill(email);
    await page.getByLabel("Senha").fill(PASSWORD);
    try {
      // SSR: the React island must hydrate before the submit handler
      // (preventDefault + signInWithPassword) is attached — otherwise the click
      // triggers a native GET to /login? and no auth request is made. Submit
      // and, if we are still on /login after a short grace, re-submit until the
      // client handler takes over (bounded retries).
      const submit = page.locator('form button[type="submit"]');
      await submit.waitFor({ state: "visible" });
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await submit.click();
        const navigated = await page
          .waitForURL("**/dashboard", { timeout: 8_000 })
          .then(() => true)
          .catch(() => false);
        if (navigated) break;
        if (attempt === 5) {
          // Last attempt waits the full budget before failing with diagnostics.
          await page.waitForURL("**/dashboard", { timeout: 15_000 });
        }
        // Re-fill in case a native GET submit reset the fields, then retry.
        await page.getByLabel("E-mail corporativo").fill(email);
        await page.getByLabel("Senha").fill(PASSWORD);
      }
      await page.getByRole("heading", { name: /status nr-1 hoje/i }).waitFor({ timeout: 30_000 });
    } catch (err) {
      // Surface the real reason instead of a bare timeout.
      mkdirSync(dirname(file), { recursive: true });
      const shot = file.replace(/\.json$/, ".login-failure.png");
      await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
      const visibleError = await page
        .locator('[role="alert"], .text-destructive')
        .allInnerTexts()
        .catch(() => [] as string[]);
      throw new Error(
        `login/dashboard failed for ${email}\n` +
          `  url=${page.url()}\n` +
          `  authErrors=${JSON.stringify(authErrors)}\n` +
          `  pageAlerts=${JSON.stringify(visibleError)}\n` +
          `  screenshot=${shot}\n` +
          `  cause=${err instanceof Error ? err.message : String(err)}`,
      );
    }
    mkdirSync(dirname(file), { recursive: true });
    await context.storageState({ path: file });
    await context.close();
  } finally {
    await browser.close();
  }
}

export default async function globalSetup(config: FullConfig) {
  assertLocal();
  const baseURL = config.projects[0]?.use?.baseURL ?? "http://localhost:4173";

  // 1) Governed fixtures via the API (owner of each org).
  const ownerA = await loginApi(USERS.owner);
  const reviewA = await buildGovernedApproval(ownerA, ORG_AURORA, CYCLE_AURORA, "aurora");
  const reviewASecond = await buildGovernedApproval(
    ownerA,
    ORG_AURORA,
    CYCLE_AURORA_SECOND,
    "aurora-second",
  );
  const auroraActionId = await createAction(ownerA, reviewA, AURORA_ACTION_TITLE);
  await transitionAction(ownerA, auroraActionId, "in_progress");
  await addEvidence(ownerA, auroraActionId, AURORA_EVIDENCE_REFERENCE);
  await transitionAction(ownerA, auroraActionId, "implemented");
  const auroraSecondActionId = await createAction(
    ownerA,
    reviewASecond,
    AURORA_SECOND_ACTION_TITLE,
  );

  // A known overdue action keeps an evidence row while it is in implementation.
  // The browser lifecycle transitions it to implemented and proves every surface
  // drops the stale overdue notice through the shared query invalidation.
  const auroraNoticeActionId = await createAction(ownerA, reviewA, AURORA_NOTICE_ACTION_TITLE, {
    dueDays: -3,
    reviewDays: 30,
  });
  await transitionAction(ownerA, auroraNoticeActionId, "in_progress");
  const auroraNoticeEvidenceId = await addEvidence(
    ownerA,
    auroraNoticeActionId,
    AURORA_NOTICE_EVIDENCE_REFERENCE,
  );

  // A second first-cycle action exercises the effectiveness-reviewed state and
  // keeps a known evidence reference available to owner/manager reads.
  const auroraEffectivenessActionId = await createAction(
    ownerA,
    reviewA,
    AURORA_EFFECTIVENESS_ACTION_TITLE,
  );
  await transitionAction(ownerA, auroraEffectivenessActionId, "in_progress");
  const auroraEffectivenessEvidenceId = await addEvidence(
    ownerA,
    auroraEffectivenessActionId,
    AURORA_EFFECTIVENESS_EVIDENCE_REFERENCE,
  );
  await transitionAction(ownerA, auroraEffectivenessActionId, "implemented");
  await addEffectiveness(
    ownerA,
    auroraEffectivenessActionId,
    auroraEffectivenessEvidenceId,
    "effective",
  );
  await transitionAction(ownerA, auroraEffectivenessActionId, "effectiveness_reviewed");

  const ownerB = await loginApi(USERS.ownerB);
  const reviewB = await buildGovernedApproval(ownerB, ORG_HORIZONTE, CYCLE_HORIZONTE, "horizonte");
  // Horizonte gets one action so org-A users can prove they never see it.
  const horizonteActionId = await createAction(ownerB, reviewB, FIXTURE_IDS.horizonteActionTitle);

  // 2) Per-role storage states via the real login form.
  await saveSignedInState(baseURL, USERS.owner, STORAGE.owner);
  await saveSignedInState(baseURL, USERS.manager, STORAGE.manager);
  await saveSignedInState(baseURL, USERS.viewer, STORAGE.viewer);
  await saveSignedInState(baseURL, USERS.ownerB, STORAGE.ownerB);

  writeFileSync(
    resolve("e2e/.auth/fixtures.json"),
    JSON.stringify(
      {
        ...FIXTURE_IDS,
        auroraActionId,
        auroraSecondActionId,
        auroraNoticeActionId,
        auroraNoticeEvidenceId,
        auroraEffectivenessActionId,
        auroraEffectivenessEvidenceId,
        horizonteActionId,
      },
      null,
      2,
    ),
  );
}
