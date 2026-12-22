"use client";

import type { ReactNode } from "react";
import { BottomNavigation } from "@/components/BottomNavigation";
import { useAuth } from "@/features/auth/hooks";
import { useShoppingList } from "@/features/shopping/hooks";
import { startOfWeek, todayISO } from "@/lib/date";
import { useAfterFirstPaint } from "@/lib/useAfterFirstPaint";

/** The badge is a hint, not live data: mutations on the shopping list update or invalidate it, so a long staleTime is safe. */
const BADGE_STALE_MS = 5 * 60_000;

/** Mobile-dimension app frame (BASE.md §4.1): max 430px, centered, fixed bottom navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  // The shopping badge is personal data: guests only see the public recipe list.
  // Fetched after the screen's own first paint so it does not compete with the screen's data.
  const afterFirstPaint = useAfterFirstPaint();
  const { data } = useShoppingList(startOfWeek(todayISO()), { enabled: isAuthenticated && afterFirstPaint, staleTime: BADGE_STALE_MS });
  return (
    <div className="app-frame relative min-h-dvh bg-canvas">
      <main className="pb-[calc(var(--app-bottom-nav-height)+env(safe-area-inset-bottom)+24px)]">{children}</main>
      <BottomNavigation shoppingNeededCount={isAuthenticated ? data?.neededCount : undefined} />
    </div>
  );
}
