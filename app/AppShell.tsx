"use client";

import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { BottomNavigation, isBottomNavHidden } from "@/components/BottomNavigation";
import { AuthPrompts } from "@/features/auth/AuthPrompts";

/** Mobile-dimension app frame (BASE.md §4.1): max 430px, centered, fixed bottom navigation (hidden on full-screen routes). */
export function AppShell({ children }: { children: ReactNode }) {
  const navHidden = isBottomNavHidden(usePathname() ?? "/");
  // Fixed bars (CTA, FAB) and the page padding follow this variable, so they sit at the bottom edge when the tab bar is hidden.
  const frameStyle = navHidden ? ({ "--app-bottom-nav-height": "0px" } as CSSProperties) : undefined;
  return (
    <div className="app-frame relative min-h-dvh bg-canvas" style={frameStyle}>
      <main className="pb-[calc(var(--app-bottom-nav-height)+env(safe-area-inset-bottom)+24px)]">{children}</main>
      <BottomNavigation />
      <AuthPrompts />
    </div>
  );
}
