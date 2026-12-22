"use client";

import { Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { TextArea, TextInput } from "@/components/TextInput";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/cn";
import { ApiError, errorMessage } from "@/lib/api/client";
import { RATING_MAX, RATING_MIN, type RecipeSummary } from "@/lib/api/contracts";
import { formatDateWithWeekday, todayISO } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { useCreateCookingLog } from "./hooks";

const FORM_ID = "cooking-log-form";
export const MEMO_MAX = 100;

interface CookingLogSheetProps {
  /** The recipe to record; `null` closes the sheet. */
  recipe: RecipeSummary | null;
  onClose: () => void;
}

/** `요리 완료 · 기록하기` bottom sheet (RECIPE-007): day, optional rating and memo; no meal needed, no photo yet. */
export function CookingLogSheet({ recipe, onClose }: CookingLogSheetProps) {
  const presence = useModalPresence(recipe);
  if (!presence.value) return null;
  return <CookingLogSheetBody key={presence.value.id} recipe={presence.value} onClose={onClose} open={presence.open} onExited={presence.onExited} />;
}

function CookingLogSheetBody({ recipe, onClose, open, onExited }: { recipe: RecipeSummary; onClose: () => void } & ModalPresenceProps) {
  const toast = useToast();
  const create = useCreateCookingLog(recipe.id);
  const today = todayISO();
  const [cookedOn, setCookedOn] = useState(today);
  const [rating, setRating] = useState<number | null>(null);
  const [memo, setMemo] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    create.mutate(
      { cookedOn: cookedOn || undefined, rating, memo: memo.trim() || null },
      {
        onSuccess: () => {
          toast.show({ type: "success", message: "요리 기록을 남겼어요." });
          onClose();
        },
        onError: (err) => {
          // Server rules (future day, memo without rating …) land on their fields; the rest is a toast.
          if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
            setErrors(err.fieldErrors);
            return;
          }
          toast.show({ type: "error", message: `기록을 저장하지 못했어요. ${errorMessage(err)}` });
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title="요리 기록 남기기"
      description={`${recipeTitle(recipe.title)} · 식단 없이도 기록할 수 있어요`}
      busy={create.isPending}
      footer={
        <Button type="submit" form={FORM_ID} loading={create.isPending}>
          기록 저장
        </Button>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextInput
          label="요리한 날"
          required
          type="date"
          max={today}
          value={cookedOn}
          onChange={(event) => {
            setCookedOn(event.target.value);
            setErrors((current) => ({ ...current, cookedOn: "" }));
          }}
          error={errors.cookedOn}
          hint={cookedOn ? formatDateWithWeekday(cookedOn) : undefined}
        />
        <RatingField rating={rating} onChange={setRating} error={errors.rating} />
        <TextArea
          label="메모"
          placeholder="다음에 바꿀 점, 느낀 점"
          value={memo}
          onChange={(event) => {
            setMemo(event.target.value);
            setErrors((current) => ({ ...current, memo: "" }));
          }}
          maxLength={MEMO_MAX}
          error={errors.memo}
          hint="메모는 별점과 함께 남길 수 있어요."
        />
        <p className="text-center text-caption text-muted">별점·메모 없이 “요리 완료”만 남길 수도 있어요.</p>
      </form>
    </Modal>
  );
}

/** Star picker shared by the meal-less record and the meal record: tapping the chosen star again clears it. */
export function RatingField({ rating, onChange, error, optional = true }: { rating: number | null; onChange: (rating: number | null) => void; error?: string; optional?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-2 text-label text-ink">
        별점 {optional && <span className="text-caption text-muted">선택</span>}
      </legend>
      <div className="flex" role="radiogroup" aria-label="별점">
        {Array.from({ length: RATING_MAX - RATING_MIN + 1 }, (_, i) => i + RATING_MIN).map((value) => {
          const active = rating !== null && value <= rating;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value}점`}
              onClick={() => onChange(rating === value ? null : value)}
              className="flex size-11 items-center justify-center rounded-full hover:bg-surface-soft"
            >
              <Star className={cn("size-7", active ? "fill-warning text-warning" : "text-border-strong")} aria-hidden />
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-caption text-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
