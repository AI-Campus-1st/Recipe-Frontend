"use client";

import { Check, ChevronLeft, ChevronRight, Lock, Plus } from "lucide-react";
import NextLink from "next/link";
import { useState } from "react";
import { Button } from "@/components/Button";
import { RecipeImage } from "@/components/RecipeCard";
import { ErrorState } from "@/components/States";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/api/client";
import type { ISODate, MealEntry } from "@/lib/api/contracts";
import { formatMonthDay, formatMonth, parseISODate, todayISO, weekdayLabel } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { useAuth } from "@/features/auth/hooks";
import { MealsTab } from "@/features/meals/MealsTab";
import { RECIPE_ROUTES } from "@/features/recipes/constants";
import { CATEGORY_LABELS } from "@/features/recipes/labels";
import { AddMealsModal } from "./AddMealsModal";
import { DAY_STATE_LABELS, dayState, mealsByDate, monthGrid, monthStats, shiftMonth, type DayState } from "./calendarModel";
import { useMonthPlan } from "./hooks";
import { MealEditSheet } from "./MealEditSheet";
import { MealRecordSheet } from "./MealRecordSheet";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const LEGEND: DayState[] = ["done", "partial", "planned", "missed"];
const PAST_HINT = "지난 날짜의 식단은 바꿀 수 없어요";

