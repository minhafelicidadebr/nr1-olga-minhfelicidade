import { expect, test, type Page } from "@playwright/test";

// Viewer (persona viewer, role viewer → NO action_write) must have a
// consistent read-only experience. The /actions route is persona-gated to
// sst/manager, so a viewer is redirected to /dashboard (no write surface at
// all). Read-only action data + evidence restriction are verified on /cockpit,
// which the viewer persona can access. Runs on desktop AND mobile (project
// config), so it also guards against horizontal scroll.

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page must not scroll horizontally").toBeLessThanOrEqual(1);
}

test.describe("viewer — read-only, evidence restricted", () => {
  test("the action plan is not reachable (persona-gated) → redirected to dashboard", async ({
    page,
  }) => {
    await page.goto("/actions");
    // Persona guard redirects viewers away from the write surface.
    await page.waitForURL("**/dashboard", { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /status nr-1 hoje/i })).toBeVisible();
    // The nav never offers the action plan to a viewer.
    await expect(page.getByRole("link", { name: /plano de ação/i })).toHaveCount(0);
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

  test("cockpit action panel is readable (status visible, no write controls)", async ({ page }) => {
    await page.goto("/cockpit");
    await expect(page.getByRole("heading", { name: /plano de ação e evidência/i })).toBeVisible();
    // The cockpit never renders action write controls (those live only on the
    // persona-gated /actions page, which the viewer cannot reach).
    await expect(page.getByTestId("evidence-form")).toHaveCount(0);
    await expect(page.getByTestId("action-transitions")).toHaveCount(0);
    await noHorizontalScroll(page);
  });
});
