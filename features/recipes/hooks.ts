"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { cookingLogsApi, recipesApi, sideDishesApi, unitsApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/queryKeys";
import type { CookingLogCreateRequest, ImportRecipeRequest, Recipe, RecipeCreateRequest, RecipeListParams } from "@/lib/api/contracts";
import { applyRecipeLike } from "@/services/recipeStats";
import { useAuth } from "@/features/auth/hooks";
import { RECIPE_MAX_PAGE_SIZE, RECIPE_PAGE_SIZE } from "./constants";

const POLL_MS = 1500;

/** Query of `useRecipes`: `GET /recipes` params except `offset`, which the hook pages itself. */
export type RecipesQuery = Omit<RecipeListParams, "offset">;

/** Paged `GET /recipes`; `data` is every loaded page in order, `fetchNextPage` loads the next one. */
export function useRecipes(params: RecipesQuery = {}, { enabled = true }: { enabled?: boolean } = {}) {
  const limit = params.limit ?? RECIPE_PAGE_SIZE;
  return useInfiniteQuery({
    queryKey: queryKeys.recipes({ ...params, limit }),
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => recipesApi.list({ ...params, limit, offset: pageParam }),
    getNextPageParam: (lastPage, pages) => (lastPage.length < limit ? undefined : pages.length * limit),
    select: (data) => data.pages.flat(),
    // Keep polling while any recipe is still being collected.
    refetchInterval: (query) => (query.state.data?.pages.some((page) => page.some((r) => r.status === "importing")) ? POLL_MS : false),
  });
}

/**
 * `GET /cooking-logs`, the viewer's own logs newest first. The API has no total: a page shorter than `limit`
 * (an empty one included) is the end.
 */
export function useMyCookingLogs() {
  const { isAuthenticated } = useAuth();
  return useInfiniteQuery({
    queryKey: queryKeys.cookingLogs,
    enabled: isAuthenticated,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => cookingLogsApi.list({ limit: RECIPE_PAGE_SIZE, offset: pageParam }),
    getNextPageParam: (lastPage, pages) => (lastPage.length < RECIPE_PAGE_SIZE ? undefined : pages.length * RECIPE_PAGE_SIZE),
    select: (data) => data.pages.flat(),
  });
}

/**
 * Every recipe of the signed-in user, for the meal pickers (`mine=true`: a meal only takes own recipes).
 * The server pages at most 100, so the remaining pages load in the background.
 */
export function useMyRecipes() {
  const query = useRecipes({ mine: true, sort: "newest", limit: RECIPE_MAX_PAGE_SIZE });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return query;
}

/** Value that follows `value` after it stayed unchanged for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * `GET /recipes/{id}`. While it loads, the summary the list already holds (any cached `GET /recipes` page)
 * stands in as `placeholderData`; `isPlaceholderData` tells the screen it is not the full detail yet.
 */
export function useRecipe(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.recipe(id),
    queryFn: () => recipesApi.detail(id),
    placeholderData: () => {
      for (const [, data] of queryClient.getQueriesData<InfiniteData<Recipe[]>>({ queryKey: queryKeys.recipeLists })) {
        const found = data?.pages.flat().find((recipe) => recipe.id === id && recipe.status === "saved");
        if (found) return found;
      }
      return undefined;
    },
  });
}

function useInvalidateRecipes() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.recipesAll });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    void queryClient.invalidateQueries({ queryKey: queryKeys.mySummary });
    void queryClient.invalidateQueries({ queryKey: queryKeys.cookingLogs });
  };
}

export function useImportRecipe() {
  const invalidate = useInvalidateRecipes();
  return useMutation({ mutationFn: (body: ImportRecipeRequest) => recipesApi.import(body), onSuccess: invalidate });
}

export function useRetryRecipe() {
  const invalidate = useInvalidateRecipes();
  return useMutation({ mutationFn: (id: string) => recipesApi.retry(id), onSuccess: invalidate });
}

export function useRequestRevision() {
  const invalidate = useInvalidateRecipes();
  return useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) => recipesApi.requestRevision(id, comment),
    onSuccess: invalidate,
  });
}

export function useConfirmRecipe() {
  const invalidate = useInvalidateRecipes();
  return useMutation({ mutationFn: (id: string) => recipesApi.confirm(id), onSuccess: invalidate });
}

export function useDeleteRecipe() {
  const invalidate = useInvalidateRecipes();
  return useMutation({ mutationFn: (id: string) => recipesApi.remove(id), onSuccess: invalidate });
}

