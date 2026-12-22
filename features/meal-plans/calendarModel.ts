import type { ISODate, MealEntry, MonthPlan } from "@/lib/api/contracts";
import { addDays, parseISODate, toISODate } from "@/lib/date";

/** Dot under a date: all meals done / some done / planned (today or later, none done) / missed (past, none done). */
export type DayState = "done" | "partial" | "planned" | "missed";

export function dayState(meals: readonly MealEntry[], date: ISODate, today: ISODate): DayState | null {
  if (meals.length === 0) return null;
  const done = meals.filter((meal) => meal.completedAt).length;
  if (done === meals.length) return "done";
  if (done > 0) return "partial";
  return date < today ? "missed" : "planned";
}

export const DAY_STATE_LABELS: Record<DayState, string> = { done: "모두 완료", partial: "일부 완료", planned: "예정", missed: "못 만든 날" };

/** Weeks (Sunday first) covering the month, with the neighbouring months' dates filling the first and last row. */
export function monthGrid(month: string): { date: ISODate; inMonth: boolean }[][] {
  const first = `${month}-01`;
  const last = lastOfMonth(month);
  const weeks: { date: ISODate; inMonth: boolean }[][] = [];
  for (let cursor = addDays(first, -parseISODate(first).getDay()); cursor <= last; cursor = addDays(cursor, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => ({ date: addDays(cursor, i), inMonth: addDays(cursor, i).startsWith(month) })));
  }
  return weeks;
}

function lastOfMonth(month: string): ISODate {
  const [y, m] = month.split("-").map(Number);
  return toISODate(new Date(y, m, 0));
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return toISODate(new Date(y, m - 1 + delta, 1)).slice(0, 7);
}

export function mealsByDate(plan: MonthPlan | undefined): Map<ISODate, MealEntry[]> {
  return new Map((plan?.days ?? []).map((day) => [day.date, day.meals]));
}

export function monthStats(plan: MonthPlan | undefined) {
  const days = plan?.days ?? [];
  const meals = days.flatMap((day) => day.meals);
  return { days: days.length, recipes: meals.length, done: meals.filter((meal) => meal.completedAt).length };
}
