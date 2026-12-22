"use client";

import { Check, ChevronRight } from "lucide-react";
import NextLink from "next/link";
import { buttonClass } from "@/components/Button";
import { RatingStars } from "@/components/RatingStars";
import { RecipeImage } from "@/components/RecipeCard";
import type { MealEntry, MyCookingLog, TodayMealResponse } from "@/lib/api/contracts";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { formatMonthDay, parseISODate, weekdayLabel } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { authHref } from "@/services/auth";
import { RECIPE_ROUTES } from "@/features/recipes/constants";
import { CATEGORY_LABELS } from "@/features/recipes/labels";

const moreLink = "inline-flex min-h-11 items-center gap-0.5 text-body-md text-muted";

function LeadHeading({ children, trailing }: { children: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 className="text-heading-md text-ink">{children}</h2>
      {trailing}
    </div>
  );
}

/** `12/22 (화)` for the 오늘의 식단 heading. */
function shortDate(date: string): string {
  const d = parseISODate(date);
  return `${d.getMonth() + 1}/${d.getDate()} (${weekdayLabel(date)})`;
}

/**
 * Signed in with a meal today: one row per recipe (no main/side split), each with its category, servings and `기록하기`
 * (completes that meal and saves rating and memo to its one log, never a second one) or `완료`.
 */
export function TodayMealsLead({ today, onRecord }: { today: TodayMealResponse; onRecord: (meal: MealEntry) => void }) {
  const done = today.meals.filter((meal) => meal.completedAt).length;
  return (
    <section aria-label="오늘의 식단" className="page-x pt-5">
      <LeadHeading
        trailing={
          <NextLink href="/meals" className={moreLink}>
            캘린더
            <ChevronRight className="size-4" aria-hidden />
          </NextLink>
        }
      >
        오늘의 식단 <span className="text-body-md font-normal text-muted">{shortDate(today.date)} · {done}/{today.meals.length} 완료</span>
      </LeadHeading>
      <ul className="mt-1 divide-y divide-hairline">
        {today.meals.map((item) => {
          const title = recipeTitle(item.recipe.title);
          return (
            <li key={item.id} className="flex min-h-14 items-center gap-3 py-2">
              <RecipeImage src={item.recipe.imageUrl} alt={title} width={40} height={40} className="size-10 shrink-0 rounded-[10px]" />
              <NextLink href={RECIPE_ROUTES.detail(item.recipe.id)} className="min-w-0 flex-1">
                <span className="block truncate text-body-lg font-bold text-ink">{title}</span>
                <span className="block text-body-md text-muted">
                  {item.recipe.category ? `${CATEGORY_LABELS[item.recipe.category]} · ` : ""}
                  {item.servings}인분
                </span>
              </NextLink>
              {item.completedAt ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-body-md font-bold text-primary">
                  <Check className="size-4" strokeWidth={2.5} aria-hidden />
                  완료
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`${title} 기록하기`}
                  onClick={() => onRecord(item)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] bg-primary-soft px-3 text-label font-bold text-primary"
                >
                  기록하기
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Signed in, no meal today: the latest cooking log. */
export function LatestLogLead({ log }: { log: MyCookingLog }) {
  const title = recipeTitle(log.recipe.title);
  return (
    <section aria-label="최근 요리 기록" className="page-x pt-5">
      <LeadHeading
        trailing={
          <NextLink href="/recipes?view=logs" className={moreLink}>
            전체
            <ChevronRight className="size-4" aria-hidden />
          </NextLink>
        }
      >
        최근 요리 기록
      </LeadHeading>
      <NextLink href={RECIPE_ROUTES.detail(log.recipe.id)} aria-label={`${title} 상세 보기`} className="mt-1 flex items-start gap-4">
        <RecipeImage src={log.recipe.imageUrl} alt={title} width={56} height={56} className="size-14 shrink-0 rounded-md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-heading-md text-ink">{title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-md text-muted">
            <span>{formatMonthDay(log.mealDate)}</span>
            {log.rating !== null && <RatingStars rating={log.rating} />}
          </span>
          {log.memo && <span className="mt-1 line-clamp-2 block text-body-md text-muted">“{log.memo}”</span>}
        </span>
      </NextLink>
    </section>
  );
}

/** Signed in, no meal and no log yet. */
export function NoLogLead() {
  return (
    <section aria-label="최근 요리 기록" className="page-x pt-5">
      <LeadHeading>최근 요리 기록</LeadHeading>
      <h3 className="mt-1 text-heading-md text-ink">아직 요리 기록이 없어요</h3>
      <p className="mt-1 text-pretty text-body-md text-muted">요리한 뒤 “기록하기”를 누르면 여기에 가장 먼저 보여요.</p>
      <NextLink href={AUTH_ROUTES.explore} className={buttonClass("primary", "lg", "mt-4")}>
        레시피 고르고 첫 기록 남기기
      </NextLink>
    </section>
  );
}

/** Guests: what the app is, no personal data. */
export function GuestLead() {
  return (
    <section aria-label="요리담 소개" className="page-x pt-6">
      <h2 className="text-display text-ink">
        링크 하나로 만드는
        <br />
        나만의 레시피북
      </h2>
      <p className="mt-3 text-pretty text-body-md text-muted">공개 레시피를 둘러보고, 로그인하면 내 레시피와 요리 기록을 남길 수 있어요.</p>
      <div className="mt-5 flex gap-3">
        <NextLink href={AUTH_ROUTES.explore} className={buttonClass("primary", "lg", "flex-1")}>
          레시피 둘러보기
        </NextLink>
        <NextLink href={authHref(AUTH_ROUTES.signup, AUTH_ROUTES.home)} className={buttonClass("secondary", "lg", "flex-1")}>
          회원가입
        </NextLink>
      </div>
    </section>
  );
}
