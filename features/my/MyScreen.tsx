"use client";

import { CalendarDays, ChevronRight, ShoppingBasket, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AuthStatus } from "@/features/auth/AuthStatus";

const LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/weekly", label: "주간 식단", icon: CalendarDays },
  { href: "/shopping", label: "장보기", icon: ShoppingBasket },
];

/** Shell for the MY tab: account controls and the two screens that moved out of the tab bar. Stats follow in a later issue. */
export function MyScreen() {
  return (
    <>
      <ScreenHeader title="MY" trailing={<AuthStatus />} />
      <ul className="page-x flex flex-col gap-2 pt-4">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <NextLink href={href} className="flex min-h-14 items-center gap-3 rounded-md border border-hairline px-4 text-body-lg text-ink">
              <Icon className="size-5 text-secondary" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-5 text-muted" aria-hidden />
            </NextLink>
          </li>
        ))}
      </ul>
    </>
  );
}
