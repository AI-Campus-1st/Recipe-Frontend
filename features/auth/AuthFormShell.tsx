import type { FormEvent, ReactNode } from "react";
import { ScreenHeader } from "@/components/ScreenHeader";

interface AuthFormShellProps {
  title: string;
  description: string;
  onSubmit: () => void;
  /** Form-level error (wrong credentials, network, server). */
  error?: string | null;
  children: ReactNode;
  footer: ReactNode;
}

/** Layout shared by the login and sign-up screens. */
export function AuthFormShell({ title, description, onSubmit, error, children, footer }: AuthFormShellProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <>
      <ScreenHeader title={title} />
      <div className="page-x pt-6">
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
