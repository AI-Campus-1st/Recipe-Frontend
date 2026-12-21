import type { AuthSession } from "@/lib/api/contracts";
import { AUTH_STORAGE_KEY } from "./constants";

/**
 * Browser-side auth session store (localStorage). The only module that reads or writes the tokens;
 * everything else goes through `getAuthSession` / `setAuthSession` / `clearAuthSession`.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
let cache: AuthSession | null | undefined;

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<AuthSession>;
  return (
    typeof v.accessToken === "string" &&
    typeof v.refreshToken === "string" &&
    typeof v.expiresAt === "number" &&
    typeof v.user === "object" &&
    v.user !== null &&
    typeof v.user.id === "string"
  );
}

function read(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isAuthSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Stable between changes, so it can be used as a `useSyncExternalStore` snapshot. */
export function getAuthSession(): AuthSession | null {
  if (cache === undefined) cache = read();
  return cache;
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function setAuthSession(session: AuthSession): void {
  cache = session;
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable (privacy mode): the session lives for this page only.
  }
  emit();
}

export function clearAuthSession(): void {
  cache = null;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
  emit();
}

export function subscribeAuthSession(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_STORAGE_KEY && event.key !== null) return;
    cache = undefined; // another tab logged in/out or refreshed the tokens
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Drops the in-memory copy so the next read goes to storage (tests, storage reset). */
export function resetAuthSessionCache(): void {
  cache = undefined;
  emit();
}
