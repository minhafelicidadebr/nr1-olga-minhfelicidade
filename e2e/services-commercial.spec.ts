import type { Page } from "@playwright/test";
import { findClaimViolations } from "../scripts/commercial-claims-rules.mjs";
import { test, expect, waitForHydration } from "./fixtures";

// Public surfaces swept for prohibited claims: rendered text (including collapsed
// disclosures), attributes read by assistive technology, and head metadata. The same
// rules run statically over the sources in scripts/check-public-commercial-claims.mjs.
const PUBLIC_ROUTES = [
  "/",
  "/services",
  "/pricing",
  "/como-funciona",
  "/privacy",
  "/terms",
  "/login",
  "/signup",
  "/signup/collaborator",
  "/signup/manager",
  "/signup/sst",
];

async function collectPublicSurface(page: Page): Promise<string> {
  return page.evaluate(() => {
    const skipped = /^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/;
    const metadataKeys =
      /^(?:description|keywords|og:title|og:description|twitter:title|twitter:description)$/;
    // " . " separates blocks so one element's "Sem ..." never shields the next
    // element's claim; inline markup ("<strong>garante</strong>") stays one sentence.
    const chunks: string[] = [document.title];
    for (const meta of Array.from(document.querySelectorAll("meta[name], meta[property]"))) {
      const key = (meta.getAttribute("name") ?? meta.getAttribute("property") ?? "").toLowerCase();
      if (metadataKeys.test(key)) chunks.push(" . ", meta.getAttribute("content") ?? "", " . ");
    }
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        chunks.push(node.nodeValue ?? "");
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const element = node as Element;
      if (skipped.test(element.tagName)) return;
      const display = getComputedStyle(element).display;
      const block = !display.startsWith("inline") && display !== "contents";
      if (block) chunks.push(" . ");
      for (const attribute of ["alt", "aria-label", "title", "placeholder"]) {
        const value = element.getAttribute(attribute);
        if (value) chunks.push(" . ", value, " . ");
      }
      element.childNodes.forEach(walk);
      if (block) chunks.push(" . ");
    };
    walk(document.body);
    return chunks.join(" ");
  });
}

const VIEWPORT_CONTRACT = [
  "services-hero-problem",
  "services-hero-a1",
  "services-hero-receipt",
  "services-hero-reference",
  "services-hero-limit",
  "services-availability",
  "services-gates-summary",
  "services-hero-data-boundary",
  "services-hero-cta",
];

// The loopback E2E answers the web-font hosts with an empty stub (e2e/fixtures.ts), so the page
// is drawn with the operating system's fallback fonts: Segoe UI and Georgia on Windows, DejaVu
// Sans and Liberation Serif on Linux. They wrap the text differently (at 390 px the same
// /services page ends 82 px lower on Linux), so the first-viewport geometry is measured with a
// metric-compatible stack instead. Liberation Sans, installed by `playwright install
// --with-deps`, has Arial's advance widths and vertical metrics, which makes the boxes identical
// on Windows and Linux. The declared brand fonts remain covered by the typography test in
// smoke.spec.ts, which does not use this override.
const METRIC_COMPATIBLE_FONTS =
  '* { font-family: Arial, "Liberation Sans", Helvetica, sans-serif !important; }';

