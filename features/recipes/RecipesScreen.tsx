"use client";

import { ChevronLeft, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { FilterChip } from "@/components/FilterChip";
import { InternalLink } from "@/components/Link";
import { Modal, useModalPresence } from "@/components/Modal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/api/client";
import { type Recipe } from "@/lib/api/contracts";
import { recipeTitle } from "@/lib/format";
import { useRequireAuth } from "@/features/auth/hooks";
import { useMySummary } from "@/features/my/hooks";
import { useDeleteRecipe, useRecipes, useRetryRecipe } from "./hooks";
import {
  RECIPE_PAGE_SIZE,
  RECIPE_QUICK_CATEGORIES,
  RECIPE_QUICK_SORT_LABELS,
  RECIPE_QUICK_SORTS,
  RECIPE_ROUTES,
  RECIPE_SORT_CHIPS,
  RECIPE_SORT_OPTION_LABELS,
  RECIPE_STATUS_FILTER_LABELS,
} from "./constants";
import { CookingHistoryList } from "./CookingHistoryList";
import { activeFilterCount } from "./filters";
import { CATEGORY_LABELS } from "./labels";
import { RecipeFilterSheet } from "./RecipeFilterSheet";
import { RecipeListItem } from "./RecipeListItem";
import { RecipeProgressCard } from "./RecipeProgressCard";
import { RecipeRevisionModal } from "./RecipeRevisionModal";
import { useRecipeFilters } from "./useRecipeFilters";

interface RecipesScreenProps {
  /** 내 레시피 (`mine=true`, status filter, pinned review section) instead of the public 탐색 list. */
  mine?: boolean;
}

export function RecipesScreen({ mine = false }: RecipesScreenProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");
  const toast = useToast();
  const { filters, nameQuery, setNameQuery, update, navigate } = useRecipeFilters();
  // 내 레시피 has two segments: the recipes and the cooking history (`?view=logs`).
  const logsView = mine && searchParams.get("view") === "logs";
  const summary = useMySummary();
  const { q, sort, category } = filters;
  // The status filter has no API: it narrows the loaded 내 레시피 list.
  const status = mine ? filters.status : "all";
  const [filterOpen, setFilterOpen] = useState(false);
  const requireAuth = useRequireAuth();
  const [revisionTargetId, setRevisionTargetId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Recipe | null>(null);
  const deletePresence = useModalPresence(deleteTarget);
  const filterCount = activeFilterCount(filters, { withStatus: mine });

  // Search, sort and paging all run on the server (`GET /recipes`); "더 보기" loads the next page.
  const recipes = useRecipes({ q, category, mine, sort, limit: RECIPE_PAGE_SIZE }, { enabled: !logsView });
  const loaded = recipes.data;
  const visible = loaded && status !== "all" ? loaded.filter((recipe) => recipe.status === status) : loaded;
  // 내 레시피 pins what needs attention above the rest: collecting, then review/failed.
  const collecting = mine ? (visible?.filter((r) => r.status === "importing") ?? []) : [];
  const attention = mine ? (visible?.filter((r) => r.status === "needs_review" || r.status === "failed") ?? []) : [];
  const pinned = new Set([...collecting, ...attention].map((r) => r.id));
  const rest = visible?.filter((r) => !pinned.has(r.id)) ?? [];
  // Always show the latest data (the list keeps polling while recipes are being collected).
  const revisionTarget = loaded?.find((r) => r.id === revisionTargetId) ?? null;
  const retry = useRetryRecipe();
  const remove = useDeleteRecipe();

  // Scroll to a recipe opened from the duplicate-URL notice.
  useEffect(() => {
    if (!highlightId || !recipes.data) return;
    document.getElementById(`recipe-${highlightId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlightId, recipes.data]);

  const onRetry = (recipe: Recipe) =>
    retry.mutate(recipe.id, {
      onSuccess: () => toast.show({ type: "success", message: "기존 URL로 다시 수집을 시작했어요." }),
      onError: (err) => toast.show({ type: "error", message: `재시도하지 못했어요. ${errorMessage(err)}` }),
    });

  const onConfirmDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(deleteTarget.id, {
      onSuccess: () => {
        toast.show({ type: "success", message: "레시피를 삭제했어요." });
        setDeleteTarget(null);
      },
      onError: (err) => {
        toast.show({ type: "error", message: `삭제하지 못했어요. ${errorMessage(err)}` });
        setDeleteTarget(null);
      },
    });
  };

  const renderItem = (recipe: Recipe) => (
    <RecipeListItem
      key={recipe.id}
      recipe={recipe}
      highlighted={recipe.id === highlightId}
      retrying={retry.isPending && retry.variables === recipe.id}
      onOpen={(r) => router.push(RECIPE_ROUTES.detail(r.id))}
      onReview={(r) => setRevisionTargetId(r.id)}
      onRetry={onRetry}
      onDelete={(target) => requireAuth(() => setDeleteTarget(target), { reason: "delete-recipe" })}
    />
  );

  return (
    <>
      {mine ? (
        <ScreenHeader
          title="내 레시피"
          trailing={
            <InternalLink href="/recipes/new" variant="ghost" size="sm" className="gap-1">
              <Plus className="size-5" aria-hidden />
              등록
            </InternalLink>
          }
        />
      ) : (
        <h1 className="sr-only">레시피 탐색</h1>
      )}

      <div className={cn("sticky z-20 bg-canvas", mine ? "top-[var(--app-header-height)]" : "top-0 pt-2")}>
        {mine && (
          <div role="tablist" aria-label="내 레시피 보기" className="mx-5 mt-2 mb-1 flex gap-1 rounded-md bg-surface-strong p-1">
            {[
              { key: "recipes", label: "레시피", count: summary.data?.recipeCount, active: !logsView },
              { key: "logs", label: "요리 기록", count: summary.data?.cookingLogCount, active: logsView },
            ].map(({ key, label, count, active }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => !active && navigate(key === "logs" ? "view=logs" : "")}
                className={cn(
                  "min-h-11 flex-1 rounded-[8px] text-label",
                  active ? "bg-surface font-semibold text-ink ring-1 ring-hairline" : "text-muted",
                )}
              >
                {label}
                {count !== undefined && <span className="ml-1">{count}</span>}
              </button>
            ))}
          </div>
        )}
        {!logsView && <div className={cn("flex gap-2 py-1", mine ? "px-5" : "pr-5 pl-1")}>
          {/* 탐색 is opened from 홈 (UI-008): back returns there; the 홈 tab stays lit. */}
          {!mine && (
            <button
              type="button"
              aria-label="뒤로 가기"
              onClick={() => router.push("/")}
              className="flex size-11 shrink-0 items-center justify-center rounded-md text-ink hover:bg-surface-soft"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </button>
          )}
          <div role="search" className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              aria-label="레시피 이름 검색"
              placeholder={mine ? "내 레시피 검색" : "레시피 이름으로 찾기"}
              value={nameQuery}
              onChange={(event) => setNameQuery(event.target.value)}
              maxLength={50}
              className={cn(
                "min-h-11 w-full rounded-md border border-border-strong bg-surface pr-11 pl-9 text-body-lg text-ink placeholder:text-muted outline-none",
                "focus:border-secondary focus:ring-2 focus:ring-primary-soft [&::-webkit-search-cancel-button]:hidden",
              )}
            />
            {nameQuery && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => setNameQuery("")}
                className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center text-muted"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          {/* 탐색 sorts with the quick chips below; 내 레시피 has no chips, so the dropdown stays. */}
          {mine && (
            <select
              aria-label="정렬"
              value={sort}
              onChange={(event) => update({ sort: event.target.value as typeof sort })}
              className="min-h-11 shrink-0 rounded-md border border-border-strong bg-surface px-2 text-label text-ink outline-none focus:border-secondary focus:ring-2 focus:ring-primary-soft"
            >
              {RECIPE_SORT_CHIPS.map((value) => (
                <option key={value} value={value}>
                  {RECIPE_SORT_OPTION_LABELS[value]}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            aria-label={filterCount > 0 ? `필터, ${filterCount}개 적용` : "필터"}
            aria-haspopup="dialog"
            onClick={() => setFilterOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-label text-ink"
          >
            <SlidersHorizontal className="size-5" aria-hidden />
            필터
            {filterCount > 0 && (
              <span aria-hidden className="flex size-5 items-center justify-center rounded-sm bg-primary text-badge text-accent">
                {filterCount}
              </span>
            )}
          </button>
        </div>}
        {!mine && (
          <div className="flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="빠른 선택">
            {RECIPE_QUICK_SORTS.map((value) => (
              <FilterChip key={value} selected={sort === value} onClick={() => update({ sort: value })}>
                {RECIPE_QUICK_SORT_LABELS[value]}
              </FilterChip>
            ))}
            <span aria-hidden className="h-6 w-px shrink-0 bg-hairline" />
            {RECIPE_QUICK_CATEGORIES.map((value) => (
              <FilterChip key={value} selected={category === value} onClick={() => update({ category: category === value ? null : value })}>
                {CATEGORY_LABELS[value]}
              </FilterChip>
            ))}
          </div>
        )}
      </div>

      <section className="page-x pt-3 pb-20" aria-label={logsView ? "요리 기록" : "레시피 목록"}>
        {logsView ? (
          <CookingHistoryList />
        ) : recipes.isPending ? (
          <LoadingState label="레시피를 불러오는 중" />
        ) : recipes.isError ? (
          <ErrorState message={errorMessage(recipes.error)} onRetry={() => recipes.refetch()} retrying={recipes.isFetching} />
        ) : visible && visible.length === 0 && q ? (
          <EmptyState
            title={`'${q}' 이름의 레시피가 없어요`}
            description="다른 이름으로 찾거나 검색어를 지워 주세요."
            action={
              <Button variant="secondary" onClick={() => setNameQuery("")}>
                검색어 지우기
              </Button>
            }
          />
        ) : visible && visible.length === 0 ? (
          <EmptyState
            title={
              status !== "all"
                ? `${RECIPE_STATUS_FILTER_LABELS[status]} 레시피가 없어요`
                : category
                  ? `${CATEGORY_LABELS[category]} 레시피가 없어요`
                  : mine
                    ? "내 레시피가 없어요"
                    : "저장된 레시피가 없어요"
            }
            description="레시피 URL을 등록하면 식단에 사용할 수 있어요."
            action={
              <InternalLink href="/recipes/new" variant="primary">
                레시피 등록
              </InternalLink>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
            {collecting.length > 0 && (
              <ul aria-label="분석 중인 레시피" className="flex flex-col gap-3">
                {collecting.map((recipe) => (
                  <RecipeProgressCard key={recipe.id} recipe={recipe} />
                ))}
              </ul>
            )}
            {attention.length > 0 && (
              <section aria-labelledby="attention-title">
                <h2 id="attention-title" className="mb-2 text-heading-sm text-ink">
                  검토 필요 {attention.length}건
                </h2>
                <ul className="flex flex-col gap-3">{attention.map(renderItem)}</ul>
              </section>
            )}
            {rest.length > 0 && <ul className="flex flex-col gap-3">{rest.map(renderItem)}</ul>}
          </div>
        )}
        {!logsView && recipes.isSuccess && recipes.hasNextPage && (
          <div className="mt-4 flex">
            <Button variant="secondary" className="flex-1" onClick={() => recipes.fetchNextPage()} loading={recipes.isFetchingNextPage}>
              더 보기
            </Button>
          </div>
        )}
      </section>

      <RecipeFilterSheet
        open={filterOpen}
        filters={filters}
        withStatus={mine}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          update(next);
          setFilterOpen(false);
        }}
      />
      <RecipeRevisionModal recipe={revisionTarget} onClose={() => setRevisionTargetId(null)} />
      <Modal
        open={deletePresence.open}
        onExited={deletePresence.onExited}
        onClose={() => setDeleteTarget(null)}
        title="레시피 삭제"
        description={
          deletePresence.value && (
            <>
              <strong className="text-ink">{recipeTitle(deletePresence.value.title)}</strong>을(를) 삭제할까요? 삭제한 레시피는 되돌릴 수
              없어요.
            </>
          )
        }
        busy={remove.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={remove.isPending}>
              취소
            </Button>
            <Button variant="destructive" onClick={onConfirmDelete} loading={remove.isPending}>
              삭제
            </Button>
          </>
        }
      />
    </>
  );
}
