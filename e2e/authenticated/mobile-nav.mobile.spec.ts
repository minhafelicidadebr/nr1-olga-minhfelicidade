import { expect, test, type Page } from "@playwright/test";

// Owner on a mobile viewport (Pixel 5): drawer navigation, form reachable and
// focusable, and no undue horizontal scroll on the key authenticated routes.

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe("owner mobile — navigation and layout", () => {
  test("drawer menu navigates to the action plan", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /status nr-1 hoje/i })).toBeVisible();

    // The desktop sidebar is hidden; use the mobile drawer.
    await page.getByRole("button", { name: /abrir menu de navegação/i }).click();
    await page.getByRole("link", { name: /plano de ação/i }).click();
    await expect(page.getByRole("heading", { name: /plano de ação governado/i })).toBeVisible();
  });

  test("create form is reachable and focusable on mobile", async ({ page }) => {
    await page.goto("/actions");
    const title = page.getByLabel("Título");
    await title.scrollIntoViewIfNeeded();
    await title.focus();
    await expect(title).toBeFocused();
  });

  test("no undue horizontal scroll on key routes", async ({ page }) => {
    for (const route of ["/dashboard", "/actions", "/cockpit", "/documents"]) {
      await page.goto(route);
      // Let layout settle.
      await page.waitForTimeout(300);
      expect(await horizontalOverflow(page), `horizontal overflow on ${route}`).toBeLessThanOrEqual(
        1,
      );
    }
  });
});
