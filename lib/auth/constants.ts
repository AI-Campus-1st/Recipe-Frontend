/** Auth constants shared by the API client, the session store and the auth feature (AUTH-002). */

/** localStorage key holding the `AuthSession` JSON. */
export const AUTH_STORAGE_KEY = "recipe.auth.session";

/** Refresh the access token this many seconds before `expiresAt`. */
export const AUTH_REFRESH_LEEWAY_SECONDS = 30;

/** Endpoints of `API_SPEC.md` §11. Requests to them never carry a Bearer header or trigger a refresh. */
export const AUTH_API_PATHS = {
  signup: "/auth/signup",
  login: "/auth/login",
  refresh: "/auth/refresh",
  me: "/auth/me",
  logout: "/auth/logout",
} as const;

export const AUTH_ROUTES = {
  login: "/login",
  signup: "/signup",
  home: "/",
  /** 내 레시피 tab (needs an account). */
  recipes: "/recipes",
  /** Public recipe browsing, open to guests. */
  explore: "/explore",
} as const;

/** Query parameter carrying the path to return to after logging in. */
export const AUTH_NEXT_PARAM = "next";

/** Mirrors `backend/app/domain/accounts.py` (`API_SPEC.md` §11). The server stays authoritative. */
export const AUTH_RULES = {
  username: { minLength: 4, maxLength: 20, pattern: /^[a-z0-9_]+$/ },
  password: { minLength: 8, maxLength: 72 },
} as const;

/** Query parameter naming why login is asked for (`AuthReason`); only known values are shown. */
export const AUTH_REASON_PARAM = "reason";
