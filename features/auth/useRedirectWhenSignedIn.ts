"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { AUTH_NEXT_PARAM, AUTH_REASON_PARAM, AUTH_ROUTES } from "@/lib/auth/constants";
import { parseAuthReason } from "@/lib/auth/messages";
import { safeNextPath } from "@/services/auth";
import { useAuth } from "./hooks";

/** Login and sign-up screens leave for `?next=` (or home) as soon as a session exists. */
export function useRedirectWhenSignedIn(enabled = true) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get(AUTH_NEXT_PARAM);
  const reason = parseAuthReason(params.get(AUTH_REASON_PARAM));
  useEffect(() => {
    if (enabled && isAuthenticated) router.replace(safeNextPath(next) ?? AUTH_ROUTES.home);
  }, [enabled, isAuthenticated, next, router]);
  return { next, reason, isAuthenticated };
}
