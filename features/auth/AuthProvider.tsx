"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { authApi } from "@/lib/api/endpoints";
import { getAuthSession, setAuthSession } from "@/lib/auth/session";
import { useAuth } from "./hooks";

/**
 * Keeps server state in step with the session:
 * - validates a restored session once (`/auth/me`; a rejected token is refreshed or ends the session in the API client)
 * - drops cached data when the account changes, so one user never sees another's cached lists.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const previousUserId = useRef(userId);

  useEffect(() => {
    if (!getAuthSession()) return;
    let cancelled = false;
    authApi
      .me()
      .then((me) => {
        const session = getAuthSession();
        if (!cancelled && session && session.user.username !== me.username) setAuthSession({ ...session, user: me });
      })
      .catch(() => {
        // 401 is handled by the API client (refresh or sign-out); network errors keep the stored session.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (previousUserId.current === userId) return;
    previousUserId.current = userId;
    void queryClient.resetQueries();
  }, [userId, queryClient]);

  return <>{children}</>;
}
