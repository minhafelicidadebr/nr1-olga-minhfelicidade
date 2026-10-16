import { test, expect } from "./fixtures";

test("supports keyboard focus and native disclosures on services", async ({ page }) => {
  await page.goto("/services");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await page.getByRole("button", { name: /Solicitar contato/ }).focus();
  await expect(page.locator(":focus")).toBeVisible();
  const disclosure = page.locator("details").first();
  await disclosure.locator("summary").press("Enter");
  await expect(disclosure).toHaveAttribute("open", "");
});
