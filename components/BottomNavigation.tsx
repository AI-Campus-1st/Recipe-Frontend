"use client";

import { BookOpen, CalendarDays, Home, Plus, User, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (path: string) => boolean;
  /** The centre ＋ tab: a raised round button instead of a plain icon. */
  primary?: boolean;
}

/** UI-008: 탐색 lives under 홈 (`/explore` keeps the 홈 tab lit); 식단 holds the calendar and the shopping list (the old `/weekly`, `/shopping` URLs redirect there). */
const ITEMS: NavItem[] = [
  { href: "/", label: "홈", icon: Home, match: (p) => p === "/" || p.startsWith("/explore") },
  { href: "/meals", label: "식단", icon: CalendarDays, match: (p) => p.startsWith("/meals") },
  { href: "/recipes/new", label: "등록", icon: Plus, match: (p) => p === "/recipes/new", primary: true },
  { href: "/recipes", label: "내 레시피", icon: BookOpen, match: (p) => p === "/recipes" },
  { href: "/my", label: "MY", icon: User, match: (p) => p.startsWith("/my") },
];

/** Screens that need the whole viewport (recipe detail, add, cooking, login/sign-up) have no tab bar. */
export function isBottomNavHidden(path: string): boolean {
  return /^\/recipes\/[^/]+/.test(path) || path === "/login" || path === "/signup";
}

export function BottomNavigation() {
  const pathname = usePathname() ?? "/";
  if (isBottomNavHidden(pathname)) return null;
  return (
    <nav
      aria-label="주요 화면"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[var(--app-max-width)] border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid h-[var(--app-bottom-nav-height)] grid-cols-5">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <NextLink
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-caption",
                  active || item.primary ? "font-bold text-ink" : "text-muted",
                )}
              >
                {item.primary ? (
                  // The negative margins leave a 32px layout box like the other icons, so the label lines up and the circle rises 12px above the bar.
                  <span className="-mb-0.5 -mt-[18px] flex size-[52px] shrink-0 items-center justify-center rounded-full bg-primary text-accent shadow-fab">
                    <Icon className="size-6" strokeWidth={2.5} aria-hidden />
                  </span>
                ) : (
                  <span
                    className={cn(
                      "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                      active ? "bg-primary-soft text-primary" : "text-muted",
                    )}
                  >
                    <Icon className="size-5"  aria-hidden />
                  </span>
                )}
                <span>{item.label}</span>
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
