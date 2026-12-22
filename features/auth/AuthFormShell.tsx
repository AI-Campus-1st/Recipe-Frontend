"use client";

import { useSearchParams } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AUTH_REASON_PARAM } from "@/lib/auth/constants";
import { AUTH_REASONS, parseAuthReason } from "@/lib/auth/messages";

interface AuthFormShellProps {
  title: string;
  description: string;
  onSubmit: () => void;
  /** Form-level error (wrong credentials, network, server). */
  error?: string | null;
  children: ReactNode;
  footer: ReactNode;
}

/** Layout shared by the login and sign-up screens. Shows why login was asked for (`?reason=`) and a back button. */
export function AuthFormShell({ title, description, onSubmit, error, children, footer }: AuthFormShellProps) {
  const reason = parseAuthReason(useSearchParams().get(AUTH_REASON_PARAM));
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <>
      <ScreenHeader title={title} back />
      <div className="page-x pt-6">
        {reason && (
          <p role="note" className="mb-5 whitespace-pre-line rounded-md bg-primary-soft p-4 text-body-md text-ink">
            {AUTH_REASONS[reason].banner}
          </p>
        )}
        <p className="mb-5 text-body-lg text-body">{description}</p>
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4" aria-label={title}>
          {children}
          {error && (
            <p role="alert" className="text-body-md text-error">
              {error}
            </p>
          )}
        </form>
        <p className="mt-6 text-center text-body-md text-body">{footer}</p>
      </div>
    </>
  );
}
