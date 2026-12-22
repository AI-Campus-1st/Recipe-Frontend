"use client";

import { useMutation } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { authApi } from "@/lib/api/endpoints";
import type { AuthCredentials } from "@/lib/api/contracts";
import { clearAuthSession, getAuthSession, setAuthSession, subscribeAuthSession } from "@/lib/auth/session";
import type { AuthReason } from "@/lib/auth/messages";
import { openLoginSheet, savePendingAction, takePendingAction, type PendingActionKey } from "@/lib/auth/prompts";
import { normalizeUsername } from "@/services/auth";

const getServerSession = () => null;

/** Current account, read from the session store. No provider needed, so screens work in isolation (tests). */
export function useAuth() {
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSession, getServerSession);
  return { user: session?.user ?? null, isAuthenticated: session !== null };
}

export function useSignup() {
  return useMutation({
    mutationFn: ({ username, password }: AuthCredentials) => authApi.signup({ username: normalizeUsername(username), password }),
    onSuccess: setAuthSession,
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: ({ username, password }: AuthCredentials) => authApi.login({ username: normalizeUsername(username), password }),
    onSuccess: setAuthSession,
  });
}

/** The session ends on this device even when the server call fails (the token may already be expired). */
export function useLogout({ onDone }: { onDone?: () => void } = {}) {
  return useMutation({
    mutationFn: () => authApi.logout(),
    // Hook-level, so `onDone` also runs when the screen that asked unmounts as the session clears.
    onSettled: () => {
      clearAuthSession();
      onDone?.();
    },
  });
}

const subscribeNothing = () => () => {};

/** Path plus query as the browser shows it (client only; `fallback` is used while rendering on the server). */
export function useCurrentPath(): string {
  const pathname = usePathname() ?? "/";
  return useSyncExternalStore(subscribeNothing, () => `${window.location.pathname}${window.location.search}`, () => pathname);
}

interface RequireAuthOptions {
  /** Why login is needed (login sheet text and login-screen banner). */
  reason?: AuthReason;
  /** Rerun this action on the same screen once the user is back signed in (see `usePendingAction`). */
  pending?: { key: PendingActionKey; payload?: string };
}

/**
 * Wraps an action that needs an account. Signed in: runs it. Guest: opens the login sheet, and remembers `pending`
 * so the action continues after login instead of being lost.
 */
export function useRequireAuth() {
  const { isAuthenticated } = useAuth();
  return useCallback(
    (action: () => void, { reason = "default", pending }: RequireAuthOptions = {}) => {
      if (isAuthenticated) {
        action();
        return;
      }
      const next = `${window.location.pathname}${window.location.search}`;
      if (pending) savePendingAction({ ...pending, path: next });
      openLoginSheet({ reason, next });
    },
    [isAuthenticated],
  );
}

/** Runs `handler` once when this screen is shown signed in and a guest left a pending `key` action for this path. */
export function usePendingAction(key: PendingActionKey, handler: (payload?: string) => void, enabled = true) {
  const { isAuthenticated } = useAuth();
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  useEffect(() => {
    if (!isAuthenticated || !enabled) return;
    const pending = takePendingAction(key, `${window.location.pathname}${window.location.search}`);
    if (pending) handlerRef.current(pending.payload);
  }, [isAuthenticated, enabled, key]);
}
