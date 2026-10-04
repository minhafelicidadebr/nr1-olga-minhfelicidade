import { expect, test, type Page } from "@playwright/test";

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
    // If any action card is present, its evidence block is the restricted
    // notice — not "Nenhuma evidência registrada".
    const cards = page.getByTestId("action-card");
    const count = await cards.count();
    if (count > 0) {
      await expect(cards.first().getByTestId("evidence-restricted")).toBeVisible();
      await expect(cards.first().getByText(/nenhuma evidência registrada/i)).toHaveCount(0);
    }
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
