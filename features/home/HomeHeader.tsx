"use client";

import { Search, ShoppingCart } from "lucide-react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { GreenField } from "@/components/GreenField";
import { cn } from "@/lib/cn";
import type { RecipeCategory, RecipeSortKey } from "@/lib/api/contracts";
import { DEFAULT_RECIPE_FILTERS, recipeFiltersQuery } from "@/features/recipes/filters";
import { RECIPE_QUICK_CATEGORIES, RECIPE_QUICK_SORT_LABELS, RECIPE_QUICK_SORTS } from "@/features/recipes/constants";
import { CATEGORY_LABELS } from "@/features/recipes/labels";

const exploreHref = (patch: { q?: string; sort?: RecipeSortKey; category?: RecipeCategory }) => {
  const query = recipeFiltersQuery({ ...DEFAULT_RECIPE_FILTERS, ...patch });
  return query ? `/explore?${query}` : "/explore";
};

const chipClass = "inline-flex h-9 shrink-0 items-center rounded-md px-2.5 text-label";
const chipOutline = "border border-white/40 text-white";
const chipFilled = "border border-surface bg-surface font-semibold text-primary";

interface HomeHeaderProps {
  /** Guests get a `로그인` button and no cart. */
  loginHref: string | null;
  /** Signed-in only: the 장보기 count on the cart; hidden at 0. */
  neededCount: number;
}

/**
 * Home top (UI-008, owner decision H2 2026-12-22): 요리담, the search field, the cart with the to-buy badge and the quick chips
 * on the green field. Search and chips only open the full list at `/explore` (the 홈 tab stays lit, back returns here).
 */
export function HomeHeader({ loginHref, neededCount }: HomeHeaderProps) {
  const router = useRouter();
  const [text, setText] = useState("");
  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    router.push(exploreHref({ q: text.trim() }));
  };
  return (
    <GreenField label="요리담" className="pb-16">
      <div className="page-x">
        <div className="flex min-h-14 items-center justify-between">
          <p className="text-heading-lg text-white">요리담</p>
          {loginHref && (
            <NextLink href={loginHref} className={cn(chipClass, chipOutline, "px-3 font-semibold")}>
              로그인
            </NextLink>
          )}
        </div>
        <div className="flex items-center gap-2">
          <form role="search" onSubmit={onSearch} className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              aria-label="레시피 검색"
              placeholder="레시피 검색"
              enterKeyHint="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={50}
              className="h-12 w-full rounded-md bg-surface pr-4 pl-11 text-body-lg text-ink outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden"
            />
          </form>
          {loginHref === null && (
            <NextLink
              href="/meals/shopping"
              aria-label={neededCount > 0 ? `장보기, 살 것 ${neededCount}개` : "장보기"}
              className="relative flex size-12 shrink-0 items-center justify-center rounded-md border border-white/40 text-white"
            >
              <ShoppingCart className="size-6" aria-hidden />
              {neededCount > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-2.5 -right-2.5 flex h-6 min-w-6 items-center justify-center rounded-xl border-2 border-primary bg-accent px-1.5 text-badge text-primary"
                >
                  {neededCount > 99 ? "99+" : neededCount}
                </span>
              )}
            </NextLink>
          )}
        </div>
        <div role="group" aria-label="빠른 선택" className="mt-3 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {RECIPE_QUICK_SORTS.map((value, index) => (
            <NextLink
              key={value}
              href={exploreHref({ sort: value })}
              className={cn(chipClass, index === 0 ? chipFilled : chipOutline)}
            >
              {RECIPE_QUICK_SORT_LABELS[value]}
            </NextLink>
          ))}
          <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-white/40" />
          {RECIPE_QUICK_CATEGORIES.map((value) => (
            <NextLink key={value} href={exploreHref({ category: value })} className={cn(chipClass, chipOutline)}>
              {CATEGORY_LABELS[value]}
            </NextLink>
          ))}
        </div>
      </div>
    </GreenField>
  );
}
