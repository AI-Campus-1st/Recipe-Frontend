import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { closeLoginSheet, dismissSessionExpired } from "@/lib/auth/prompts";
import { resetDb } from "@/mocks/db";
import { server } from "@/mocks/server";
import { signInAsDemo, signOutForTest } from "./auth-helpers";
import { locationMock, routerMock } from "./router-mock";

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => locationMock.pathname,
  useSearchParams: () => new URLSearchParams(locationMock.search),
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
  locationMock.pathname = "/";
  locationMock.search = "";
});
afterAll(() => server.close());
