"use client";

import { ChevronRight, Lock } from "lucide-react";
import { InternalLink } from "@/components/Link";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_REASONS, GATE_MESSAGES, type GateKind } from "@/lib/auth/messages";
import { authHref } from "@/services/auth";
import { useCurrentPath } from "./hooks";

/** Shown instead of a login-only screen: says why, then offers login, sign-up or browsing as a guest. */
export function AuthGate({ kind = "default" }: { kind?: GateKind }) {
  const gate = GATE_MESSAGES[kind];
  const here = useCurrentPath();
  return (
    <>
      <ScreenHeader title={gate.title} />
      <div className="page-x flex flex-col items-center pt-16 text-center">
        <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-primary-soft" aria-hidden>
          <Lock className="size-5 text-primary" />
        </div>
        <h2 className="whitespace-pre-line text-heading-lg text-ink">{gate.headline}</h2>
        <p className="mt-3 mb-7 text-body-md text-body">{AUTH_REASONS[gate.reason].sheet}</p>
        <div className="flex w-full flex-col gap-3">
          <InternalLink href={authHref(AUTH_ROUTES.login, here, gate.reason)} variant="primary" size="lg">
            로그인
          </InternalLink>
          <InternalLink href={authHref(AUTH_ROUTES.signup, here, gate.reason)} variant="secondary" size="lg">
            회원가입
          </InternalLink>
        </div>
        <InternalLink href={AUTH_ROUTES.explore} className="mt-5 inline-flex min-h-11 items-center gap-1 text-body-md text-muted">
          둘러보기만 할게요
          <ChevronRight className="size-5" aria-hidden />
        </InternalLink>
      </div>
    </>
  );
}
