import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
let fixtures: { auroraActionTitle: string; auroraEvidenceReference: string };
test.beforeAll(() => {
  fixtures = JSON.parse(
    readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8"),
  ) as typeof fixtures;
});
// Owner (persona sst, role owner → action_write) drives the full governed
// lifecycle through the real UI, against the local backend under RLS. Covers
// creation, every transition, evidence, effectiveness, the corrective loop,
// closing, persistence after reload, and propagation to dashboard + cockpit.
const uniqueTitle = `E2E Owner Ação ${Date.now()}-${process.pid}`;
async function openActions(page: Page) {
  await page.goto("/actions");
  await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
}
function card(page: Page, title: string) {
  return page.locator(`[data-testid="action-card"][data-action-title="${title}"]`);
}
async function fillRequired(page: Page) {
  // The approved-review select has exactly the governed fixture option.
  const reviewSelect = page.getByLabel("Risco aprovado");
  await reviewSelect.selectOption({ index: 1 });
  await page.getByLabel("Título").fill(uniqueTitle);
  await page.getByLabel("Responsável").fill("Responsável E2E");
  await page.getByLabel("Prazo de implementação").fill(futureDate(10));
  await page.getByLabel("Recursos").fill("Equipe e orçamento E2E");
  await page.getByLabel("Critério de eficácia").fill("Exposição reduzida verificada");
  await page.getByLabel("Data da revisão de eficácia").fill(futureDate(30));
}
function futureDate(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
type ReloadDiagnostics = {
  console: string[];
  pageErrors: string[];
  failedRequests: string[];
  responses: string[];
};
function collectReloadDiagnostics(page: Page): ReloadDiagnostics {
  const diagnostics: ReloadDiagnostics = {
    console: [],
    pageErrors: [],
    failedRequests: [],
    responses: [],
  };
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.console.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
  page.on("requestfailed", (request) =>
    diagnostics.failedRequests.push(
      `${request.method()} ${request.url()} :: ${request.failure()?.errorText ?? "unknown"}`,
    ),
  );
  page.on("response", (response) => {
    if (!response.ok() || /\/rest\/v1\/|\/auth\/v1\//.test(response.url())) {
      diagnostics.responses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });
  return diagnostics;
}
async function attachReloadDiagnostics(
  page: Page,
  testInfo: TestInfo,
  diagnostics: ReloadDiagnostics,
  outcome: "pass" | "failure",
  error?: unknown,
) {
  const screenshotPath = testInfo.outputPath(`owner-reload-${outcome}.png`);
  const screenshot = await page
    .screenshot({ path: screenshotPath, fullPage: true })
    .catch(() => null);
  if (screenshot) {
    await testInfo.attach(`owner-reload-${outcome}`, {
      path: screenshotPath,
      contentType: "image/png",
    });
  }
  await testInfo.attach("owner-reload-diagnostics", {
    body: JSON.stringify(
      {
        outcome,
        url: page.url(),
        title: uniqueTitle,
        error: error instanceof Error ? (error.stack ?? error.message) : (error ?? null),
        ...diagnostics,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
}
test.describe("owner — governed action lifecycle", () => {
  test("creates, transitions, evidences, reviews, corrects, closes; persists and propagates", async ({
    page,
  }, testInfo) => {
    const reloadDiagnostics = collectReloadDiagnostics(page);
    // Keep the diagnostic attachment around the whole lifecycle. A failure in
    // creation, transitions, evidence, or effectiveness must not be lost just
    // because it happens before the reload-specific assertions below.
    try {
      // The create form is available to a confirmed writer.
      await openActions(page);
      await expect(page.getByTestId("new-action-section")).toHaveAttribute(
        "data-create-capability",
        "writer",
      );
      await expect(page.getByTestId("create-action-submit")).toBeVisible();
      // Confirm the governed fixture is present before exercising a separate lifecycle.
      const known = card(page, fixtures.auroraActionTitle);
      await expect(known).toHaveCount(1);
      await expect(
        known.getByTestId("evidence-list").getByText(fixtures.auroraEvidenceReference),
      ).toBeVisible();
      // Create.
      await fillRequired(page);
      await page.getByTestId("create-action-submit").click();
      await expect(card(page, uniqueTitle)).toBeVisible();
      await expect(card(page, uniqueTitle)).toHaveAttribute("data-action-status", "planned");
      const c = card(page, uniqueTitle);
      // planned → in_progress.
      await c.getByTestId("transition-in_progress").click();
      await expect(c).toHaveAttribute("data-action-status", "in_progress");
      // Block and resume (corrective-adjacent path still allowed).
      await c.getByTestId("transition-blocked").click();
      await expect(c).toHaveAttribute("data-action-status", "blocked");
      await c.getByTestId("transition-in_progress").click();
      await expect(c).toHaveAttribute("data-action-status", "in_progress");
      // Implemented requires evidence — add it, then transition.
      await c
        .getByTestId("evidence-form")
        .getByLabel("Referência (URL ou código interno)")
        .fill("evidence://e2e/impl-1");
      await c
        .getByTestId("evidence-form")
        .getByLabel("Hash SHA-256 do artefato")
        .fill("a".repeat(64));
      await c.getByTestId("evidence-submit").click();
      await expect(c.getByTestId("evidence-list")).toContainText("evidence://e2e/impl-1");
      await c.getByTestId("transition-implemented").click();
      await expect(c).toHaveAttribute("data-action-status", "implemented");
      // Record an INEFFECTIVE effectiveness review. Recording only inserts the
      // review (status stays implemented); the transition to effectiveness_reviewed
      // is a separate governed step.
      await c.getByTestId("effectiveness-evidence").selectOption({ index: 1 });
      await c.getByTestId("effectiveness-result").selectOption("ineffective");
      await c.getByLabel("Resultado observado").fill("Critério não atingido");
      await c.getByTestId("effectiveness-submit").click();
      await expect(c.getByTestId("transition-effectiveness_reviewed")).toBeVisible();
      await c.getByTestId("transition-effectiveness_reviewed").click();
      await expect(c).toHaveAttribute("data-action-status", "effectiveness_reviewed");
      await expect(c.getByTestId("action-status")).toContainText("Ineficaz");
      // Corrective loop: only in_progress is offered (no close after ineffective).
      await expect(c.getByTestId("transition-closed")).toHaveCount(0);
      await c.getByTestId("transition-in_progress").click();
      await expect(c).toHaveAttribute("data-action-status", "in_progress");
      // New evidence → implemented → EFFECTIVE review → close.
      await c
        .getByTestId("evidence-form")
        .getByLabel("Referência (URL ou código interno)")
        .fill("evidence://e2e/impl-2");
      await c
        .getByTestId("evidence-form")
        .getByLabel("Hash SHA-256 do artefato")
        .fill("b".repeat(64));
      await c.getByTestId("evidence-submit").click();
      await c.getByTestId("transition-implemented").click();
      await expect(c).toHaveAttribute("data-action-status", "implemented");
      await c.getByTestId("effectiveness-evidence").selectOption({ index: 1 });
      await c.getByTestId("effectiveness-result").selectOption("effective");
      await c.getByLabel("Resultado observado").fill("Critério atingido");
      await c.getByTestId("effectiveness-submit").click();
      await expect(c.getByTestId("transition-effectiveness_reviewed")).toBeVisible();
      await c.getByTestId("transition-effectiveness_reviewed").click();
      await expect(c).toHaveAttribute("data-action-status", "effectiveness_reviewed");
      await c.getByTestId("transition-closed").click();
      await expect(c).toHaveAttribute("data-action-status", "closed");
      // Persistence after reload: still closed. Keep a per-run diagnostic record
      // even when this assertion passes; failed runs also retain Playwright's
      // trace, screenshot, and video in the run-specific output directory.
      const reloadResponse = await page.reload({ waitUntil: "domcontentloaded" });
      reloadDiagnostics.responses.push(
        `reload ${reloadResponse?.status() ?? "no-response"} ${page.url()}`,
      );
      await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
      await expect(card(page, uniqueTitle)).toHaveAttribute("data-action-status", "closed");
      await attachReloadDiagnostics(page, testInfo, reloadDiagnostics, "pass");
      // Propagation: cockpit lists the action under its canonical label.
      await page.goto("/cockpit");
      await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();
      await expect(page.getByText(uniqueTitle)).toBeVisible();
      // The evidence metric is a trustworthy number for a confirmed writer.
      await expect(page.getByTestId("metric-awaiting-evidence")).toHaveAttribute(
        "data-state",
        "ready",
      );
    } catch (error) {
      await attachReloadDiagnostics(page, testInfo, reloadDiagnostics, "failure", error);
      throw error;
    }
  });
});
