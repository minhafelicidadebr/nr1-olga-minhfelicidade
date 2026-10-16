import { expect, test } from "./fixtures";

test.describe("Smoke tests — landing page", () => {
  test("exibe a fronteira DEMO SINTÉTICA", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("DEMO SINTÉTICA")).toBeVisible();
    await expect(page.getByRole("status")).toContainText(/dados sintéticos/i);
  });

  test("título principal está visível", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /decisões de prontidão/i })).toBeVisible();
  });

  test("links institucionais funcionam", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /termos de uso/i })).toBeVisible();
    await expect(page.getByText(/sujeito a revisão jurídica/i)).toBeVisible();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /política de privacidade/i })).toBeVisible();
  });

  test("pricing é compatibilidade e não uma segunda proposta", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page).toHaveURL(/\/services(?:\?.*)?#investimento$/);
    await expect(
      page.getByText(/Trial|Essencial|Enterprise|preço mensal|billing|\/mês/i),
    ).toHaveCount(0);
  });

  test("página de login carrega", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page
        .getByRole("heading", { name: /Acessar plataforma|Entrar/i })
        .or(page.getByText(/login/i))
        .first(),
    ).toBeVisible();
  });
});

test.describe("Smoke tests — respondente", () => {
  test("token inválido mostra erro ou redireciona sem 5xx", async ({ page }) => {
    const response = await page.goto("/respond/invalid-token-12345");
    expect(response?.status()).toBeLessThan(500);
  });
});
