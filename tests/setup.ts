import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { useMemo, useSyncExternalStore } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { closeLoginSheet, dismissSessionExpired } from "@/lib/auth/prompts";
import { resetDb } from "@/mocks/db";
import { server } from "@/mocks/server";
import { signInAsDemo, signOutForTest } from "./auth-helpers";
import { locationMock, routerMock, subscribeLocation } from "./router-mock";

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => useSyncExternalStore(subscribeLocation, () => locationMock.pathname, () => locationMock.pathname),
  useSearchParams: () => {
    const search = useSyncExternalStore(subscribeLocation, () => locationMock.search, () => locationMock.search);
    return useMemo(() => new URLSearchParams(search), [search]);
  },
}));

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
// Screens are tested as a signed-in user unless a test calls `signOutForTest()`.
beforeEach(() => {
  signInAsDemo();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetDb();
  signOutForTest();
  window.sessionStorage.clear();
  dismissSessionExpired();
  closeLoginSheet();
  // Drops the implementations `followNavigation()` may have set.
  Object.values(routerMock).forEach((fn) => fn.mockReset());
  locationMock.pathname = "/";
  locationMock.search = "";
});
afterAll(() => server.close());
