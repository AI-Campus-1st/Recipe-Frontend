import type { AuthCredentials, AuthSession, AuthUser } from "@/lib/api/contracts";
import { AUTH_RULES } from "@/lib/auth/constants";
import { getDb, nextId, persist, type DbAccount } from "./db";
import { MockHttpError } from "./service";

/** Mock of the account endpoints (`API_SPEC.md` §11). Tokens are stateless strings: `mock-access.<userId>.<expiresAt>`. */

export const MOCK_ACCESS_TTL_SECONDS = 3600;
const ACCESS_PREFIX = "mock-access";
const REFRESH_PREFIX = "mock-refresh";

const unauthorized = () => new MockHttpError(401, { code: "unauthorized", message: "로그인이 필요합니다." });
const invalidCredentials = () =>
  new MockHttpError(401, { code: "invalid_credentials", message: "아이디 또는 비밀번호가 올바르지 않습니다." });

const nowSeconds = () => Math.floor(Date.now() / 1000);

function toUser(account: DbAccount): AuthUser {
  return { id: account.id, username: account.username };
}

function issueSession(account: DbAccount): AuthSession {
  const expiresAt = nowSeconds() + MOCK_ACCESS_TTL_SECONDS;
  return {
    accessToken: `${ACCESS_PREFIX}.${account.id}.${expiresAt}`,
    refreshToken: `${REFRESH_PREFIX}.${account.id}.${nextId("rt")}`,
    expiresAt,
    user: toUser(account),
  };
}

function findByUsername(username: string): DbAccount | undefined {
  return getDb().accounts.find((a) => a.username === username.toLowerCase());
}

function validationError(fieldErrors: Record<string, string>): MockHttpError {
  return new MockHttpError(422, { code: "validation_error", message: "입력값을 확인해 주세요.", fieldErrors });
}

export function signup({ username, password }: AuthCredentials): AuthSession {
  const name = (username ?? "").toLowerCase();
  const { username: u, password: p } = AUTH_RULES;
  const fieldErrors: Record<string, string> = {};
  if (name.length < u.minLength || name.length > u.maxLength || !u.pattern.test(name)) {
    fieldErrors.username = "아이디 형식이 올바르지 않습니다.";
  }
  if (!password || password.length < p.minLength || password.length > p.maxLength) {
    fieldErrors.password = "비밀번호 길이가 올바르지 않습니다.";
  }
  if (Object.keys(fieldErrors).length > 0) throw validationError(fieldErrors);
  if (findByUsername(name)) throw new MockHttpError(409, { code: "username_taken", message: "이미 사용 중인 아이디입니다." });

  const account: DbAccount = { id: nextId("u"), username: name, password };
  getDb().accounts.push(account);
  persist();
  return issueSession(account);
}

export function login({ username, password }: AuthCredentials): AuthSession {
  const account = findByUsername(username ?? "");
  if (!account || account.password !== password) throw invalidCredentials();
  return issueSession(account);
}

export function refresh(refreshToken: string | undefined): AuthSession {
  const [prefix, userId] = (refreshToken ?? "").split(".");
  const account = prefix === REFRESH_PREFIX ? getDb().accounts.find((a) => a.id === userId) : undefined;
  if (!account) throw invalidCredentials();
  return issueSession(account);
}

/** The account behind a `Bearer` header, or `null` for guests and expired/unknown tokens. */
export function viewerOf(authorization: string | null): DbAccount | null {
  const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : "";
  const [prefix, userId, expiresAt] = token.split(".");
  if (prefix !== ACCESS_PREFIX || Number(expiresAt) <= nowSeconds()) return null;
  return getDb().accounts.find((a) => a.id === userId) ?? null;
}

export function requireViewer(authorization: string | null): DbAccount {
  const viewer = viewerOf(authorization);
  if (!viewer) throw unauthorized();
  return viewer;
}

export function me(authorization: string | null): AuthUser {
  return toUser(requireViewer(authorization));
}

/** Routes readable without an account (`API_SPEC.md` §0.4, §2.0): sign-up/login/refresh and the public recipe reads. */
export function isPublicRoute(method: string, pathname: string): boolean {
  if (pathname === "/auth/signup" || pathname === "/auth/login" || pathname === "/auth/refresh") return true;
  return method === "GET" && (pathname === "/recipes" || /^\/recipes\/[^/]+$/.test(pathname));
}
