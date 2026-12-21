"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LoadingState } from "@/components/States";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref } from "@/services/auth";
import { useAuth } from "./hooks";

interface AuthGuardProps {
  children: ReactNode;
  /** Where guests go instead of the login screen (e.g. `/` → public recipe list). */
  guestRedirectTo?: string;
}

/** Renders children for signed-in users only. Guests go to `/login?next=<here>` unless `guestRedirectTo` is set. */
export function AuthGuard({ children, guestRedirectTo }: AuthGuardProps) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated) return;
    const here = `${window.location.pathname}${window.location.search}`;
    router.replace(guestRedirectTo ?? authHref(AUTH_ROUTES.login, here));
  }, [isAuthenticated, guestRedirectTo, router]);

  if (!isAuthenticated) return <LoadingState label={AUTH_MESSAGES.checkingSession} />;
  return <>{children}</>;
}
