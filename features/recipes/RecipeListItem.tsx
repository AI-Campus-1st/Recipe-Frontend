"use client";

import { Trash2 } from "lucide-react";
import NextLink from "next/link";
import { Accordion } from "@/components/Accordion";
import { Button } from "@/components/Button";
import { RecipeImage } from "@/components/RecipeCard";
import { StatusBadge } from "@/components/StatusBadge";
import { cn } from "@/lib/cn";
import type { Recipe } from "@/lib/api/contracts";
import { formatMinutes, recipeTitle } from "@/lib/format";
import { CookingLogItem } from "@/features/recipe-view/CookingLogItem";
import { RECIPE_ROUTES } from "./constants";
import { CATEGORY_LABELS, STATUS_BADGE } from "./labels";
import { RecipeGradeBadge } from "./RecipeGradeBadge";
import { RecipeStatsRow } from "./RecipeStatsRow";

interface RecipeListItemProps {
  recipe: Recipe;
  highlighted?: boolean;
  retrying?: boolean;
  onReview: (recipe: Recipe) => void;
  onRetry: (recipe: Recipe) => void;
  onDelete: (recipe: Recipe) => void;
}

export function RecipeListItem({ recipe, highlighted, retrying, onReview, onRetry, onDelete }: RecipeListItemProps) {
  const title = recipeTitle(recipe.title);
  const badge = STATUS_BADGE[recipe.status];
  // Recipes still being collected or reviewed have no confirmed detail to show yet.
  const openable = recipe.status === "saved";
  // Changing a recipe is the owner's only: other users' saved recipes are read-only.
  const owned = recipe.isMine;

  const summary = (
    <>
      <RecipeImage src={recipe.imageUrl} alt={title} width={72} height={72} className="size-18 shrink-0 rounded-md" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="truncate pr-9 text-body-lg font-semibold text-ink">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          {/* A saved recipe of someone else needs no status; the grade takes its place. */}
          {owned || recipe.status !== "saved" ? <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge> : null}
          {recipe.status === "saved" && <RecipeGradeBadge recipeGrade={recipe.stats} />}
          {recipe.status === "saved" && (
            <span className="text-caption text-muted">
              {recipe.category ? `${CATEGORY_LABELS[recipe.category]} · ` : ""}
              {formatMinutes(recipe.cookMinutes)}
            </span>
          )}
        </div>
        {recipe.status === "saved" && <RecipeStatsRow recipeStats={recipe.stats} />}
        {recipe.status === "saved" && !owned && recipe.ownerUsername && (
          <p className="truncate text-caption text-muted">작성자 {recipe.ownerUsername}</p>
        )}
        {recipe.status === "importing" && <p className="truncate text-caption text-muted">{recipe.sourceUrl}</p>}
        {recipe.status === "failed" && (
          <p className="text-caption text-body">
            {recipe.failureReason}
            <span className="block truncate text-muted">{recipe.sourceUrl}</span>
          </p>
        )}
      </div>
    </>
  );

  return (
    <li
      id={`recipe-${recipe.id}`}
      aria-label={title}
      className={cn(
        "rounded-lg border bg-surface p-2 transition-colors",
        highlighted ? "border-primary ring-2 ring-primary" : "border-hairline",
        recipe.status === "needs_review" && owned && !highlighted && "border-transparent bg-warning-soft",
      )}
    >
      <div className="relative">
        {openable ? (
          // No prefetch: the list grows with every "더 보기".
          <NextLink
            href={RECIPE_ROUTES.detail(recipe.id)}
            prefetch={false}
            aria-label={`${title} 상세 보기`}
            className="flex w-full gap-3 rounded-sm"
          >
            {summary}
          </NextLink>
        ) : (
          <div className="flex gap-3">{summary}</div>
        )}
        {owned && (
          <button
            type="button"
            aria-label={`${title} 삭제`}
            onClick={() => onDelete(recipe)}
            className="absolute -top-2 -right-2 flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-soft hover:text-error"
          >
            <Trash2 className="size-5" aria-hidden />
          </button>
        )}
      </div>

      {owned && recipe.status === "needs_review" && (
        <div className="mt-2 flex px-1 pb-1">
          <Button size="sm" className="flex-1" onClick={() => onReview(recipe)}>
            검토하고 저장하기
          </Button>
        </div>
      )}
      {owned && recipe.status === "failed" && (
        <div className="mt-2 flex gap-2 px-1 pb-1 [&>*]:flex-1">
          <Button size="sm" variant="secondary" onClick={() => onRetry(recipe)} loading={retrying}>
            재시도
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onReview(recipe)}>
            수정 요청
          </Button>
        </div>
      )}

      {recipe.cookingLogs.length > 0 && (
        <Accordion
          className="mx-1 mt-2 border-t border-hairline"
          compact
          header={<span className="text-label text-body">요리 기록 {recipe.cookingLogs.length}회</span>}
        >
          <ul className="flex flex-col gap-2 pb-1">
            {recipe.cookingLogs.map((log) => (
              <CookingLogItem key={log.id} log={log} />
            ))}
          </ul>
        </Accordion>
      )}
    </li>
  );
}
