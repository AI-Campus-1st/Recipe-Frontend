"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/Button";
import { ExternalLink } from "@/components/Link";
import { RecipeCard } from "@/components/RecipeCard";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { errorMessage } from "@/lib/api/client";
import { formatMinutes, formatServings, recipeTitle } from "@/lib/format";
import { sourceLink } from "@/lib/sourceLink";
import { useAuth, usePendingAction, useRequireAuth } from "@/features/auth/hooks";
import { RecipeScreenFallback, RecipeView } from "@/features/recipe-view/RecipeView";
import { RECIPE_ROUTES } from "./constants";
import { CookingLogSheet } from "./CookingLogSheet";
import { useRecipe, useRecipeView, useSideDishes } from "./hooks";
import { RecipeDetailSkeleton } from "./RecipeDetailSkeleton";
import { CATEGORY_LABELS } from "./labels";
import { RecipeGradeBadge } from "./RecipeGradeBadge";
import { RecipeReactionButtons } from "./RecipeReactionButtons";
import { RecipeStatsRow } from "./RecipeStatsRow";
import { SideDishModal } from "./SideDishModal";

/**
 * Saved recipe detail. The bottom bar holds the two CTAs (RECIPE-007): `요리 완료 · 기록하기` (record sheet, no meal needed)
 * and `원본 영상 보기` (the recipe's `sourceUrl`; hidden without one). There is no step-by-step cooking mode.
 */
export function RecipeDetailScreen({ recipeId }: { recipeId: string }) {
  const recipe = useRecipe(recipeId);
  const { isAuthenticated } = useAuth();
  // Started here, not in the section below, so it runs in parallel with the detail request instead of after it.
  const sides = useSideDishes(recipeId, { enabled: isAuthenticated });
  const [logOpen, setLogOpen] = useState(false);
  const requireAuth = useRequireAuth();
  // Both hooks stay above the early returns below; a guest's tap continues after login.
  usePendingAction("cook", () => setLogOpen(true), recipe.isSuccess && !recipe.isPlaceholderData);
  useRecipeView(recipe.isPlaceholderData ? undefined : recipe.data);

  if (recipe.isPending) return <RecipeDetailSkeleton />;
  if (recipe.isError) {
    return (
      <RecipeScreenFallback
        title="레시피 상세"
        error={errorMessage(recipe.error)}
        onRetry={() => recipe.refetch()}
        retrying={recipe.isFetching}
      />
    );
  }

  const data = recipe.data;
  // The list's copy is only a summary (and may be stale): show it as the skeleton's head until the real detail arrives.
  if (recipe.isPlaceholderData) return <RecipeDetailSkeleton summary={data} />;
  const source = sourceLink(data.sourceUrl);
  return (
    <>
      <ScreenHeader title={recipeTitle(data.title)} back />
      <RecipeView
        recipe={data}
        meta={
          <>
            <RecipeGradeBadge recipeGrade={data.stats} />
            <span className="text-body-md text-body">기준 {formatServings(data.baseServings)}</span>
            {data.category && <span className="text-caption text-muted">{CATEGORY_LABELS[data.category]}</span>}
            {data.me?.cooked && <StatusBadge tone="success">요리해 봤어요</StatusBadge>}
          </>
        }
        actions={
          <>
            <RecipeStatsRow recipeStats={data.stats} />
            {data.ownerUsername && <p className="text-caption text-muted">작성자 {data.ownerUsername}</p>}
            <RecipeReactionButtons recipe={data} />
          </>
        }
        steps={data.steps}
        stepsCaption="(요약·참고용)"
        logs={data.cookingLogs}
        logsTitle="내 요리 기록"
        allLogs
        ingredientsCaption={`${formatServings(data.baseServings)} 기준 필요량`}
        ingredients={data.ingredients}
      >
        {isAuthenticated && <SideDishSection recipeId={data.id} editable={data.isMine} sides={sides} />}
      </RecipeView>
      <div aria-hidden className="h-24" />
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[var(--app-max-width)] border-t border-hairline bg-surface px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="flex gap-2">
          {source && (
            <ExternalLink href={source.href} variant="secondary" className="shrink-0 px-4">
              {source.label}
            </ExternalLink>
          )}
          <Button
            className="flex-1"
            icon={<Check className="size-5" aria-hidden />}
            onClick={() => requireAuth(() => setLogOpen(true), { reason: "cook", pending: { key: "cook" } })}
          >
            요리 완료 · 기록하기
          </Button>
        </div>
      </div>
      <CookingLogSheet recipe={logOpen ? data : null} onClose={() => setLogOpen(false)} />
    </>
  );
}

/** User-linked side dishes (F-04): list, open their detail, and edit the links in a modal. */
function SideDishSection({
  recipeId,
  editable,
  sides,
}: {
  recipeId: string;
  editable: boolean;
  sides: ReturnType<typeof useSideDishes>;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <section aria-labelledby="sides-title">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 id="sides-title" className="text-heading-sm text-ink">
          곁들임 레시피
        </h3>
        {editable && (
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)} disabled={!sides.isSuccess}>
            곁들임 레시피 연결
          </Button>
        )}
      </div>
      {sides.isPending ? (
        <p className="text-body-md text-muted">곁들임 레시피를 불러오는 중이에요.</p>
      ) : sides.isError ? (
        <div role="alert" className="flex items-center gap-2 text-body-md text-error">
          <span className="flex-1">곁들임 레시피를 불러오지 못했어요. {errorMessage(sides.error)}</span>
          <Button variant="ghost" size="sm" onClick={() => sides.refetch()} loading={sides.isFetching}>
            다시 시도
          </Button>
        </div>
      ) : sides.data.length === 0 ? (
        <p className="text-body-md text-muted">연결된 곁들임 레시피가 없어요.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sides.data.map((side) => (
            <li key={side.id} className="rounded-md border border-hairline p-3">
              <RecipeCard recipe={side} href={RECIPE_ROUTES.detail(side.id)} meta={formatMinutes(side.cookMinutes)} />
            </li>
          ))}
        </ul>
      )}
      <SideDishModal recipeId={recipeId} linked={editing && sides.isSuccess ? sides.data : null} onClose={() => setEditing(false)} />
    </section>
  );
}
