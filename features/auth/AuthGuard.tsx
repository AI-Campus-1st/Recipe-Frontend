"use client";

import type { ReactNode } from "react";
import type { GateKind } from "@/lib/auth/messages";
import { AuthGate } from "./AuthGate";
import { useAuth } from "./hooks";

interface AuthGuardProps {
  children: ReactNode;
  /** Which gate copy guests see (default: generic). */
  gate?: GateKind;
}

/** Renders children for signed-in users only. Guests see the gate screen (reason, login, sign-up, browse) in place. */
export function AuthGuard({ children, gate }: AuthGuardProps) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <AuthGate kind={gate} />;
  return <>{children}</>;
}
