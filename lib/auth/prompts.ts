import type { AuthReason } from "./messages";

/**
 * Small external stores behind the login sheet (AUTH-003) and the session-expired sheet, plus the "pending action"
 * a guest wanted to run before logging in. No provider needed, so screens keep working in isolation (tests).
 */

type Listener = () => void;

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export interface LoginSheetState {
  reason: AuthReason;
  /** Path (with query) to return to after logging in. */
  next: string;
}

export const loginSheetStore = createStore<LoginSheetState | null>(null);
export const sessionExpiredStore = createStore(false);

export const openLoginSheet = (state: LoginSheetState) => loginSheetStore.set(state);
export const closeLoginSheet = () => loginSheetStore.set(null);
export const markSessionExpired = () => sessionExpiredStore.set(true);
export const dismissSessionExpired = () => sessionExpiredStore.set(false);

/** Actions that survive the login round trip. Each has a handler registered with `usePendingAction`. */
export type PendingActionKey = "like" | "cook" | "add-recipe";

interface PendingAction {
  key: PendingActionKey;
  path: string;
  payload?: string;
  at: number;
}

const PENDING_KEY = "recipe.auth.pendingAction";
/** A pending action older than this is dropped instead of running unexpectedly. */
const PENDING_TTL_MS = 30 * 60_000;

export function savePendingAction(action: Omit<PendingAction, "at">): void {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...action, at: Date.now() } satisfies PendingAction));
  } catch {
    // Storage unavailable: the action just is not restored.
  }
}

export function clearPendingAction(): void {
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

/** Returns and removes the pending action when it belongs to `key` and `path`; `null` otherwise. */
export function takePendingAction(key: PendingActionKey, path: string): { payload?: string } | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingAction>;
    if (parsed.key !== key) return null;
    window.sessionStorage.removeItem(PENDING_KEY);
    if (parsed.path !== path || typeof parsed.at !== "number" || Date.now() - parsed.at > PENDING_TTL_MS) return null;
    return { payload: typeof parsed.payload === "string" ? parsed.payload : undefined };
  } catch {
    return null;
  }
}

/** Form values kept across a forced re-login (session expiry). Same tab only. */
const DRAFT_PREFIX = "recipe.draft.";

export function saveDraft(name: string, value: Record<string, string>): void {
  try {
    window.sessionStorage.setItem(DRAFT_PREFIX + name, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function readDraft(name: string): Record<string, string> | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_PREFIX + name);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, string>) : null;
  } catch {
    return null;
  }
}

export function clearDraft(name: string): void {
  try {
    window.sessionStorage.removeItem(DRAFT_PREFIX + name);
  } catch {
    // ignore
  }
}
