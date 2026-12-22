"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { authApi } from "@/lib/api/endpoints";
import { getAuthSession, setAuthSession } from "@/lib/auth/session";
import { runWhenIdle } from "@/lib/useAfterFirstPaint";
import { useAuth } from "./hooks";

/**
 * Keeps server state in step with the session:
 * - validates a restored session (`/auth/me`; a rejected token is refreshed or ends the session in the API client).
 *   It runs when the browser is idle, so it does not compete with the screen's own requests, and at most once per
 *   `VERIFY_INTERVAL_MS` per tab (reloads inside that window reuse the stored user). A rejected token still surfaces on the first real API call.
 * - drops cached data when the account changes, so one user never sees another's cached lists.
 */
const VERIFIED_AT_KEY = "recipe.auth.verifiedAt";
const VERIFY_INTERVAL_MS = 10 * 60_000;
const VERIFY_IDLE_TIMEOUT_MS = 3000;

function verifiedRecently(userId: string): boolean {
  try {
    const [id, at] = (window.sessionStorage.getItem(VERIFIED_AT_KEY) ?? "").split("|");
    return id === userId && Date.now() - Number(at) < VERIFY_INTERVAL_MS;
  } catch {
    return false;
  }
}

function markVerified(userId: string): void {
  try {
    window.sessionStorage.setItem(VERIFIED_AT_KEY, `${userId}|${Date.now()}`);
  } catch {
    // Storage unavailable: the check just runs again next time.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const previousUserId = useRef(userId);

  useEffect(() => {
    const restored = getAuthSession();
    if (!restored || verifiedRecently(restored.user.id)) return;
    let cancelled = false;
    const cancelIdle = runWhenIdle(() => {
      authApi
        .me()
        .then((me) => {
          markVerified(me.id);
          const session = getAuthSession();
          if (!cancelled && session && session.user.username !== me.username) setAuthSession({ ...session, user: me });
        })
        .catch(() => {
          // 401 is handled by the API client (refresh or sign-out); network errors keep the stored session.
        });
    }, VERIFY_IDLE_TIMEOUT_MS);
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, []);

  useEffect(() => {
    if (previousUserId.current === userId) return;
    previousUserId.current = userId;
    void queryClient.resetQueries();
  }, [userId, queryClient]);

  return <>{children}</>;
}
