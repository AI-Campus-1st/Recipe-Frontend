import type { ISODate, ShoppingRangeQuery } from "@/lib/api/contracts";
import { addDays, todayISO } from "@/lib/date";

export type ShoppingRangeKey = "next-meal" | "7d" | "14d";

export const SHOPPING_RANGES: { key: ShoppingRangeKey; label: string }[] = [
  { key: "next-meal", label: "다음 식단까지" },
  { key: "7d", label: "다음 7일" },
  { key: "14d", label: "다음 14일" },
];

export const DEFAULT_SHOPPING_RANGE: ShoppingRangeKey = "7d";

/**
 * Query of a range choice (API_SPEC.md §6): 7 days is the server default and sends nothing, 14 days sends today…+13,
 * `다음 식단까지` sends `to=next-meal`.
 */
export function rangeQuery(key: ShoppingRangeKey, today: ISODate = todayISO()): ShoppingRangeQuery {
  if (key === "next-meal") return { to: "next-meal" };
  if (key === "14d") return { from: today, to: addDays(today, 13) };
  return {};
}
