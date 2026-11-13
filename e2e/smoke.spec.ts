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

  test("mantém as fontes da marca e a tipografia declarada", async ({ page }) => {
    await page.goto("/");
    // Links of the root route, as on origin/main. The network guard answers both font
    // hosts with an empty stub, so the stack below comes from the declared tokens.
    for (const origin of ["https://fonts.googleapis.com", "https://fonts.gstatic.com"]) {
      await expect(page.locator(`link[rel="preconnect"][href="${origin}"]`)).toHaveCount(1);
    }
    await expect(
      page.locator('link[rel="stylesheet"][href^="https://fonts.googleapis.com/css2"]'),
    ).toHaveAttribute("href", /family=Fraunces[^"]*&family=Inter/);
    const stacks = await page.evaluate(() => ({
      heading: getComputedStyle(document.querySelector("h1")!).fontFamily,
      body: getComputedStyle(document.body).fontFamily,
    }));
    expect(stacks.heading).toMatch(/^"?Fraunces/);
    expect(stacks.body).toMatch(/^"?Inter/);
  });

  test("links institucionais funcionam", async ({ page }) => {
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /termos de uso/i })).toBeVisible();
    await expect(page.getByText(/sujeito a revisão jurídica/i)).toBeVisible();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /política de privacidade/i })).toBeVisible();
  });

  test("a home leva quem já tem conta até o login", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("navigation", { name: "Navegação principal" });
    const footer = page.getByRole("navigation", { name: "Links institucionais" });
    // The header link is visible at every viewport of the run (1280, 768 and 390 px).
    await expect(header.getByRole("link", { name: "Entrar", exact: true })).toBeVisible();
    await expect(header.getByRole("link", { name: "Entrar", exact: true })).toHaveAttribute(
      "href",
      "/login",
    );
    await expect(footer.getByRole("link", { name: "Entrar", exact: true })).toHaveAttribute(
      "href",
      "/login",
    );
    await header.getByRole("link", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /acessar plataforma/i })).toBeVisible();
  });

  test("a home chega a /como-funciona em tela de celular", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    // The header item is hidden below the sm breakpoint; the footer link carries the route.
    await expect(
      page
        .getByRole("navigation", { name: "Navegação principal" })
        .getByRole("link", { name: "Como funciona", exact: true }),
    ).toBeHidden();
    const link = page
      .getByRole("navigation", { name: "Links institucionais" })
      .getByRole("link", { name: "Como funciona", exact: true });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
    await expect(link).toHaveAttribute("href", "/como-funciona");
    await link.click();
    await expect(page).toHaveURL(/\/como-funciona$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("a página de serviços também oferece o acesso", async ({ page }) => {
    await page.goto("/services");
    const entrar = (navigation: string) =>
      page.getByRole("navigation", { name: navigation }).getByRole("link", {
        name: "Entrar",
        exact: true,
      });
    // The footer link is the way in at every viewport.
    await entrar("Links institucionais").scrollIntoViewIfNeeded();
    await expect(entrar("Links institucionais")).toBeVisible();
    await expect(entrar("Links institucionais")).toHaveAttribute("href", "/login");
    // The header link is hidden below sm so the 390x844 first-fold contract keeps its margin;
    // display:none also keeps it out of the accessibility tree and the tab order.
    if ((page.viewportSize()?.width ?? 0) >= 640) {
      await expect(entrar("Navegação principal")).toBeVisible();
      await expect(entrar("Navegação principal")).toHaveAttribute("href", "/login");
    } else {
      await expect(entrar("Navegação principal")).toHaveCount(0);
    }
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
    await expect(page.getByRole("heading", { name: /acessar plataforma/i })).toBeVisible();
  });
});

test.describe("Smoke tests — respondente", () => {
  test("token inválido mostra erro ou redireciona sem 5xx", async ({ page }) => {
    const response = await page.goto("/respond/invalid-token-12345");
    expect(response?.status()).toBeLessThan(500);
  });
});