/** 식단 tab, 캘린더 side (UI-009): month grid with day dots, the selected day's recipes (one row each), add / edit / record. */
export function MealsCalendarScreen() {
  const { isAuthenticated } = useAuth();
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState<ISODate>(today);
  const plan = useMonthPlan(month, { enabled: isAuthenticated });
  const [editing, setEditing] = useState<string | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const byDate = mealsByDate(plan.data);
  const stats = monthStats(plan.data);
  const meals = byDate.get(selected) ?? [];
  const all = [...byDate.values()].flat();
  const editingEntry = all.find((meal) => meal.id === editing) ?? null;
  const recordingEntry = all.find((meal) => meal.id === recording) ?? null;
  const isPast = selected < today;

  const goTo = (next: string) => {
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };

  const header = (
    <div className="pt-5">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[40px] leading-none font-bold tracking-tight text-on-primary">{formatMonth(month)}</h2>
          <p className="mt-2 text-body-md text-on-primary/80">
            {month.slice(0, 4)} · 식단 {stats.days}일 · 레시피 {stats.recipes}개 · 완료 {stats.done}개
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => goTo(today.slice(0, 7))} className={navButton}>
            오늘
          </button>
          <button type="button" aria-label="이전 달" onClick={() => goTo(shiftMonth(month, -1))} className={cn(navButton, "w-10 px-0")}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" aria-label="다음 달" onClick={() => goTo(shiftMonth(month, 1))} className={cn(navButton, "w-10 px-0")}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <MealsTab view="calendar" header={header}>
      <section aria-label={`${formatMonth(month)} 식단 캘린더`} className="page-x -mt-12 relative">
        <div className="rounded-xl bg-surface p-3 shadow-lift">
          <div role="grid" aria-label={`${month.slice(0, 4)}년 ${formatMonth(month)}`}>
            <div role="row" className="grid grid-cols-7">
              {WEEKDAYS.map((day) => (
                <div key={day} role="columnheader" className="py-2 text-center text-caption text-muted">
                  {day}
                </div>
              ))}
            </div>
            {monthGrid(month).map((week) => (
              <div key={week[0].date} role="row" className="grid grid-cols-7 border-t border-hairline">
                {week.map(({ date, inMonth }) => (
                  <DayCell
                    key={date}
                    date={date}
                    inMonth={inMonth}
                    today={today}
                    selected={selected === date}
                    state={inMonth ? dayState(byDate.get(date) ?? [], date, today) : null}
                    onSelect={() => {
                      if (!inMonth) setMonth(date.slice(0, 7));
                      setSelected(date);
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
          <ul aria-label="점 설명" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-caption text-body">
            {LEGEND.map((state) => (
              <li key={state} className="inline-flex items-center gap-1.5">
                <Dot state={state} />
                {DAY_STATE_LABELS[state]}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label={`${formatMonthDay(selected)} 식단`} className="page-x pt-5 pb-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={cn("text-[44px] leading-none font-bold", isPast ? "text-muted" : "text-primary")}>{parseISODate(selected).getDate()}</span>
            <div>
              <p className="text-body-md text-muted">
                {weekdayLabel(selected)}요일 · {selected === today ? <b className="text-primary">오늘</b> : isPast ? "지난 날" : "예정"}
              </p>
              <p className="text-heading-md text-ink">{daySummary(meals, isPast)}</p>
            </div>
          </div>
          {isPast && (
            <NextLink href="/recipes?view=logs" className="inline-flex min-h-11 shrink-0 items-center gap-0.5 text-label font-bold text-primary">
              조리 기록
              <ChevronRight className="size-4" aria-hidden />
            </NextLink>
          )}
        </div>

        {plan.isError ? (
          <div className="mt-3">
            <ErrorState message={errorMessage(plan.error)} onRetry={() => plan.refetch()} retrying={plan.isFetching} />
          </div>
        ) : meals.length === 0 ? (
          <div className="mt-3 rounded-lg border border-hairline px-5 py-7 text-center">
            <p className="text-body-lg font-bold text-ink">{isPast ? "기록된 식단이 없어요" : "레시피가 없어요"}</p>
            {!isPast && <p className="mt-1 text-body-md text-muted">이 날 먹을 레시피를 골라 담아 보세요.</p>}
            {!isPast && (
              <Button className="mt-4 w-full" onClick={() => setAdding(true)}>
                {formatMonthDay(selected)} 레시피 추가
              </Button>
            )}
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-hairline">
            {meals.map((meal) => (
              <MealRow
                key={meal.id}
                meal={meal}
                past={isPast}
                onEdit={() => setEditing(meal.id)}
                onRecord={() => setRecording(meal.id)}
              />
            ))}
          </ul>
        )}

        {meals.length > 0 && !isPast && (
          <Button variant="secondary" className="mt-4 w-full" icon={<Plus className="size-5" aria-hidden />} onClick={() => setAdding(true)}>
            레시피 추가
          </Button>
        )}
        {meals.length > 0 && isPast && (
          <p className="mt-4 flex items-center gap-2 text-body-md text-warning">
            <Lock className="size-4 shrink-0" aria-hidden />
            {PAST_HINT}
          </p>
        )}
      </section>

      <AddMealsModal open={adding} date={selected} onClose={() => setAdding(false)} onDateChange={(next) => { setSelected(next); setMonth(next.slice(0, 7)); }} existing={meals} />
      <MealEditSheet
        entry={editingEntry}
        onClose={() => setEditing(null)}
        onMoved={(date) => {
          setSelected(date);
          setMonth(date.slice(0, 7));
        }}
      />
      <MealRecordSheet entry={recordingEntry} onClose={() => setRecording(null)} />
    </MealsTab>
  );
}

const navButton =
  "inline-flex h-10 min-w-10 items-center justify-center rounded-md border border-white/40 px-3 text-label font-bold text-on-primary";

function daySummary(meals: readonly MealEntry[], past: boolean): string {
  if (meals.length === 0) return past ? "식단 없음" : "레시피 없음";
  const done = meals.filter((meal) => meal.completedAt).length;
  if (done === meals.length) return `레시피 ${meals.length}개 · 모두 완료`;
  return `레시피 ${meals.length}개 · ${done}개 완료`;
}

function Dot({ state }: { state: DayState }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full border-[1.5px]",
        state === "done" && "border-primary bg-primary",
        state === "partial" && "border-primary bg-[linear-gradient(90deg,var(--color-primary)_50%,transparent_50%)]",
        state === "planned" && "border-primary",
        state === "missed" && "border-border-strong",
      )}
    />
  );
}

function DayCell({
  date,
  inMonth,
  today,
  selected,
  state,
  onSelect,
}: {
  date: ISODate;
  inMonth: boolean;
  today: ISODate;
  selected: boolean;
  state: DayState | null;
  onSelect: () => void;
}) {
  const label = `${formatMonthDay(date)}${date === today ? " 오늘" : ""}${state ? `, ${DAY_STATE_LABELS[state]}` : ""}`;
  return (
    <div role="gridcell" className="flex justify-center py-1">
      <button
        type="button"
        aria-label={label}
        aria-pressed={selected}
        aria-current={date === today ? "date" : undefined}
        onClick={onSelect}
        className="flex h-12 w-11 flex-col items-center justify-start gap-0.5"
      >
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-[10px] text-body-lg",
            !inMonth ? "text-border-strong" : "text-ink",
            selected && "bg-primary font-bold text-accent",
            !selected && date === today && "border-2 border-primary font-bold text-primary",
          )}
        >
          {parseISODate(date).getDate()}
        </span>
        <span className="h-2.5">{state && <Dot state={state} />}</span>
      </button>
    </div>
  );
}

function MealRow({ meal, past, onEdit, onRecord }: { meal: MealEntry; past: boolean; onEdit: () => void; onRecord: () => void }) {
  const title = recipeTitle(meal.recipe.title);
  const info = (
    <>
      <span className="block truncate text-body-lg font-bold text-ink">{title}</span>
      <span className="block text-body-md text-muted">
        {meal.recipe.category ? `${CATEGORY_LABELS[meal.recipe.category]} · ` : ""}
        {meal.servings}인분
      </span>
    </>
  );
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <RecipeImage src={meal.recipe.imageUrl} alt="" width={40} height={40} className="size-10 shrink-0 rounded-[10px]" />
      {past ? (
        <NextLink href={RECIPE_ROUTES.detail(meal.recipe.id)} className="min-w-0 flex-1">
          {info}
        </NextLink>
      ) : (
        <button type="button" aria-label={`${title} ${meal.servings}인분 수정`} onClick={onEdit} className="min-w-0 flex-1 text-left">
          {info}
        </button>
      )}
      {meal.completedAt ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-body-md font-bold text-primary">
          <Check className="size-4" strokeWidth={2.5} aria-hidden />
          완료
        </span>
      ) : past ? (
        <span className="shrink-0 text-body-md text-muted">못 만듦</span>
      ) : (
        <button
          type="button"
          aria-label={`${title} 기록하기`}
          onClick={onRecord}
          className="inline-flex min-h-11 shrink-0 items-center rounded-[10px] bg-primary-soft px-3 text-label font-bold text-primary"
        >
          기록하기
        </button>
      )}
    </li>
  );
}