async function forceMetricCompatibleFonts(page: Page): Promise<void> {
  await page.addStyleTag({ content: METRIC_COMPATIBLE_FONTS });
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Two frames: the override is applied and laid out before any box is read.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

test.describe("services commercial journey", () => {
  test("redirects pricing with only valid campaign parameters", async ({ request }) => {
    const response = await request.get(
      "/pricing?utm_source=partner&utm_campaign=journey&plan=trial&token=secret",
      { maxRedirects: 0 },
    );
    expect(response.status()).toBe(308);
    const location = response.headers().location;
    expect(location).toBe("/services?utm_source=partner&utm_campaign=journey#investimento");
  });

  test("pricing never exposes the legacy SaaS proposal", async ({ page }) => {
    await page.goto("/pricing?plan=profissional");
    await expect(page).toHaveURL(/\/services(?:\?.*)?#investimento$/);
    await expect(
      page.getByText(/Trial|Essencial|Enterprise|preço mensal|billing|\/mês/i),
    ).toHaveCount(0);
  });

  test("first viewport communicates the required decision facts", async ({ page }) => {
    await page.goto("/services");
    await forceMetricCompatibleFonts(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    const viewportHeight = page.viewportSize()?.height ?? 900;
    for (const id of VIEWPORT_CONTRACT) {
      const locator = page.locator(`#${id}`);
      await expect(locator).toBeVisible();
      const box = await locator.boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, id).toBeLessThanOrEqual(viewportHeight);
    }
    await expect(page.locator("#services-hero-a1")).toContainText(/A1|Compreender|recomendado/i);
    await expect(page.locator("#services-hero-receipt")).toContainText(
      "Mapa executivo de prontidão e lacunas",
    );
    await expect(page.locator("#services-hero-receipt").locator("..")).toContainText(/2–4 semanas/);
    await expect(page.locator("#services-hero-reference")).toContainText(
      /A partir de R\$\s*9\.900/,
    );
    await expect(page.locator("#services-hero-limit")).toContainText("200");
    await expect(page.locator("#services-availability")).toContainText(/Registre interesse/);
    await expect(page.locator("#services-gates-summary")).toContainText(/B1–B4|gates/i);
    await expect(page.locator("#services-hero-data-boundary")).toContainText(
      /dados sintéticos|dados reais de trabalhadores/i,
    );
    await expect(page.locator("#services-hero-cta")).toHaveAttribute("href", "#contato");
  });

  test("renders the comparison, investment sums, gated phases and accessible contact form", async ({
    page,
  }) => {
    await page.goto("/services");
    await expect(page.getByRole("heading", { name: /Uma visão para escolher/ })).toBeVisible();
    await expect(page.getByText("A partir de R$ 29.800")).toBeVisible();
    await expect(page.getByText("A partir de R$ 37.700")).toBeVisible();
    for (const code of ["B1", "B2", "B3", "B4"]) {
      const card = page.locator(`[data-service-code="${code}"]`);
      await expect(card).toBeVisible();
      await expect(card).toContainText(/gates|condicionad/i);
      await expect(card).toContainText(/dados sintéticos|não inserir dados reais/i);
      await expect(card).not.toContainText(
        /R\$\s*\d|Sob proposta|A partir de|\d+\s*[–-]\s*\d+\s*(?:semanas?|meses?)/i,
      );
      await expect(card.locator("a,button")).toHaveCount(0);
    }
    await expect(page.getByLabel("E-mail de trabalho *")).toBeVisible();
    await expect(page.getByLabel("Organização")).toBeVisible();
    await expect(page.getByLabel("Nº de colaboradores")).toBeVisible();
    await expect(page.getByLabel(/Consinto com o uso/)).toBeVisible();
  });

  test("submits only a synthetic lead to the loopback backend", async ({ page }) => {
    await page.goto("/services#contato");
    await waitForHydration(page, "#contato form");
    await page.getByLabel("E-mail de trabalho *").fill("synthetic-buyer@example.test");
    await page.getByLabel("Organização").fill("Organização sintética");
    await page.getByLabel("Nº de colaboradores").fill("200");
    await page.getByLabel("Setor").fill("Tecnologia");
    await page.getByLabel(/Consinto com o uso/).check();
    const leadResponse = page.waitForResponse((response) =>
      response.url().includes("/rest/v1/rpc/submit_lead"),
    );
    await page.getByRole("button", { name: /Solicitar contato/ }).click();
    const response = await leadResponse;
    expect(response.status()).toBe(200);
    await expect(page.locator('#contato [role="status"]')).toContainText(/Recebemos seu interesse/);
  });

  test("retires the public chat endpoint", async ({ request }) => {
    for (const method of ["get", "post"] as const) {
      const response = await request[method]("/api/public/estrategia-chat");
      expect(response.status()).toBe(410);
    }
  });

  test("publishes canonical metadata and sitemap without pricing", async ({ page, request }) => {
    await page.goto("/services");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://nr1-ia.lovable.app/services",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      "https://nr1-ia.lovable.app/services",
    );
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const xml = await sitemap.text();
    expect(xml).toContain("https://nr1-ia.lovable.app/services");
    expect(xml).not.toContain("/pricing");
  });

  test("public DOM and metadata contain no prohibited claims", async ({ page }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      const surface = await collectPublicSurface(page);
      expect(surface.length, `${route}: superfície vazia`).toBeGreaterThan(200);
      expect(surface, `${route}: título ausente da varredura`).toContain(await page.title());
      const violations = findClaimViolations(surface);
      expect(violations, `${route}: ${violations.join("; ")}`).toEqual([]);
    }
  });

  test("the claims sweep sees injected text, inline markup and metadata", async ({ page }) => {
    await page.goto("/services");
    await page.evaluate(() => {
      const paragraph = document.createElement("p");
      paragraph.innerHTML = "Nossa plataforma <strong>garante</strong> conformidade total.";
      document.body.appendChild(paragraph);
      const meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      meta.setAttribute("content", "Fique pronto para auditoria sem esforço");
      document.head.appendChild(meta);
    });
    const violations = findClaimViolations(await collectPublicSurface(page));
    expect(violations.some((entry) => entry.startsWith("promessa de conformidade"))).toBe(true);
    expect(violations.some((entry) => entry.startsWith("promessa de auditoria"))).toBe(true);
  });

  test("anonymous public pages never reach the authenticated assistant", async ({ page }) => {
    const reached: string[] = [];
    page.on("request", (request) => {
      if (/\/_serverFn|estrategia/i.test(new URL(request.url()).pathname)) {
        reached.push(request.url());
      }
    });
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      await expect(page.getByLabel(/Abrir Sra\. EstratégIA/)).toHaveCount(0);
      await expect(page.getByLabel(/Pergunta à Sra\. EstratégIA/)).toHaveCount(0);
    }
    expect(reached, `requisições do assistente: ${reached.join(", ")}`).toEqual([]);
  });
});
