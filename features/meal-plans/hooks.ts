"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mealPlansApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/queryKeys";
import type { AddMealsRequest, CookingReviewRequest, ISODate, UpdateMealRequest } from "@/lib/api/contracts";

export function useMonthPlan(month: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.month(month), queryFn: () => mealPlansApi.month(month), enabled });
}

/** Today's meals for the home lead; refetches with every meal or log change. */
export function useTodayMeals({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.today, queryFn: () => mealPlansApi.today(), enabled });
}

/**
 * Every meal change moves the calendar, the home lead, the shopping lists (needed counts, returned items) and,
 * for completion, the recipe stats and MY: one place to invalidate so no screen is left stale.
 */
function useInvalidateMeals() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [
      queryKeys.mealPlansAll,
      queryKeys.today,
      queryKeys.shoppingAll,
      queryKeys.recipesAll,
      queryKeys.mySummary,
      queryKeys.cookingLogs,
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

export function useAddMeals(date: ISODate) {
  const invalidate = useInvalidateMeals();
  return useMutation({ mutationFn: (body: AddMealsRequest) => mealPlansApi.addMeals(date, body), onSuccess: invalidate });
}

export function useUpdateMeal() {
  const invalidate = useInvalidateMeals();
  return useMutation({
    mutationFn: ({ entryId, ...body }: UpdateMealRequest & { entryId: string }) => mealPlansApi.update(entryId, body),
    onSuccess: invalidate,
  });
}

export function useRemoveMeal() {
  const invalidate = useInvalidateMeals();
  return useMutation({ mutationFn: (entryId: string) => mealPlansApi.remove(entryId), onSuccess: invalidate });
}

export function useUncompleteMeal() {
  const invalidate = useInvalidateMeals();
  return useMutation({ mutationFn: (entryId: string) => mealPlansApi.uncomplete(entryId), onSuccess: invalidate });
}

/**
 * 기록하기 on a meal: completes the entry (one cooking log per entry, idempotent) and, when a rating is given, saves rating and
 * memo to that same log. A failed review after a successful completion keeps the completion and reports `reviewFailed`.
 */
export function useRecordMeal() {
  const invalidate = useInvalidateMeals();
  return useMutation({
    mutationFn: async ({ entryId, review }: { entryId: string; review: CookingReviewRequest | null }) => {
      const { entry } = await mealPlansApi.complete(entryId);
      if (!review) return { entry, reviewFailed: null as unknown };
      try {
        const logId = entry.cookingLogId;
        if (!logId) throw new Error("cooking log missing");
        await mealPlansApi.review(logId, review);
        return { entry, reviewFailed: null as unknown };
      } catch (error) {
        return { entry, reviewFailed: error };
      }
    },
    onSettled: invalidate,
  });
}
