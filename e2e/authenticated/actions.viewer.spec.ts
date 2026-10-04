import { expect, test, type Page } from "@playwright/test";

// Viewer (persona viewer, role viewer → NO action_write) must have a
// consistent read-only experience: actions/states/deadlines visible, evidence
// "indisponível para este perfil", and no write controls. Runs on desktop AND
// mobile (project config), so it also guards against horizontal scroll.

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page must not scroll horizontally").toBeLessThanOrEqual(1);
}

test.describe("viewer — read-only, evidence restricted", () => {
  test("sees actions and states but no write controls; evidence is restricted", async ({
    page,
  }) => {
    await page.goto("/actions");
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();

    // Read-only: the create form is gated as a confirmed denial (viewer).
    await expect(page.getByTestId("new-action-section")).toHaveAttribute(
      "data-create-capability",
      "viewer",
    );
    await expect(page.getByTestId("create-readonly")).toBeVisible();
    await expect(page.getByTestId("create-action-submit")).toHaveCount(0);

    // No write controls anywhere on the page.
    await expect(page.getByTestId("evidence-form")).toHaveCount(0);
    await expect(page.getByTestId("action-transitions")).toHaveCount(0);
    await expect(page.getByTestId("effectiveness-submit")).toHaveCount(0);

    await noHorizontalScroll(page);
  });

  test("cockpit shows actions but evidence metric is 'indisponível', never a false zero", async ({
    page,
  }) => {
    await page.goto("/cockpit");
    await expect(page.getByRole("heading", { name: /cockpit operacional/i })).toBeVisible();

    const metric = page.getByTestId("metric-awaiting-evidence");
    // Restricted — never "ready" (which would imply a trustworthy count).
    await expect(metric).toHaveAttribute("data-state", "restricted");
    await expect(metric).toContainText("—");
    await expect(metric).toContainText(/indisponível para este perfil/i);
    // No "sem evidência" attention alert for a viewer.
    await expect(page.getByText(/sem evidência anexada/i)).toHaveCount(0);

    await noHorizontalScroll(page);
  });
});