/* ---------- Side dishes (F-04) ---------- */

export function useSideDishes(recipeId: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.sideDishes(recipeId), queryFn: () => sideDishesApi.list(recipeId), enabled });
}

/** Applies the modal selection as link/unlink calls on this recipe's pairs only. */
export function useSaveSideDishes(recipeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ link, unlink }: { link: string[]; unlink: string[] }) => {
      for (const sideId of link) await sideDishesApi.link(recipeId, sideId);
      for (const sideId of unlink) await sideDishesApi.unlink(recipeId, sideId);
    },
    // Refetch even on failure so the list shows whichever pairs were saved.
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.sideDishes(recipeId) }),
  });
}

/** AI candidates are suggestions only; nothing is linked until the user saves. */
export function useRecommendSideDishes(recipeId: string) {
  return useMutation({ mutationFn: () => sideDishesApi.recommend(recipeId) });
}

/* ---------- Manual recipe input & units (RECIPE-001) ---------- */

export function useCreateRecipe() {
  const invalidate = useInvalidateRecipes();
  return useMutation({ mutationFn: (body: RecipeCreateRequest) => recipesApi.create(body), onSuccess: invalidate });
}

/** Units change only from the admin page, so the list is cached for the session. */
export function useUnits({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.units, queryFn: () => unitsApi.list(), staleTime: Infinity, gcTime: Infinity, enabled });
}

/* ---------- View, like and cook counts (RECIPE-005) ---------- */

/** Counts the signed-in account's first view once per opened detail. Guests and the owner are not counted by the server. */
export function useRecipeView(recipe: Recipe | undefined) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const recordedId = useRef<string | null>(null);
  const recipeId = recipe?.id;
  const countable = !!recipe && recipe.status === "saved" && !recipe.isMine;
  useEffect(() => {
    if (!recipeId || !countable || !isAuthenticated || recordedId.current === recipeId) return;
    recordedId.current = recipeId; // also stops the StrictMode double effect
    recipesApi
      .recordView(recipeId)
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.recipesAll }))
      // A missed view is not worth interrupting the reader.
      .catch(() => {});
  }, [recipeId, countable, isAuthenticated, queryClient]);
}

/** Applies `patch` to the recipe in the detail and every list query. */
function patchRecipeCaches(queryClient: ReturnType<typeof useQueryClient>, recipeId: string, patch: (recipe: Recipe) => Recipe) {
  queryClient.setQueryData<Recipe>(queryKeys.recipe(recipeId), (recipe) => recipe && patch(recipe));
  queryClient.setQueriesData<InfiniteData<Recipe[]>>({ queryKey: queryKeys.recipeLists }, (data) =>
    data && { ...data, pages: data.pages.map((page) => page.map((recipe) => (recipe.id === recipeId ? patch(recipe) : recipe))) },
  );
}

/** Optimistic toggle: counts move at once, a failure puts the previous cache back, and the server's grade is refetched. */
function useRecipeReaction(recipeId: string, send: (on: boolean) => Promise<unknown>, apply: (recipe: Recipe, on: boolean) => Recipe) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (on: boolean) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.recipesAll });
      const previous = queryClient.getQueriesData({ queryKey: queryKeys.recipesAll });
      patchRecipeCaches(queryClient, recipeId, (recipe) => apply(recipe, on));
      return { previous };
    },
    onError: (_error, _on, context) => {
      for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.recipesAll }),
  });
}

/** `mutate(true)` recommends, `mutate(false)` withdraws it. */
export function useRecipeLike(recipeId: string) {
  return useRecipeReaction(recipeId, (on) => (on ? recipesApi.like(recipeId) : recipesApi.unlike(recipeId)), applyRecipeLike);
}

/** Saves a cooking record on the recipe (RECIPE-007); refetches the recipe so `me.cooked`, `stats.cookCount` and the logs follow the server. */
export function useCreateCookingLog(recipeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CookingLogCreateRequest) => recipesApi.createCookingLog(recipeId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recipesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.mySummary });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cookingLogs });
    },
  });
}

/** The viewer's latest cooking log (`GET /cooking-logs?limit=1`) for the home hero; `null` data = no log yet. Refetches with every cooking-log change. */
export function useLatestCookingLog() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [...queryKeys.cookingLogs, "latest"] as const,
    enabled: isAuthenticated,
    queryFn: async () => (await cookingLogsApi.list({ limit: 1 }))[0] ?? null,
  });
}
