"use client";

import { ChevronRight } from "lucide-react";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { GradeSeal } from "@/components/GradeSeal";
import { InternalLink } from "@/components/Link";
import { RecipeImage } from "@/components/RecipeCard";
import { ErrorState } from "@/components/States";
import type { Recipe } from "@/lib/api/contracts";
import { formatMinutes, recipeTitle } from "@/lib/format";
import { RECIPE_ROUTES } from "@/features/recipes/constants";
import { CATEGORY_LABELS } from "@/features/recipes/labels";
import { RecipeStatsRow } from "@/features/recipes/RecipeStatsRow";

/** The one emphasised surface under the hero: it overlaps the hero's bottom edge and goes to the AI register screen. */
export function LinkCard() {
  return (
    <section
      aria-label="링크로 레시피 만들기"
      className="page-x relative z-10 -mt-10"
    >
      <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface p-4">
        <div className="min-w-0">
          <h2 className="text-heading-md text-ink">링크로 레시피 만들기</h2>
          <p className="mt-1 text-body-md text-muted">YouTube · 만개의레시피 · Instagram</p>
        </div>
        <InternalLink href="/recipes/new" variant="primary" className="shrink-0">
          AI 등록
        </InternalLink>
      </div>
    </section>
  );
}

export function Section({ title, moreHref, children }: { title: string; moreHref?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-8">
      <div className="page-x mb-3 flex items-center justify-between">
        <h2 className="text-heading-md text-ink">{title}</h2>
        {moreHref && (
          <NextLink href={moreHref} className="inline-flex min-h-11 items-center gap-1 text-body-md text-muted">
            더 보기
            <ChevronRight className="size-5" aria-hidden />
          </NextLink>
        )}
      </div>
      {children}
    </section>
  );
}

function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-surface-strong motion-reduce:animate-none ${className}`} />;
}

/** `오늘의 추천`: the top of `sort=grade`, a horizontal strip of wide thumbnails (YouTube thumbnails are 16:9). */
export function RecommendedStrip({ recipes, loading, error, onRetry }: { recipes?: Recipe[]; loading: boolean; error: boolean; onRetry: () => void }) {
  if (error) return <div className="page-x"><ErrorState message="추천 레시피를 불러오지 못했어요." onRetry={onRetry} /></div>;
  if (loading) {
    return (
      <div className="flex gap-3 overflow-hidden px-5" role="status" aria-label="추천 레시피를 불러오는 중">
        {[0, 1, 2].map((i) => (
          <SkeletonBlock key={i} className="h-32 w-40 shrink-0" />
        ))}
      </div>
    );
  }
  if (!recipes || recipes.length === 0) {
    return <p className="page-x rounded-lg text-body-md text-muted">아직 추천할 레시피가 없어요.</p>;
  }
  return (
    <ul className="flex snap-x scroll-pl-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {recipes.map((recipe) => {
        const title = recipeTitle(recipe.title);
        return (
          <li key={recipe.id} className="w-40 shrink-0 snap-start">
            <NextLink href={RECIPE_ROUTES.detail(recipe.id)} className="block rounded-lg" aria-label={`${title} 상세 보기`}>
              <RecipeImage src={recipe.imageUrl} alt={title} width={320} height={180} className="aspect-video w-full rounded-lg" />
              <span className="mt-2 block truncate text-body-lg font-bold text-ink">{title}</span>
              <span className="mt-1 flex items-center gap-1 text-caption text-muted">
                {recipe.stats.grade ? (
                  <>
                    등급 <GradeSeal grade={recipe.stats.grade} />
                  </>
                ) : (
                  "등급 집계 중"
                )}
              </span>
            </NextLink>
          </li>
        );
      })}
    </ul>
  );
}

/** `인기 랭킹`: numbered rows (fixed-width rank column so names start on one line), unslop card style. */
export function RankingList({ recipes, loading, error, onRetry }: { recipes?: Recipe[]; loading: boolean; error: boolean; onRetry: () => void }) {
  if (error) return <div className="page-x"><ErrorState message="랭킹을 불러오지 못했어요." onRetry={onRetry} /></div>;
  if (loading) {
    return (
      <div className="page-x flex flex-col gap-2" role="status" aria-label="랭킹을 불러오는 중">
        {[0, 1].map((i) => (
          <SkeletonBlock key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }
  if (!recipes || recipes.length === 0) return <p className="page-x text-body-md text-muted">아직 랭킹이 없어요.</p>;
  return (
    <ol className="page-x flex flex-col gap-2">
      {recipes.map((recipe, index) => {
        const title = recipeTitle(recipe.title);
        return (
          <li key={recipe.id}>
            <NextLink
              href={RECIPE_ROUTES.detail(recipe.id)}
              aria-label={`${index + 1}위 ${title}`}
              className="flex items-center gap-3 rounded-lg border border-hairline bg-surface p-2"
            >
              <span aria-hidden className="w-6 shrink-0 text-center text-heading-md text-primary">
                {index + 1}
              </span>
              <RecipeImage src={recipe.imageUrl} alt={title} width={72} height={72} className="size-18 shrink-0 rounded-[8px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-body-lg font-bold text-ink">{title}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
                  {recipe.stats.grade && (
                    <span className="inline-flex items-center gap-1">
                      등급 <GradeSeal grade={recipe.stats.grade} />
                    </span>
                  )}
                  <span>
                    {recipe.category ? `${CATEGORY_LABELS[recipe.category]} · ` : ""}
                    {formatMinutes(recipe.cookMinutes)}
                  </span>
                </span>
                <RecipeStatsRow recipeStats={recipe.stats} />
              </span>
            </NextLink>
          </li>
        );
      })}
    </ol>
  );
}
