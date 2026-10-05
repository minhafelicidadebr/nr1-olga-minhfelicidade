import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let fixtures: {
  auroraActionTitle: string;
  auroraSecondActionTitle: string;
  auroraEvidenceReference: string;
  auroraNoticeActionTitle: string;
  auroraEffectivenessActionTitle: string;
  horizonteActionTitle: string;
};

test.beforeAll(() => {
  fixtures = JSON.parse(
    readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8"),
  ) as typeof fixtures;
});

// The E2E "viewer" has persona=manager (so it can reach /actions and /cockpit)
// but role=viewer (so it has NO action_write). This is the read-only CAPABILITY
// path on the action surface itself: data is visible, every write control is
// gated, and evidence is restricted — never a false "no permission" nor a false
// "sem evidência". Runs on desktop AND mobile (project config), so it also
// guards against horizontal scroll.

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page must not scroll horizontally").toBeLessThanOrEqual(1);
}

test.describe("viewer (role) — read-only on the action surface", () => {
  test("/actions: data visible, create gated as confirmed read-only, no write controls", async ({
    page,
  }) => {
    await page.goto("/actions");
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();

    // Prove the permitted Aurora fixtures exist before asserting read-only behaviour.
    const knownAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraActionTitle}"]`,
    );
    const secondAuroraAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraSecondActionTitle}"]`,
    );
    const overdueAuroraAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraNoticeActionTitle}"]`,
    );
    const reviewedAuroraAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraEffectivenessActionTitle}"]`,
    );
    await expect(knownAction).toHaveCount(1);
    await expect(knownAction.getByTestId("action-status")).toContainText(/implementada/i);
    await expect(knownAction).toContainText("Prazo de implementação");
    await expect(secondAuroraAction).toHaveCount(1);
    await expect(secondAuroraAction.getByTestId("action-status")).toContainText(/planejada/i);
    await expect(overdueAuroraAction).toHaveCount(1);
    await expect(reviewedAuroraAction).toHaveCount(1);
    await expect(page.getByText(fixtures.horizonteActionTitle)).toHaveCount(0);

    // Confirmed denial (viewer), NOT "não verificada".
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "viewer",
    );
    await expect(page.getByTestId("create-readonly")).toBeVisible();
    await expect(page.getByTestId("create-unverified")).toHaveCount(0);
    await expect(page.getByTestId("create-action-submit")).toHaveCount(0);

    // No write controls anywhere.
    await expect(page.getByTestId("evidence-form")).toHaveCount(0);
    await expect(page.getByTestId("action-transitions")).toHaveCount(0);
    await expect(page.getByTestId("effectiveness-submit")).toHaveCount(0);

    await noHorizontalScroll(page);
  });

  test("/actions: evidence is restricted, never shown as absent", async ({ page }) => {
    await page.goto("/actions");
    const knownAction = page.locator(
      `[data-testid="action-card"][data-action-title="${fixtures.auroraActionTitle}"]`,
    );
    await expect(knownAction).toHaveCount(1);
    await expect(knownAction.getByTestId("evidence-restricted")).toBeVisible();
    await expect(knownAction.getByText(fixtures.auroraEvidenceReference)).toHaveCount(0);
    await expect(knownAction.getByText(/nenhuma evidência registrada/i)).toHaveCount(0);
  });

  test("cockpit: evidence metric is 'indisponível', never a false zero or alert", async ({
    page,
  }) => {
    await page.goto("/cockpit");
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();

    const metric = page.getByTestId("metric-awaiting-evidence");
    await expect(metric).toHaveAttribute("data-state", "restricted");
    await expect(metric).toContainText("—");
    await expect(metric).toContainText(/indisponível para este perfil/i);
    await expect(page.getByText(/sem evidência anexada/i)).toHaveCount(0);

    await noHorizontalScroll(page);
  });
});
