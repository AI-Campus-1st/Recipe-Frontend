"use client";

import { useMutation } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";
import { authApi } from "@/lib/api/endpoints";
import type { AuthCredentials } from "@/lib/api/contracts";
import { clearAuthSession, getAuthSession, setAuthSession, subscribeAuthSession } from "@/lib/auth/session";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref, normalizeUsername } from "@/services/auth";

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
export function useLogout() {
  return useMutation({
    mutationFn: () => authApi.logout(),
    onSettled: () => clearAuthSession(),
  });
}

/** Wraps an action that needs an account: guests are sent to the login screen and return here afterwards. */
export function useRequireAuth() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  return useCallback(
    (action: () => void) => {
      if (isAuthenticated) action();
      else router.push(authHref(AUTH_ROUTES.login, pathname));
    },
    [isAuthenticated, router, pathname],
  );
}
