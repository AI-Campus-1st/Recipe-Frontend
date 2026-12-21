"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { WeeklyStatus } from "@/components/WeeklyStatus";
import { errorMessage } from "@/lib/api/client";
import type { MealPlanEntry } from "@/lib/api/contracts";
import { weekDates } from "@/lib/date";
import { ClearDayMealModal, UncompleteMealModal } from "./DayMealConfirmModals";
import { DayMealItem } from "./DayMealItem";
import { DayMealModal, type DayMealTarget } from "./DayMealModal";
import { useMonthSummary, useWeeklyPlan } from "./hooks";
import { useWeekNavigation } from "./useWeekNavigation";

export function WeeklyScreen() {
  const nav = useWeekNavigation();
  const plan = useWeeklyPlan(nav.weekStart);
  const monthSummary = useMonthSummary(nav.month);
  const [dayMealTarget, setDayMealTarget] = useState<DayMealTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MealPlanEntry | null>(null);
  const [uncompleteTarget, setUncompleteTarget] = useState<MealPlanEntry | null>(null);
  const openDayMeal = () => setDayMealTarget({ mode: "choose" });

  const entries = plan.data?.entries ?? [];
  const dates = weekDates(nav.weekStart);

  return (
    <>
      <ScreenHeader title="주간 식단" />
      <div className="page-x flex flex-col gap-4 pt-4">
        <WeeklyStatus
          weekStart={nav.weekStart}
          month={nav.month}
          monthWeeks={monthSummary.data?.weeks}
          onSelectWeek={nav.selectWeek}
          onChangeMonth={nav.changeMonth}
        />

        {plan.isPending ? (
          <LoadingState label="주간 식단을 불러오는 중" />
        ) : plan.isError ? (
          <ErrorState message={errorMessage(plan.error)} onRetry={() => plan.refetch()} retrying={plan.isFetching} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="이번 주 식단이 없어요"
            description="요리할 날짜에 저장한 레시피로 식단을 만들어 보세요."
            action={<Button onClick={openDayMeal}>하루 식단 생성</Button>}
          />
        ) : (
          <>
            <Button size="lg" onClick={openDayMeal}>
              하루 식단 생성
            </Button>
            <ul className="flex flex-col gap-2" aria-label="날짜별 식단">
              {dates.map((date) => (
                <DayMealItem
                  key={date}
                  date={date}
                  entry={entries.find((e) => e.date === date)}
                  onCreate={(d) => setDayMealTarget({ mode: "fixed", date: d })}
                  onEdit={(entry) => setDayMealTarget({ mode: "fixed", date: entry.date, entry })}
                  onDelete={setDeleteTarget}
                  onUncomplete={setUncompleteTarget}
                />
              ))}
            </ul>
          </>
        )}
      </div>

      <DayMealModal target={dayMealTarget} onClose={() => setDayMealTarget(null)} />
      <ClearDayMealModal entry={deleteTarget} onClose={() => setDeleteTarget(null)} />
      <UncompleteMealModal entry={uncompleteTarget} onClose={() => setUncompleteTarget(null)} />
    </>
  );
}
