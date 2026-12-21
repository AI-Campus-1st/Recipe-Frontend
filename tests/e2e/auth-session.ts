import type { Page } from "@playwright/test";
import { AUTH_STORAGE_KEY } from "@/lib/auth/constants";

/** Far-future expiry (Unix seconds) so a seeded session never needs a refresh. */
const FAR_FUTURE = 9_999_999_999;

/**
 * Seeds a signed-in session (mock demo account) before the first page load of a test, once.
 * The marker keeps later reloads and logouts in the same test from re-seeding it.
 */
export async function startSignedIn(page: Page, { expiresAt = FAR_FUTURE }: { expiresAt?: number } = {}) {
  await page.addInitScript(
    ([key, expiry]) => {
      if (window.sessionStorage.getItem("e2e.session-seeded")) return;
      window.sessionStorage.setItem("e2e.session-seeded", "1");
      window.localStorage.setItem(
        key,
        JSON.stringify({
          accessToken: `mock-access.u-demo.${expiry}`,
          refreshToken: "mock-refresh.u-demo.seed",
          expiresAt: expiry,
          user: { id: "u-demo", username: "demo_cook" },
        }),
      );
    },
    [AUTH_STORAGE_KEY, expiresAt] as const,
  );
}
