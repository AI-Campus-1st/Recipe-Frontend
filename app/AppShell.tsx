"use client";

import type { ReactNode } from "react";
import { BottomNavigation } from "@/components/BottomNavigation";
import { useAuth } from "@/features/auth/hooks";
import { useShoppingList } from "@/features/shopping/hooks";
import { startOfWeek, todayISO } from "@/lib/date";

/** Mobile-dimension app frame (BASE.md §4.1): max 430px, centered, fixed bottom navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  // The shopping badge is personal data: guests only see the public recipe list.
  const { data } = useShoppingList(startOfWeek(todayISO()), { enabled: isAuthenticated });
  return (
    <div className="app-frame relative min-h-dvh bg-canvas">
      <main className="pb-[calc(var(--app-bottom-nav-height)+env(safe-area-inset-bottom)+24px)]">{children}</main>
      <BottomNavigation shoppingNeededCount={isAuthenticated ? data?.neededCount : undefined} />
    </div>
  );
}
