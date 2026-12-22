"use client";

import { useState } from "react";
import type { MealEntry } from "@/lib/api/contracts";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref } from "@/services/auth";
import { useAuth } from "@/features/auth/hooks";
import { useTodayMeals } from "@/features/meal-plans/hooks";
import { MealRecordSheet } from "@/features/meal-plans/MealRecordSheet";
import { useLatestCookingLog, useRecipes } from "@/features/recipes/hooks";
import { useShoppingSummary } from "@/features/shopping/hooks";
import { HomeHeader } from "./HomeHeader";
import { GuestLead, LatestLogLead, NoLogLead, TodayMealsLead } from "./HomeLead";
import { LinkCard, RankingList, RecommendedStrip, Section } from "./HomeSections";

const RECOMMEND_COUNT = 6;
const RANKING_COUNT = 5;

/**
 * Home (UI-003, UI-008 layout H2): green field (search, cart badge, quick chips), the link card on its curved edge, then on
 * white today's meals, else the latest cooking log, else the no-log invitation (guests: the intro), 오늘의 추천, 인기 랭킹.
 */
export function HomeScreen() {
  const { isAuthenticated } = useAuth();
  const latest = useLatestCookingLog();
  const recommended = useRecipes({ sort: "grade", limit: RECOMMEND_COUNT });
  const ranking = useRecipes({ sort: "cooks", limit: RANKING_COUNT });
  const today = useTodayMeals({ enabled: isAuthenticated });
  const summary = useShoppingSummary({ enabled: isAuthenticated });
  const [recordTarget, setRecordTarget] = useState<string | null>(null);

  const meals = isAuthenticated && today.data && today.data.meals.length > 0 ? today.data : null;
  // While today's meal or the latest log loads, a signed-in user sees nothing in the lead slot (no flash of guest or no-log copy).
  const leadPending = isAuthenticated && (today.isPending || (!meals && latest.isPending));

  return (
    <>
      <HomeHeader loginHref={isAuthenticated ? null : authHref(AUTH_ROUTES.login, AUTH_ROUTES.home)} neededCount={summary.data?.neededCount ?? 0} />
      <LinkCard />
      {!isAuthenticated ? (
        <GuestLead />
      ) : leadPending ? (
        <div aria-hidden className="page-x pt-5">
          <div className="h-32 animate-pulse rounded-md bg-surface-strong motion-reduce:animate-none" />
        </div>
      ) : meals ? (
        <TodayMealsLead today={meals} onRecord={(meal: MealEntry) => setRecordTarget(meal.id)} />
      ) : latest.data ? (
        <LatestLogLead log={latest.data} />
      ) : (
        <NoLogLead />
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
      <MealRecordSheet entry={today.data?.meals.find((meal) => meal.id === recordTarget) ?? null} onClose={() => setRecordTarget(null)} />
    </>
  );
}
