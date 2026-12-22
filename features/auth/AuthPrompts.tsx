"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { Modal, useModalPresence } from "@/components/Modal";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_REASONS, SESSION_EXPIRED_MESSAGES } from "@/lib/auth/messages";
import {
  clearPendingAction,
  closeLoginSheet,
  dismissSessionExpired,
  loginSheetStore,
  sessionExpiredStore,
  type LoginSheetState,
} from "@/lib/auth/prompts";
import { authHref } from "@/services/auth";
import { useAuth, useCurrentPath } from "./hooks";

/** Bottom sheet asking a guest to log in for a protected action. Closing it drops the pending action; going on to login keeps it. */
function LoginSheet() {
  const state = useSyncExternalStore(loginSheetStore.subscribe, loginSheetStore.get, () => null);
  const presence = useModalPresence<LoginSheetState>(state);
  const sheet = presence.value;
  const dismiss = () => {
    clearPendingAction();
    closeLoginSheet();
  };
  return (
    <Modal
      open={presence.open}
      onExited={presence.onExited}
      onClose={dismiss}
      title="로그인이 필요해요"
      description={sheet && AUTH_REASONS[sheet.reason].sheet}
      footer={
        sheet && (
          <>
            <InternalLink href={authHref(AUTH_ROUTES.signup, sheet.next, sheet.reason)} variant="secondary" size="lg" onNavigate={closeLoginSheet}>
              회원가입
            </InternalLink>
            <InternalLink href={authHref(AUTH_ROUTES.login, sheet.next, sheet.reason)} variant="primary" size="lg" onNavigate={closeLoginSheet}>
              로그인
            </InternalLink>
          </>
        )
      }
    />
  );
}

/** Shown when a refresh was rejected and the session ended. `나중에` keeps browsing as a guest. */
function SessionExpiredSheet() {
  const expired = useSyncExternalStore(sessionExpiredStore.subscribe, sessionExpiredStore.get, () => false);
  const { isAuthenticated } = useAuth();
  const here = useCurrentPath();
  const presence = useModalPresence(expired && !isAuthenticated ? here : null);
  return (
    <Modal
      open={presence.open}
      onExited={presence.onExited}
      onClose={dismissSessionExpired}
      title={SESSION_EXPIRED_MESSAGES.title}
      description={SESSION_EXPIRED_MESSAGES.description}
      footer={
        <>
          <Button variant="secondary" size="lg" onClick={dismissSessionExpired}>
            {SESSION_EXPIRED_MESSAGES.later}
          </Button>
          <InternalLink href={authHref(AUTH_ROUTES.login, presence.value, "expired")} variant="primary" size="lg" onNavigate={dismissSessionExpired}>
            {SESSION_EXPIRED_MESSAGES.relogin}
          </InternalLink>
        </>
      }
    />
  );
}

/** Mounted once in `AppShell`. */
export function AuthPrompts() {
  return (
    <>
      <LoginSheet />
      <SessionExpiredSheet />
    </>
  );
}
