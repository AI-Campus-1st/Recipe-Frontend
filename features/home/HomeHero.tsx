"use client";

import { ChevronRight } from "lucide-react";
import NextLink from "next/link";
import { RatingStars } from "@/components/RatingStars";
import { RecipeImage } from "@/components/RecipeCard";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref } from "@/services/auth";
import type { MyCookingLog } from "@/lib/api/contracts";
import { formatMonthDay } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { RECIPE_ROUTES } from "@/features/recipes/constants";
import { heroNameClass } from "./heroName";

const onGreenButton =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-surface px-4 text-button text-primary hover:bg-primary-soft";

export type HeroVariant = { kind: "log"; log: MyCookingLog } | { kind: "empty" } | { kind: "guest" };

interface HomeHeroProps {
  variant: HeroVariant;
  /** Signed-in username for the header link to MY; `null` for guests. */
  username: string | null;
  /** The link card overlaps the hero's bottom edge, so the hero keeps room for it. */
  loginHref: string;
}

/**
 * Home top (Muzli direction, owner decision 2026-12-22): a deep-green field with the latest cooking log's dish name
 * in large type. Three variants: `log` (latest record), `empty` (signed in, no record yet: invites the first record),
 * `guest` (not personal: what the app is). Lime appears only here on green (stars).
 */
export function HomeHero({ variant, username, loginHref }: HomeHeroProps) {
  return (
    <section aria-label="요리 기록" className="rounded-b-xl bg-primary pb-14 text-on-primary">
      <div className="page-x flex min-h-[var(--app-header-height)] items-center justify-between gap-3">
        <p className="text-heading-lg text-white">요리담</p>
        {username ? (
          <NextLink href="/my" className="inline-flex min-h-11 max-w-32 items-center truncate text-body-md text-white/80">
            {username}
          </NextLink>
        ) : (
          <NextLink href={loginHref} className="inline-flex min-h-11 items-center text-body-md text-white">
            로그인
          </NextLink>
        )}
      </div>
      <div className="page-x pt-2">
        {variant.kind === "log" ? <LatestLog log={variant.log} /> : variant.kind === "empty" ? <NoLog /> : <GuestIntro />}
      </div>
    </section>
  );
}

function LatestLog({ log }: { log: MyCookingLog }) {
  const title = recipeTitle(log.recipe.title);
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-body-md text-white/80">최근 요리 기록</h2>
        <NextLink href="/recipes?view=logs" className="inline-flex min-h-11 items-center gap-1 text-body-md text-white/80">
          전체
          <ChevronRight className="size-5" aria-hidden />
        </NextLink>
      </div>
      <NextLink href={RECIPE_ROUTES.detail(log.recipe.id)} aria-label={`${title} 상세 보기`} className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className={heroNameClass(title)}>{title}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-md text-white/80">
            <span>{formatMonthDay(log.mealDate)}</span>
            {log.rating !== null && <RatingStars rating={log.rating} tone="on-primary" />}
          </p>
          {log.memo && <p className="mt-1 line-clamp-2 text-body-md text-white/80">“{log.memo}”</p>}
        </div>
        <RecipeImage
          src={log.recipe.imageUrl}
          alt={title}
          width={96}
          height={96}
          priority
          className="size-24 shrink-0 rounded-lg border border-white/20"
        />
      </NextLink>
    </>
  );
}

function NoLog() {
  return (
    <>
      <h2 className="text-body-md text-white/80">최근 요리 기록</h2>
      <p className="mt-2 text-heading-lg text-white">아직 요리 기록이 없어요</p>
      <p className="mt-2 text-pretty text-body-md text-white/80">레시피를 보고 요리한 뒤 “요리 완료”를 누르면 여기에 가장 먼저 보여요.</p>
      <NextLink href={AUTH_ROUTES.explore} className={`${onGreenButton} mt-4`}>
        레시피 고르고 첫 기록 남기기
      </NextLink>
    </>
  );
}

function GuestIntro() {
  return (
    <>
      <h2 className="text-display text-white">
        링크 하나로 만드는
        <br />
        나만의 레시피북
      </h2>
      <p className="mt-3 text-pretty text-body-md text-white/80">공개 레시피를 둘러보고, 로그인하면 내 레시피와 요리 기록을 남길 수 있어요.</p>
      <div className="mt-4 flex gap-2">
        <NextLink href={AUTH_ROUTES.explore} className={onGreenButton}>
          레시피 둘러보기
        </NextLink>
        <NextLink href={authHref(AUTH_ROUTES.signup, AUTH_ROUTES.home)} className="inline-flex min-h-11 items-center px-3 text-button text-white">
          회원가입
        </NextLink>
      </div>
    </>
  );
}
