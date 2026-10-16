import { test as base, expect, type APIRequestContext } from "@playwright/test";
import {
  assertCommercialE2EEnvironment,
  assertSafeRuntimeRequest,
} from "../scripts/check-e2e-network-safety.mjs";

if (process.env.COMMERCIAL_E2E === "1") {
  assertCommercialE2EEnvironment(process.env);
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
