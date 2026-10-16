import { test as base, expect } from "@playwright/test";

function isLoopback(url: URL): boolean {
  return ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
}

export const test = base.extend<{ networkGuard: void }>({
  networkGuard: [
    async ({ page }, use) => {
      const violations: string[] = [];
      await page.route("**/*", async (route) => {
        const requestUrl = new URL(route.request().url());
        if (
          isLoopback(requestUrl) ||
          requestUrl.protocol === "data:" ||
          requestUrl.protocol === "blob:"
        ) {
          await route.continue();
          return;
        }
        violations.push(requestUrl.origin);
        await route.abort();
      });
      await use();
      expect(violations, `external network requests observed: ${violations.join(", ")}`).toEqual(
        [],
      );
    },
    { auto: true },
  ],
});

export { expect };
