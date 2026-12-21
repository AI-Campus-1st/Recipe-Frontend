"use client";

import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { useToast } from "@/components/Toast";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref } from "@/services/auth";
import { useAuth, useLogout } from "./hooks";
import { usePathname } from "next/navigation";

/** Header control: `로그인` link for guests, username and `로그아웃` for signed-in users. */
export function AuthStatus() {
  const { user, isAuthenticated } = useAuth();
  const logout = useLogout();
  const toast = useToast();
  const pathname = usePathname() ?? "/";

  if (!isAuthenticated) {
    return (
      <InternalLink href={authHref(AUTH_ROUTES.login, pathname)} variant="ghost" size="sm">
        로그인
      </InternalLink>
    );
  }
  return (
    <div className="flex items-center gap-1">
      {user?.username && <span className="max-w-24 truncate text-caption text-muted">{user.username}</span>}
      <Button
        variant="ghost"
        size="sm"
        loading={logout.isPending}
        onClick={() => logout.mutate(undefined, { onError: () => toast.show({ type: "info", message: AUTH_MESSAGES.logoutFailed }) })}
      >
        로그아웃
      </Button>
    </div>
  );
}
