import { test as base, expect, type APIRequestContext } from "@playwright/test";
import {
  assertCommercialE2EEnvironment,
  assertSafeRuntimeRequest,
} from "../scripts/check-e2e-network-safety.mjs";

if (process.env.COMMERCIAL_E2E === "1") {
  assertCommercialE2EEnvironment(process.env);
}

// Web-font hosts linked from the root route (src/routes/__root.tsx), exactly as on
// origin/main. The browser never reaches them from E2E: the request is fulfilled
// here with an empty body, so nothing leaves the machine and no violation is
// recorded. Every other external host is still aborted and fails the test. Preconnect
// hints are not routable requests; the commercial Playwright config blocks name
// resolution for every non-loopback host at the browser level instead.
const STUBBED_FONT_HOSTS = new Map([
  ["fonts.googleapis.com", "text/css; charset=utf-8"],
  ["fonts.gstatic.com", "font/woff2"],
]);

function fontStubContentType(requestUrl: string): string | undefined {
  try {
    const url = new URL(requestUrl);
    return url.protocol === "https:" ? STUBBED_FONT_HOSTS.get(url.hostname) : undefined;
  } catch {
    return undefined;
  }
}

export const test = base.extend<{ networkGuard: void; request: APIRequestContext }>({
  request: async ({ playwright, baseURL }, fixture) => {
    const context = await playwright.request.newContext({
      baseURL: baseURL ?? "http://127.0.0.1:4173",
    });
    const guarded = new Proxy(context, {
      get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          const requestInput = args[0];
          if (requestInput !== undefined) {
            const requestUrl =
              typeof requestInput === "string"
                ? new URL(requestInput, baseURL ?? "http://127.0.0.1:4173").href
                : requestInput instanceof URL
                  ? requestInput.href
                  : String(requestInput);
            assertSafeRuntimeRequest(requestUrl);
          }
          return value.apply(target, args);
        };
      },
    }) as APIRequestContext;
    await fixture(guarded);
    await context.dispose();
  },
  networkGuard: [
    async ({ page }, use) => {
      const violations: string[] = [];
      await page.route("**/*", async (route) => {
        const requestUrl = route.request().url();
        const fontContentType = fontStubContentType(requestUrl);
        if (fontContentType) {
          await route.fulfill({ status: 200, contentType: fontContentType, body: "" });
          return;
        }
        try {
          assertSafeRuntimeRequest(requestUrl);
          await route.continue();
        } catch {
          violations.push(new URL(requestUrl).origin);
          await route.abort();
        }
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
