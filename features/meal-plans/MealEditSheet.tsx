"use client";

import { CalendarDays, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { Stepper } from "@/components/ToggleStepper";
import { useToast } from "@/components/Toast";
import { ApiError, errorMessage } from "@/lib/api/client";
import { MEAL_SERVINGS_MAX, MEAL_SERVINGS_MIN, type ISODate, type MealEntry } from "@/lib/api/contracts";
import { formatMonthDay, parseISODate, weekdayLabel } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { withEulReul } from "@/lib/korean";
import { CATEGORY_LABELS } from "@/features/recipes/labels";
import { useRemoveMeal, useUncompleteMeal, useUpdateMeal } from "./hooks";
import { MoveDateModal } from "./MoveDateModal";

interface MealEditSheetProps {
  entry: MealEntry | null;
  onClose: () => void;
  /** Called with the new date after a move, so the calendar follows the recipe. */
  onMoved: (date: ISODate) => void;
}

export function shortDateLabel(date: ISODate): string {
  const d = parseISODate(date);
  return `${d.getMonth() + 1}/${d.getDate()} (${weekdayLabel(date)})`;
}

/** Row edit sheet: servings, 날짜 옮기기, remove from the day. A completed meal can only be un-completed (the server refuses other changes). */
export function MealEditSheet({ entry, onClose, onMoved }: MealEditSheetProps) {
  const presence = useModalPresence(entry);
  if (!presence.value) return null;
  return <Body key={presence.value.id} entry={presence.value} onClose={onClose} onMoved={onMoved} open={presence.open} onExited={presence.onExited} />;
}

function Body({ entry, onClose, onMoved, open, onExited }: { entry: MealEntry; onClose: () => void; onMoved: (date: ISODate) => void } & ModalPresenceProps) {
  const toast = useToast();
  const update = useUpdateMeal();
  const remove = useRemoveMeal();
  const uncomplete = useUncompleteMeal();
  const [servings, setServings] = useState(entry.servings);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = recipeTitle(entry.recipe.title);
  const completed = !!entry.completedAt;
  const busy = update.isPending || remove.isPending || uncomplete.isPending;

  const fail = (prefix: string) => (err: unknown) => {
    // Server rules (409 past/completed, 422 servings) are shown on the sheet, not lost in a toast.
    setError(err instanceof ApiError ? errorMessage(err) : `${prefix} ${errorMessage(err)}`);
  };

  const save = () => {
    setError(null);
    if (servings === entry.servings) return onClose();
    update.mutate(
      { entryId: entry.id, servings },
      {
        onSuccess: () => {
          toast.show({ type: "success", message: `${withEulReul(title)} ${servings}인분으로 바꿨어요.` });
          onClose();
        },
        onError: fail("인분을 바꾸지 못했어요."),
      },
    );
  };

  const removeFromDay = () => {
    setError(null);
    remove.mutate(entry.id, {
      onSuccess: () => {
        toast.show({ type: "success", message: `${formatMonthDay(entry.date)}에서 ${withEulReul(title)} 뺐어요.` });
        onClose();
      },
      onError: fail("식단에서 빼지 못했어요."),
    });
  };

  const undo = () => {
    setError(null);
    uncomplete.mutate(entry.id, {
      onSuccess: () => {
        toast.show({ type: "success", message: "완료를 취소했어요. 기록한 별점·메모도 함께 지워졌어요." });
        onClose();
      },
      onError: fail("완료를 취소하지 못했어요."),
    });
  };

  return (
    <>
      <Modal
        open={open && !moving}
        onExited={onExited}
        onClose={onClose}
        title={title}
        description={`${shortDateLabel(entry.date)}${entry.recipe.category ? ` · ${CATEGORY_LABELS[entry.recipe.category]}` : ""}`}
        busy={busy}
        footer={
          completed ? (
            <Button variant="secondary" onClick={undo} loading={uncomplete.isPending}>
              완료 취소
            </Button>
          ) : (
            <Button onClick={save} loading={update.isPending} disabled={remove.isPending}>
              저장
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-4">
          {completed ? (
            <p className="text-body-md text-body">완료한 식단은 인분·날짜를 바꾸거나 뺄 수 없어요. 바꾸려면 먼저 완료를 취소해 주세요.</p>
          ) : (
            <>
              <div>
                <p className="mb-1 text-label text-muted">인분</p>
                <div className="flex items-center gap-3">
                  <Stepper
                    value={servings}
                    onChange={setServings}
                    label={`${title} 인분`}
                    min={MEAL_SERVINGS_MIN}
                    max={MEAL_SERVINGS_MAX}
                    disabled={busy}
                  />
                  <span className="text-body-md text-muted">
                    {MEAL_SERVINGS_MIN}~{MEAL_SERVINGS_MAX}인분
                  </span>
                </div>
              </div>
              <Button variant="secondary" icon={<CalendarDays className="size-5" aria-hidden />} onClick={() => setMoving(true)} disabled={busy}>
                날짜 옮기기
              </Button>
              <button
                type="button"
                onClick={removeFromDay}
                disabled={busy}
                className="inline-flex min-h-11 items-center justify-center gap-2 text-label font-bold text-error disabled:opacity-50"
              >
                <Trash2 className="size-5" aria-hidden />
                이 날에서 빼기
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="text-body-md text-error">
              {error}
            </p>
          )}
        </div>
      </Modal>
      <MoveDateModal
        entry={moving ? entry : null}
        onClose={() => setMoving(false)}
        onMoved={(date) => {
          setMoving(false);
          onMoved(date);
          onClose();
        }}
      />
    </>
  );
}
