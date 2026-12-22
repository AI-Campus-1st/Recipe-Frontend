import { AUTH_NEXT_PARAM, AUTH_REASON_PARAM, AUTH_ROUTES, AUTH_RULES } from "@/lib/auth/constants";
import { AUTH_MESSAGES, type AuthReason } from "@/lib/auth/messages";

/** Pure auth rules (AUTH-002): client-side validation mirrors the backend, which stays authoritative. */

export type AuthField = "username" | "password" | "passwordConfirm";
export type AuthFieldErrors = Partial<Record<AuthField, string>>;

/** The backend lowercases usernames and matches them case-insensitively. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const username = normalizeUsername(raw);
  const { minLength, maxLength, pattern } = AUTH_RULES.username;
  if (!username) return AUTH_MESSAGES.usernameRequired;
  if (username.length < minLength || username.length > maxLength) return AUTH_MESSAGES.usernameLength;
  if (!pattern.test(username)) return AUTH_MESSAGES.usernameFormat;
  return null;
}

export function validateNewPassword(password: string): string | null {
  const { minLength, maxLength } = AUTH_RULES.password;
  if (!password) return AUTH_MESSAGES.passwordRequired;
  if (password.length < minLength || password.length > maxLength) return AUTH_MESSAGES.passwordLength;
  return null;
}

/** Login only checks presence: the server decides, and an old rule must never lock someone out. */
export function validateLogin(username: string, password: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!normalizeUsername(username)) errors.username = AUTH_MESSAGES.usernameRequired;
  if (!password) errors.password = AUTH_MESSAGES.passwordRequired;
  return errors;
}

export function validateSignup(username: string, password: string, passwordConfirm: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const usernameError = validateUsername(username);
  if (usernameError) errors.username = usernameError;
  const passwordError = validateNewPassword(password);
  if (passwordError) errors.password = passwordError;
  else if (password !== passwordConfirm) errors.passwordConfirm = AUTH_MESSAGES.passwordMismatch;
  return errors;
}

/** Accepts only in-app absolute paths, so `?next=` can never redirect to another origin. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  if (next === AUTH_ROUTES.login || next === AUTH_ROUTES.signup) return null;
  return next;
}

export function authHref(route: typeof AUTH_ROUTES.login | typeof AUTH_ROUTES.signup, next?: string | null, reason?: AuthReason | null): string {
  const params: string[] = [];
  const safe = safeNextPath(next);
  if (safe) params.push(`${AUTH_NEXT_PARAM}=${encodeURIComponent(safe)}`);
  if (reason) params.push(`${AUTH_REASON_PARAM}=${reason}`);
  return params.length ? `${route}?${params.join("&")}` : route;
}
