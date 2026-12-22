"use client";

import NextLink from "next/link";
import type { ReactNode } from "react";
import { GreenField } from "@/components/GreenField";
import { cn } from "@/lib/cn";
import { AuthGuard } from "@/features/auth/AuthGuard";
import { useAuth } from "@/features/auth/hooks";
import { useShoppingSummary } from "@/features/shopping/hooks";

export type MealsView = "calendar" | "shopping";

export const MEALS_ROUTES = { calendar: "/meals", shopping: "/meals/shopping" } as const;

interface MealsTabProps {
  view: MealsView;
  /** Large heading content of the screen (calendar: the month and its controls), drawn on the green field under the switch. */
  header?: ReactNode;
  children: ReactNode;
}

/**
 * 식단 tab frame (UI-008): the green field with the segmented switch [캘린더 | 장보기 N] at the same place on both sides,
 * then the screen itself. Guests get the gate. The calendar (#29) and shopping (#30) screens only fill `header` and `children`;
 * the tab roots have no back button.
 */
export function MealsTab({ view, header, children }: MealsTabProps) {
  return (
    <AuthGuard gate="meals">
      <GreenField className={header ? "pb-16" : "pb-8"}>
        <div className="page-x pt-3">
          <h1 className="sr-only">식단</h1>
          <MealsSwitch view={view} />
          {header}
        </div>
      </GreenField>
      {children}
    </AuthGuard>
  );
}

function MealsSwitch({ view }: { view: MealsView }) {
  const { isAuthenticated } = useAuth();
  const summary = useShoppingSummary({ enabled: isAuthenticated });
  const needed = summary.data?.neededCount ?? 0;
  const items = [
    { key: "calendar", label: "캘린더", href: MEALS_ROUTES.calendar },
    { key: "shopping", label: "장보기", href: MEALS_ROUTES.shopping },
  ] as const;
  return (
    <nav aria-label="식단 보기" className="flex h-12 rounded-md bg-white/15 p-1">
      {items.map((item) => {
        const active = view === item.key;
        return (
          <NextLink
            key={item.key}
            href={item.href}
            replace
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-[8px] text-label font-bold",
              active ? "bg-surface text-primary" : "text-white",
            )}
          >
            {item.label}
            {item.key === "shopping" && needed > 0 && (
              <span
                className={cn(
                  "flex h-5 min-w-5 items-center justify-center rounded-[10px] px-1.5 text-badge font-bold",
                  active ? "bg-primary text-accent" : "bg-accent text-primary",
                )}
              >
                <span className="sr-only">살 것 </span>
                {needed}
              </span>
            )}
          </NextLink>
        );
      })}
    </nav>
  );
}
