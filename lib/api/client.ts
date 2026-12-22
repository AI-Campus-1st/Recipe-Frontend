import { AUTH_API_PATHS, AUTH_REFRESH_LEEWAY_SECONDS } from "@/lib/auth/constants";
import { markSessionExpired } from "@/lib/auth/prompts";
import { clearAuthSession, getAuthSession, setAuthSession } from "@/lib/auth/session";
import type { ApiErrorBody, ApiErrorCode, AuthSession } from "./contracts";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "network_error";
  readonly fieldErrors: Record<string, string>;
  readonly details: unknown;

  constructor(status: number, body: Omit<Partial<ApiErrorBody>, "code"> & { code: ApiError["code"] }) {
    super(body.message ?? "요청을 처리하지 못했습니다.");
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.fieldErrors = body.fieldErrors ?? {};
    this.details = body.details;
  }
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

interface RequestOptions {
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
}

/** Auth endpoints that are called without a session: no Bearer header, no refresh-and-retry. */
const ANONYMOUS_PATHS: readonly string[] = [AUTH_API_PATHS.signup, AUTH_API_PATHS.login, AUTH_API_PATHS.refresh];

function authHeaders(withAuth: boolean): Record<string, string> {
  const session = withAuth ? getAuthSession() : null;
  return session ? { Authorization: `Bearer ${session.accessToken}` } : {};
}

function fallbackCode(status: number): ApiErrorCode {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 422 || status === 400) return "validation_error";
  return "server_error";
}

async function send<T>(path: string, { method = "GET", body, signal }: RequestOptions, withAuth: boolean): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...authHeaders(withAuth),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, { code: "network_error", message: "네트워크에 연결할 수 없습니다." });
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!response.ok) {
    const errorBody = (data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(response.status, {
      code: errorBody.code ?? fallbackCode(response.status),
      message: errorBody.message ?? defaultMessage(response.status),
      fieldErrors: errorBody.fieldErrors,
      details: errorBody.details,
    });
  }

  return data as T;
}

let refreshInFlight: Promise<boolean> | null = null;

/** Exchanges the refresh token for a new session. Concurrent callers share one request. */
export function refreshAuthSession(): Promise<boolean> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function doRefresh(): Promise<boolean> {
  const current = getAuthSession();
  if (!current) return false;
  try {
    const next = await send<AuthSession>(AUTH_API_PATHS.refresh, { method: "POST", body: { refreshToken: current.refreshToken } }, false);
    setAuthSession(next);
    return true;
  } catch (error) {
    // A rejected refresh token ends the session; a network or server failure keeps it for a later retry.
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      clearAuthSession();
      markSessionExpired();
    }
    return false;
  }
}

function isExpiring(session: AuthSession): boolean {
  return session.expiresAt - AUTH_REFRESH_LEEWAY_SECONDS <= Date.now() / 1000;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const withAuth = !ANONYMOUS_PATHS.includes(path);
  if (!withAuth) return send<T>(path, options, false);

  const before = getAuthSession();
  if (before && isExpiring(before)) await refreshAuthSession();
  const tokenUsed = getAuthSession()?.accessToken;
  try {
    return await send<T>(path, options, true);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !tokenUsed) throw error;
    // The token was rejected: reuse a session another request already renewed, otherwise renew it once.
    const current = getAuthSession();
    if (!current || (current.accessToken === tokenUsed && !(await refreshAuthSession()))) throw error;
    return send<T>(path, options, true);
  }
}

function defaultMessage(status: number): string {
  if (status === 401 || status === 403) return "로그인이 필요합니다.";
  if (status >= 500) return "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
  return "요청을 처리하지 못했습니다.";
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "알 수 없는 오류가 발생했습니다.";
}
