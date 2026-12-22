"use client";

import { InternalLink } from "@/components/Link";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref } from "@/services/auth";
import { useAuth } from "./hooks";
import { usePathname } from "next/navigation";

/** Header control: `로그인` link for guests, the username (a link to MY, where logout lives) when signed in. */
export function AuthStatus() {
  const { user, isAuthenticated } = useAuth();
  const pathname = usePathname() ?? "/";

  if (!isAuthenticated) {
    return (
      <InternalLink href={authHref(AUTH_ROUTES.login, pathname)} variant="ghost" size="sm">
        로그인
      </InternalLink>
    );
  }
  return (
    <InternalLink href="/my" className="inline-flex min-h-11 max-w-28 items-center truncate px-2 text-caption text-muted no-underline">
      {user?.username}
    </InternalLink>
  );
}
