import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Owner A (Aurora) must never see Horizonte data in any surface, including the
// cycle choices that drive generated documents. The Horizonte fixture action
// title and cycle id come from global-setup.
// Read lazily at run time (the file is produced by global-setup), never at
// collection time.
type Fixtures = {
  cycleAurora: string;
  cycleAuroraSecond: string;
  cycleHorizonte: string;
  auroraActionTitle: string;
  auroraSecondActionTitle: string;
  horizonteActionTitle: string;
};
let fixtures: Fixtures;
test.beforeAll(() => {
  fixtures = JSON.parse(readFileSync(resolve("e2e/.auth/fixtures.json"), "utf8")) as Fixtures;
});

test.describe("owner A — org/cycle isolation", () => {
  test("actions list never shows Horizonte's action", async ({ page }) => {
    await page.goto("/actions");
    // Prove Aurora data is permitted before checking foreign-data absence.
    await expect(page.getByText(fixtures.auroraActionTitle)).toHaveCount(1);
    await expect(page.getByText(fixtures.auroraSecondActionTitle)).toHaveCount(1);
    await expect(page.getByText(fixtures.horizonteActionTitle)).toHaveCount(0);
    await page.goto("/cockpit");
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();
    // The Aurora action is visible before proving Horizonte is absent.
    await expect(page.getByText(fixtures.auroraActionTitle)).toHaveCount(1);
    await expect(page.getByText(fixtures.auroraSecondActionTitle)).toHaveCount(1);
    await expect(page.getByText(fixtures.horizonteActionTitle)).toHaveCount(0);
  });

  test("documents cannot target another org's cycle (RLS-scoped selector)", async ({ page }) => {
    await page.goto("/documents");
    await expect(page.getByRole("heading", { name: /documentos auditáveis/i })).toBeVisible();
    // The cycle <select> is populated from RLS-scoped cycles. Horizonte's
    // fixture cycle id must not be among the options, so a generated document
    // can never incorporate another cycle's actions.
    const optionValues = await page
      .locator("header select option")
      .evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
    expect(optionValues).toContain(fixtures.cycleAurora);
    expect(optionValues).not.toContain(fixtures.cycleAuroraSecond);
    expect(optionValues).not.toContain(fixtures.cycleHorizonte);
  });
});
