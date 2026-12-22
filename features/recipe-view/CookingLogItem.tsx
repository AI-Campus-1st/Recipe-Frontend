import { Star } from "lucide-react";
import NextLink from "next/link";
import { GradeSeal } from "@/components/GradeSeal";
import { RecipeImage } from "@/components/RecipeCard";
import type { CookingLogSummary, MyCookingLog } from "@/lib/api/contracts";
import { formatDateWithWeekday } from "@/lib/date";
import { formatMinutes, recipeTitle } from "@/lib/format";
import { RECIPE_ROUTES } from "@/features/recipes/constants";

interface CookingLogItemProps {
  log: CookingLogSummary;
  /** Given in the 요리 기록 list: the row shows the recipe and opens its detail. Omitted on a recipe's own screen. */
  recipe?: MyCookingLog["recipe"];
}

/** One cooking history entry: date, optional rating and memo; with `recipe`, also the recipe summary and a link to it. */
export function CookingLogItem({ log, recipe }: CookingLogItemProps) {
  const details = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-ink">{formatDateWithWeekday(log.mealDate)}</span>
        {log.rating !== null && (
          <span className="inline-flex items-center gap-1 text-caption text-body">
            <Star className="size-3 fill-current text-warning" aria-hidden />
            <span className="sr-only">별점</span>
            {log.rating}
          </span>
        )}
      </div>
      {log.memo && <p className="mt-1 text-body">{log.memo}</p>}
      {!hasReview(log) && <p className="mt-1 text-caption text-muted">요리 완료</p>}
    </>
  );
  if (!recipe) return <li className="rounded-md bg-surface-soft px-3 py-2 text-body-md">{details}</li>;

  const title = recipeTitle(recipe.title);
  return (
    <li>
      <NextLink
        href={RECIPE_ROUTES.detail(recipe.id)}
        className="flex min-h-11 items-start gap-3 rounded-md border border-hairline bg-surface p-3 text-body-md"
      >
        <RecipeImage src={recipe.imageUrl} alt={title} width={72} height={72} className="size-18 shrink-0 rounded-[8px]" />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2">
            <h3 className="truncate text-body-lg font-semibold text-ink">{title}</h3>
            {recipe.grade && (
              <span className="inline-flex shrink-0 items-center gap-1 text-caption text-muted">
                등급 <GradeSeal grade={recipe.grade} />
              </span>
            )}
          </div>
          {details}
          <p className="mt-1 text-caption text-muted">{formatMinutes(recipe.cookMinutes)}</p>
        </div>
      </NextLink>
    </li>
  );
}

export const hasReview = (log: CookingLogSummary) => log.rating !== null || !!log.memo;
