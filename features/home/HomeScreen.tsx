"use client";

import { CheckCircle2, ChevronRight } from "lucide-react";
import NextLink from "next/link";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref } from "@/services/auth";
import { recipeTitle } from "@/lib/format";
import { useAuth } from "@/features/auth/hooks";
import { cookHref } from "@/features/meal-plans/DayMealItem";
import { useTodayMeal } from "@/features/meal-plans/hooks";
import { useLatestCookingLog, useRecipes } from "@/features/recipes/hooks";
import { HomeHero, type HeroVariant } from "./HomeHero";
import { LinkCard, RankingList, RecommendedStrip, Section } from "./HomeSections";

const RECOMMEND_COUNT = 6;
const RANKING_COUNT = 5;

/**
 * Home (UI-003). Hero with the latest cooking log (Muzli), the overlapping link card, 오늘의 추천 (`sort=grade` top) and
 * 인기 랭킹 (`sort=cooks` top) in the unslop style. Guests see a non-personal hero; the rest is public data.
 */
export function HomeScreen() {
  const { user, isAuthenticated } = useAuth();
  const latest = useLatestCookingLog();
  const recommended = useRecipes({ sort: "grade", limit: RECOMMEND_COUNT });
  const ranking = useRecipes({ sort: "cooks", limit: RANKING_COUNT });
  const today = useTodayMeal({ enabled: isAuthenticated });

  const variant: HeroVariant = !isAuthenticated
    ? { kind: "guest" }
    : latest.data
      ? { kind: "log", log: latest.data }
      : { kind: "empty" };
  const meal = isAuthenticated ? (today.data?.meal ?? null) : null;

  return (
    <>
      {/* While the latest log loads, a signed-in user sees the quiet no-log hero height, never a flash of guest copy. */}
      <HomeHero
        variant={isAuthenticated && latest.isPending ? { kind: "empty" } : variant}
        username={isAuthenticated ? (user?.username ?? "MY") : null}
        loginHref={authHref(AUTH_ROUTES.login, AUTH_ROUTES.home)}
      />
      <LinkCard />

      {meal && (
        <section aria-label="오늘의 식단" className="page-x mt-3">
          <NextLink
            href={cookHref(meal.entry.id)}
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-hairline bg-surface px-4 py-3"
          >
            <span className="min-w-0">
              <span className="block text-caption text-muted">오늘의 식단</span>
              <span className="block truncate text-body-lg font-bold text-ink">{recipeTitle(meal.main.recipe.title)}</span>
            </span>
            {meal.entry.completedAt ? (
              <span aria-label="요리 완료 상태" className="inline-flex shrink-0 items-center gap-1 text-body-md text-muted">
                <CheckCircle2 className="size-5 text-primary" aria-hidden />
                요리 완료
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 text-body-md text-primary">
                요리 시작
                <ChevronRight className="size-5" aria-hidden />
              </span>
            )}
          </NextLink>
        </section>
      )}

      <Section title="오늘의 추천" moreHref="/explore">
        <RecommendedStrip
          recipes={recommended.data}
          loading={recommended.isPending}
          error={recommended.isError}
          onRetry={() => recommended.refetch()}
        />
      </Section>
      <Section title="인기 랭킹" moreHref="/explore?sort=cooks">
        <RankingList recipes={ranking.data} loading={ranking.isPending} error={ranking.isError} onRetry={() => ranking.refetch()} />
      </Section>
    </>
  );
}
