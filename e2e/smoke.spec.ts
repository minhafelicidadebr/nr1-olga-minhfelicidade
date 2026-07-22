import { expect, test } from "@playwright/test";

test.describe("Smoke tests — landing page", () => {
  test("exibe o banner DEMO SINTÉTICA", async ({ page }) => {
    await page.goto("/");
    const banner = page
      .locator('[data-testid="stage-banner"]')
      .or(page.getByText("DEMO SINTÉTICA"));
    await expect(banner.first()).toBeVisible();
  });

  test("título principal está visível", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /inteligência viva/i })).toBeVisible();
  });

  test("link para /terms funciona", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /termos de uso/i })).toBeVisible();
    // Banner de documento preliminar
    await expect(page.getByText(/sujeito a revisão jurídica/i)).toBeVisible();
  });

  test("link para /privacy funciona", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /política de privacidade/i })).toBeVisible();
  });

  test("página de planos carrega e lista planos", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: /planos/i })).toBeVisible();
    await expect(page.getByText(/lista de espera/i).first()).toBeVisible();
  });

  test("página de login carrega", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page
        .getByRole("heading", { name: /entrar/i })
        .or(page.getByText(/login/i))
        .first(),
    ).toBeVisible();
  });
});

test.describe("Smoke tests — respondente", () => {
  test("token inválido mostra erro ou redireciona", async ({ page }) => {
    const response = await page.goto("/respond/invalid-token-12345");
    // Deve renderizar algo (não 500) — pode ser mensagem de erro
    expect(response?.status()).toBeLessThan(500);
  });
});
