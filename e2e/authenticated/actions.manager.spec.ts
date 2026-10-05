import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

let fixtures: {
  auroraActionTitle: string;
  auroraSecondActionTitle: string;
  auroraEvidenceReference: string;
};

test.beforeAll(() => {
  fixtures = JSON.parse(
    readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8"),
  ) as typeof fixtures;
});

// Manager (persona manager, role manager → action_write) is a writer: the
// create form is available, and evidence is readable (not "indisponível").

const title = `E2E Manager Ação ${Date.now()}`;
function futureDate(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
function card(page: Page, t: string) {
  return page.locator(`[data-testid="action-card"][data-action-title="${t}"]`);
}

test.describe("manager — writer capability", () => {
  test("can create a governed action and read evidence", async ({ page }) => {
    await page.goto("/actions");
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "writer",
    );

    const knownAction = card(page, fixtures.auroraActionTitle);
    const secondAuroraAction = card(page, fixtures.auroraSecondActionTitle);
    await expect(knownAction).toHaveCount(1);
    await expect(knownAction.getByTestId("action-status")).toContainText(/implementada/i);
    await expect(
      knownAction.getByTestId("evidence-list").getByText(fixtures.auroraEvidenceReference),
    ).toBeVisible();
    await expect(secondAuroraAction).toHaveCount(1);
    await expect(secondAuroraAction.getByTestId("action-status")).toContainText(/planejada/i);

    await page.getByLabel("Risco aprovado").selectOption({ index: 1 });
    await page.getByLabel("Título").fill(title);
    await page.getByLabel("Responsável").fill("Gestor E2E");
    await page.getByLabel("Prazo de implementação").fill(futureDate(10));
    await page.getByLabel("Recursos").fill("Recursos E2E");
    await page.getByLabel("Critério de eficácia").fill("Critério E2E");
    await page.getByLabel("Data da revisão de eficácia").fill(futureDate(30));
    await page.getByTestId("create-action-submit").click();

    const c = card(page, title);
    await expect(c).toBeVisible();
    await expect(c).toHaveAttribute("data-action-status", "planned");
    // Writer: evidence form present; evidence list is not the restricted notice.
    await c.getByTestId("transition-in_progress").click();
    await expect(c.getByTestId("evidence-form")).toBeVisible();
    await expect(c.getByTestId("evidence-restricted")).toHaveCount(0);

    // Cockpit evidence metric is a trustworthy number for a writer.
    await page.goto("/cockpit");
    await expect(page.getByTestId("metric-awaiting-evidence")).toHaveAttribute(
      "data-state",
      "ready",
    );
  });
});
