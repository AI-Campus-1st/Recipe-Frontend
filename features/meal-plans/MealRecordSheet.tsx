"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { TextArea } from "@/components/TextInput";
import { useToast } from "@/components/Toast";
import { errorMessage } from "@/lib/api/client";
import type { MealEntry } from "@/lib/api/contracts";
import { formatMonthDay } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { MEMO_MAX, RatingField } from "@/features/recipes/CookingLogSheet";
import { useRecordMeal } from "./hooks";

const FORM_ID = "meal-record-form";

/**
 * `기록하기` on a meal row (calendar and home): completes that meal and saves the rating and memo to the same cooking log.
 * There is no date field: the log belongs to the meal's date. The meal-less record stays on the recipe page (`CookingLogSheet`).
 */
export function MealRecordSheet({ entry, onClose }: { entry: MealEntry | null; onClose: () => void }) {
  const presence = useModalPresence(entry);
  if (!presence.value) return null;
  return <Body key={presence.value.id} entry={presence.value} onClose={onClose} open={presence.open} onExited={presence.onExited} />;
}

function Body({ entry, onClose, open, onExited }: { entry: MealEntry; onClose: () => void } & ModalPresenceProps) {
  const toast = useToast();
  const record = useRecordMeal();
  const [rating, setRating] = useState<number | null>(null);
  const [memo, setMemo] = useState("");
  const [error, setError] = useState<string | undefined>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (rating === null && memo.trim()) {
      setError("메모는 별점과 함께 남길 수 있어요. 별점을 골라 주세요.");
      return;
    }
    setError(undefined);
    record.mutate(
      { entryId: entry.id, review: rating === null ? null : { rating, memo: memo.trim() || null } },
      {
        onSuccess: ({ reviewFailed }) => {
          toast.show(
            reviewFailed
              ? { type: "info", message: `요리는 기록했지만 별점·메모는 저장하지 못했어요. ${errorMessage(reviewFailed)}` }
              : { type: "success", message: "요리를 기록했어요." },
          );
          onClose();
        },
        onError: (err) => toast.show({ type: "error", message: `기록하지 못했어요. 식단은 그대로예요. ${errorMessage(err)}` }),
      },
    );
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title="요리 기록 남기기"
      description={`${recipeTitle(entry.recipe.title)} · ${formatMonthDay(entry.date)} 식단`}
      busy={record.isPending}
      footer={
        <Button type="submit" form={FORM_ID} loading={record.isPending}>
          기록하기
        </Button>
      }
    >
      <form id={FORM_ID} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <RatingField rating={rating} onChange={(value) => { setRating(value); setError(undefined); }} />
        <TextArea
          label="메모"
          placeholder="다음에 바꿀 점, 느낀 점"
          value={memo}
          onChange={(event) => {
            setMemo(event.target.value);
            setError(undefined);
          }}
          maxLength={MEMO_MAX}
          error={error}
          hint="메모는 별점과 함께 남길 수 있어요."
        />
        <p className="text-center text-caption text-muted">별점·메모 없이 “요리 완료”만 남길 수도 있어요.</p>
      </form>
    </Modal>
  );
}
