"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/cn";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { ISODate, MealEntry } from "@/lib/api/contracts";
import { formatMonth, formatMonthDay, parseISODate, todayISO } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { withEulReul, withIGa, withRo } from "@/lib/korean";
import { mealsByDate, monthGrid, shiftMonth } from "./calendarModel";
import { useMonthPlan, useUpdateMeal } from "./hooks";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** `날짜 옮기기`: month date picker. Past dates are disabled; a day that already has the recipe is explained instead of silently refused. */
export function MoveDateModal({ entry, onClose, onMoved }: { entry: MealEntry | null; onClose: () => void; onMoved: (date: ISODate) => void }) {
  const presence = useModalPresence(entry);
  if (!presence.value) return null;
  return <Body key={presence.value.id} entry={presence.value} onClose={onClose} onMoved={onMoved} open={presence.open} onExited={presence.onExited} />;
}

function Body({ entry, onClose, onMoved, open, onExited }: { entry: MealEntry; onClose: () => void; onMoved: (date: ISODate) => void } & ModalPresenceProps) {
  const toast = useToast();
  const update = useUpdateMeal();
  const today = todayISO();
  const [month, setMonth] = useState(entry.date.slice(0, 7));
  const [target, setTarget] = useState<ISODate | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const plan = useMonthPlan(month);
  const byDate = mealsByDate(plan.data);
  const title = recipeTitle(entry.recipe.title);
  const hasRecipe = (date: ISODate) => date !== entry.date && (byDate.get(date) ?? []).some((meal) => meal.recipe.id === entry.recipe.id);
  const duplicate = target !== null && hasRecipe(target);
  const canMove = target !== null && target !== entry.date && !duplicate;

  const move = () => {
    if (!target || !canMove) return;
    setServerError(null);
    update.mutate(
      { entryId: entry.id, date: target },
      {
        onSuccess: () => {
          toast.show({ type: "success", message: `${withEulReul(title)} ${withRo(formatMonthDay(target))} 옮겼어요. 장보기 체크는 그대로예요.` });
          onMoved(target);
        },
        onError: (err) =>
          setServerError(err instanceof ApiError ? (err.fieldErrors.date ?? errorMessage(err)) : `옮기지 못했어요. ${errorMessage(err)}`),
      },
    );
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title="날짜 옮기기"
      description={`${title} · 지금 ${formatMonthDay(entry.date)}`}
      busy={update.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            취소
          </Button>
          <Button onClick={move} loading={update.isPending} disabled={!canMove}>
            {target && canMove ? `${withRo(formatMonthDay(target))} 옮기기` : "옮기기"}
          </Button>
        </>
      }
    >
      <div className="flex items-center justify-between">
        <button type="button" aria-label="이전 달" onClick={() => setMonth(shiftMonth(month, -1))} className="flex size-11 items-center justify-center rounded-full hover:bg-surface-soft">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <p className="text-heading-md text-ink">
          {month.slice(0, 4)}년 {formatMonth(month)}
        </p>
        <button type="button" aria-label="다음 달" onClick={() => setMonth(shiftMonth(month, 1))} className="flex size-11 items-center justify-center rounded-full hover:bg-surface-soft">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-caption text-muted">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {monthGrid(month)
          .flat()
          .map(({ date, inMonth }) => {
            const past = date < today;
            const current = date === entry.date;
            return (
              <button
                key={date}
                type="button"
                disabled={past || !inMonth}
                aria-pressed={target === date}
                aria-label={`${formatMonthDay(date)}${current ? " 현재 날짜" : ""}${past ? " 지난 날짜" : ""}${hasRecipe(date) ? " 이미 있는 레시피" : ""}`}
                onClick={() => {
                  setTarget(date);
                  setServerError(null);
                }}
                className={cn(
                  "mx-auto flex size-11 items-center justify-center rounded-[10px] text-body-lg",
                  !inMonth && "invisible",
                  target === date
                    ? "bg-primary font-bold text-accent"
                    : current
                      ? "border-2 border-primary font-bold text-primary"
                      : past
                        ? "text-border-strong"
                        : "text-ink",
                  hasRecipe(date) && "underline decoration-dotted",
                )}
              >
                {parseISODate(date).getDate()}
              </button>
            );
          })}
      </div>
      <p aria-live="polite" role={duplicate || serverError ? "alert" : undefined} className={cn("mt-3 text-body-md", duplicate || serverError ? "text-error" : "text-muted")}>
        {duplicate
          ? `${formatMonthDay(target)}에는 이미 ${withIGa(title)} 있어요. 다른 날짜를 골라 주세요.`
          : (serverError ?? "장보기에서 체크한 재료는 그대로 유지돼요. 오늘부터 이후 날짜만 고를 수 있어요.")}
      </p>
    </Modal>
  );
}
