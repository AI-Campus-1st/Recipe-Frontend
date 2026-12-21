import { setAuthSession, clearAuthSession, resetAuthSessionCache } from "@/lib/auth/session";
import { login } from "@/mocks/auth";
import { DEMO_ACCOUNT } from "@/mocks/db";

/** Starts every test signed in as the mock demo account (tests/setup.ts), like a logged-in user. */
export function signInAsDemo() {
  resetAuthSessionCache();
  const session = login({ username: DEMO_ACCOUNT.username, password: DEMO_ACCOUNT.password });
  setAuthSession(session);
  return session;
}

/** For guest scenarios. */
export function signOutForTest() {
  clearAuthSession();
}
