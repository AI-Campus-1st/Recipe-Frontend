"use client";

import { ChevronRight, Lock } from "lucide-react";
import { InternalLink } from "@/components/Link";
import { GreenField } from "@/components/GreenField";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_REASONS, GATE_MESSAGES, type GateKind } from "@/lib/auth/messages";
import { authHref } from "@/services/auth";
import { useCurrentPath } from "./hooks";

/** Shown instead of a login-only screen: says why, then offers login, sign-up or browsing as a guest. */
export function AuthGate({ kind = "default" }: { kind?: GateKind }) {
  const gate: { title: string; subtitle?: string; headline: string; description?: string; reason: keyof typeof AUTH_REASONS } = GATE_MESSAGES[kind];
  const here = useCurrentPath();
  return (
    <>
      <GreenField className="pt-10 pb-16">
        <div className="page-x">
          <h1 className="text-display text-white">{gate.title}</h1>
          {gate.subtitle && <p className="mt-1 text-body-md text-white/85">{gate.subtitle}</p>}
        </div>
      </GreenField>
      <div className="page-x flex flex-col items-center pt-12 text-center">
        <div className="mb-5 flex size-18 items-center justify-center rounded-md bg-primary-soft" aria-hidden>
          <Lock className="size-8 text-primary" />
        </div>
        <h2 className="whitespace-pre-line text-heading-lg text-ink">{gate.headline}</h2>
        <p className="mt-3 mb-7 whitespace-pre-line text-body-md text-muted">{gate.description ?? AUTH_REASONS[gate.reason].sheet}</p>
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
