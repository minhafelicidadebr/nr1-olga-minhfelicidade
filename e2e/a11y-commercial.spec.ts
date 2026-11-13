import { test, expect, waitForHydration } from "./fixtures";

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

test("instrument DOM distinguishes nominal labels from the synthetic rendered sample", async ({
  page,
}) => {
  await page.goto("/signup/sst");
  await waitForHydration(page);
  await page.getByLabel("Nome completo").fill("Pessoa Sintética");
  await page.getByLabel("E-mail corporativo").fill("synthetic@example.test");
  await page.getByLabel("Senha").fill("synthetic-password");
  await page.getByLabel("Confirmar").fill("synthetic-password");
  await page.getByRole("button", { name: /Continuar/ }).click();
  await page.getByLabel("Razão social").fill("Organização Sintética");
  await page.getByRole("button", { name: "Tecnologia", exact: true }).click();
  await page.getByRole("button", { name: /Continuar/ }).click();
  await expect(page.getByText("rótulo nominal").first()).toBeVisible();
  await expect(page.getByText(/amostra sintética de 16 itens/i).first()).toBeVisible();
  await expect(page.getByText(/não há manifesto registrado/i).first()).toBeVisible();
});
