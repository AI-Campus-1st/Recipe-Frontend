import { vi } from "vitest";

/** Shared `next/navigation` router mock (wired up in tests/setup.ts). */
export const routerMock = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() };

/** Current location seen by `usePathname` / `useSearchParams`; tests set it, tests/setup.ts resets it. */
export const locationMock = { pathname: "/", search: "" };

const listeners = new Set<() => void>();
export const subscribeLocation = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const notifyLocation = () => listeners.forEach((listener) => listener());

/**
 * Makes `push` and `replace` move `locationMock` and re-render the screens that read it, like the real router does.
 * Opt-in (tests/setup.ts clears it after each test): screens that keep state in the URL need it, the others only assert the calls.
 */
export function followNavigation() {
  const go = (href: string) => {
    const url = new URL(href, "http://localhost");
    locationMock.pathname = url.pathname;
    locationMock.search = url.search;
    notifyLocation();
  };
  routerMock.push.mockImplementation(go);
  routerMock.replace.mockImplementation(go);
}
