import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { API_BASE_URL, apiRequest, ApiError } from "@/lib/api/client";
import type { AuthSession } from "@/lib/api/contracts";
import { AUTH_STORAGE_KEY } from "@/lib/auth/constants";
import { clearAuthSession, getAuthSession, resetAuthSessionCache, setAuthSession } from "@/lib/auth/session";
import { server } from "@/mocks/server";
import { signInAsDemo } from "../auth-helpers";

const nowSeconds = () => Math.floor(Date.now() / 1000);
const session = (overrides: Partial<AuthSession> = {}): AuthSession => ({
  accessToken: "access-1",
  refreshToken: "refresh-1",
  expiresAt: nowSeconds() + 3600,
  user: { id: "u-1", username: "cook_kim" },
  ...overrides,
});

/** Records the Authorization header of `/units` calls; `/auth/refresh` issues `access-2`. */
function mockBackend(onUnits: (authorization: string | null) => Response | undefined, onRefresh?: () => Response) {
  const calls = { units: [] as Array<string | null>, refresh: 0 };
  server.use(
    http.get(`${API_BASE_URL}/units`, ({ request }) => {
      const authorization = request.headers.get("authorization");
      calls.units.push(authorization);
      return onUnits(authorization) ?? HttpResponse.json([]);
    }),
    http.post(`${API_BASE_URL}/auth/refresh`, () => {
      calls.refresh += 1;
      return onRefresh?.() ?? HttpResponse.json(session({ accessToken: "access-2", refreshToken: "refresh-2" }));
    }),
  );
  return calls;
}

const unauthorized = () => HttpResponse.json({ code: "unauthorized", message: "로그인이 필요합니다." }, { status: 401 });

describe("auth session store", () => {
  beforeEach(() => clearAuthSession());

  it("persists to localStorage and restores after a cache reset", () => {
    setAuthSession(session());
    expect(JSON.parse(window.localStorage.getItem(AUTH_STORAGE_KEY) ?? "null").accessToken).toBe("access-1");
    resetAuthSessionCache();
    expect(getAuthSession()?.user.username).toBe("cook_kim");
  });

  it("ignores malformed stored values", () => {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ accessToken: 1 }));
    resetAuthSessionCache();
    expect(getAuthSession()).toBeNull();
  });
});

describe("apiRequest authentication", () => {
  beforeEach(() => clearAuthSession());

  it("sends no Authorization header as a guest", async () => {
    const calls = mockBackend(() => undefined);
    await apiRequest("/units");
    expect(calls.units).toEqual([null]);
  });

  it("sends the Bearer token", async () => {
    setAuthSession(session());
    const calls = mockBackend(() => undefined);
    await apiRequest("/units");
    expect(calls.units).toEqual(["Bearer access-1"]);
  });

  it("refreshes an access token that is about to expire before the request", async () => {
    setAuthSession(session({ expiresAt: nowSeconds() + 5 }));
    const calls = mockBackend(() => undefined);
    await apiRequest("/units");
    expect(calls.refresh).toBe(1);
    expect(calls.units).toEqual(["Bearer access-2"]);
    expect(getAuthSession()?.refreshToken).toBe("refresh-2");
  });

  it("on 401 refreshes once and retries the request", async () => {
    setAuthSession(session());
    const calls = mockBackend((authorization) => (authorization === "Bearer access-1" ? unauthorized() : undefined));
    await apiRequest("/units");
    expect(calls.refresh).toBe(1);
    expect(calls.units).toEqual(["Bearer access-1", "Bearer access-2"]);
  });

  it("shares one refresh between concurrent 401s", async () => {
    setAuthSession(session());
    const calls = mockBackend((authorization) => (authorization === "Bearer access-1" ? unauthorized() : undefined));
    await Promise.all([apiRequest("/units"), apiRequest("/units"), apiRequest("/units")]);
    expect(calls.refresh).toBe(1);
  });

  it("ends the session and rethrows when the refresh token is rejected", async () => {
    setAuthSession(session());
    mockBackend(
      () => unauthorized(),
      () => HttpResponse.json({ code: "invalid_credentials", message: "x" }, { status: 401 }),
    );
    await expect(apiRequest("/units")).rejects.toMatchObject({ status: 401 });
    expect(getAuthSession()).toBeNull();
  });

  it("keeps the session when the refresh fails with a server error", async () => {
    setAuthSession(session());
    mockBackend(
      () => unauthorized(),
      () => HttpResponse.json({ code: "server_error", message: "x" }, { status: 502 }),
    );
    await expect(apiRequest("/units")).rejects.toBeInstanceOf(ApiError);
    expect(getAuthSession()?.refreshToken).toBe("refresh-1");
  });

  it("does not refresh for a guest 401 or for login failures", async () => {
    const calls = mockBackend(() => unauthorized());
    await expect(apiRequest("/units")).rejects.toMatchObject({ code: "unauthorized" });
    expect(calls.refresh).toBe(0);

    signInAsDemo();
    await expect(apiRequest("/auth/login", { method: "POST", body: { username: "demo_cook", password: "wrong-pass" } })).rejects.toMatchObject({
      code: "invalid_credentials",
    });
    expect(calls.refresh).toBe(0);
  });
});
