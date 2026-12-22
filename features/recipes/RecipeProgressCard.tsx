import { Play } from "lucide-react";
import type { Recipe } from "@/lib/api/contracts";
import { recipeTitle } from "@/lib/format";

/** `host/path…` of the source URL, short enough for one line. */
function shortSource(url: string | null): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/**
 * Card for a recipe the AI is still collecting (RECIPE-009). The API reports no percentage or step, so the bar is
 * indeterminate and the text says so; the list polls and the card turns into a review or failure card on its own.
 */
export function RecipeProgressCard({ recipe }: { recipe: Recipe }) {
  const name = recipe.title ? recipeTitle(recipe.title) : shortSource(recipe.sourceUrl);
  return (
    <li id={`recipe-${recipe.id}`} aria-label={name} className="rounded-md border border-primary/25 bg-primary-soft p-4">
      <div className="flex gap-3">
        <div aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-sm bg-surface-strong text-muted">
          <Play className="size-5" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <h3 className="truncate text-body-lg font-semibold text-ink">{name}</h3>
          <p className="text-caption text-body">AI가 분석 중이에요 · 보통 1분 안팎</p>
          <div role="progressbar" aria-label={`${name} AI 분석 진행 중`} className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-strong">
            <div className="h-full w-2/5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
          </div>
        </div>
      </div>
      <p className="mt-3 text-caption text-muted">끝나면 이 화면에 “검토 필요”로 올라와요. 기다리지 않아도 돼요.</p>
    </li>
  );
}
