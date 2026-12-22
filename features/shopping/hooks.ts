"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shoppingApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/queryKeys";
import type { ApplySubstituteRequest, ShoppingList } from "@/lib/api/contracts";
import { DEFAULT_SHOPPING_RANGE, rangeQuery, type ShoppingRangeKey } from "./range";

const keyOf = (range: ShoppingRangeKey) => queryKeys.shopping(range);

export function useShoppingList(range: ShoppingRangeKey, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: keyOf(range), queryFn: () => shoppingApi.list(rangeQuery(range)), enabled });
}

/**
 * Count for the 장보기 badges (home, 식단 tab): always the default 7-day range, whatever range the list screen shows.
 * Idle for guests; shares the `shopping` key prefix so every meal or check change refreshes it.
 */
export function useShoppingSummary({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.shoppingSummary, queryFn: () => shoppingApi.summary(rangeQuery(DEFAULT_SHOPPING_RANGE)), enabled });
}

export function useSubstituteOptions(range: ShoppingRangeKey, itemId: string | null) {
  return useQuery({
    queryKey: queryKeys.substitutes(range, itemId ?? ""),
    queryFn: () => shoppingApi.substitutes(rangeQuery(range), itemId as string),
    enabled: itemId !== null,
    staleTime: 0,
  });
}

export function useSetItemChecked(range: ShoppingRangeKey) {
  const queryClient = useQueryClient();
  const key = keyOf(range);
  return useMutation({
    mutationFn: ({ itemId, checked }: { itemId: string; checked: boolean }) => shoppingApi.setChecked(rangeQuery(range), itemId, checked),
    // Optimistic toggle so the checkbox never snaps back; rolled back on failure. The server's answer replaces it
    // (it alone knows the covered and shortfall amounts), and every other range and the badges refetch.
    onMutate: async ({ itemId, checked }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ShoppingList>(key);
      if (previous) {
        const items = previous.items.map((item) =>
          item.id === itemId ? { ...item, checked, status: checked ? ("checked" as const) : ("todo" as const) } : item,
        );
        queryClient.setQueryData<ShoppingList>(key, {
          ...previous,
          items,
          neededCount: items.filter((item) => !item.checked).length,
          checkedCount: items.filter((item) => item.checked).length,
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (list) => queryClient.setQueryData(key, list),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.shoppingAll }),
  });
}

export function useApplySubstitute(range: ShoppingRangeKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...body }: ApplySubstituteRequest & { itemId: string }) =>
      shoppingApi.applySubstitute(rangeQuery(range), itemId, body),
    onSuccess: (list) => {
      queryClient.setQueryData(keyOf(range), list);
      void queryClient.invalidateQueries({ queryKey: queryKeys.shoppingAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
  });
}
