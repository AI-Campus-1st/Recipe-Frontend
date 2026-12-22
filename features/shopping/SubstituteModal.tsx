"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { ErrorState, LoadingState } from "@/components/States";
import { StatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/api/client";
import type { ShoppingItem, SubstituteCandidate, SubstituteTarget } from "@/lib/api/contracts";
import { formatDateWithWeekday, parseISODate } from "@/lib/date";
import { formatQuantity, recipeTitle } from "@/lib/format";
import { useApplySubstitute, useSubstituteOptions } from "./hooks";
import type { ShoppingRangeKey } from "./range";

interface SubstituteModalProps {
  range: ShoppingRangeKey;
  item: ShoppingItem | null;
  onClose: () => void;
}

/** 로 / 으로 by the final sound: a vowel or ㄹ takes 로. */
function withRo(word: string): string {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "(으)로";
  const final = code % 28;
  return final === 0 || final === 8 ? "로" : "으로";
}

/** "크림 파스타 · 12/24 · 150ml" under the title; with several meals the list below picks one. */
function describeTarget(target: SubstituteTarget | undefined, count: number): string | undefined {
  if (!target || count !== 1) return count > 1 ? "대체할 메뉴를 고르면 그 메뉴에만 적용돼요." : undefined;
  const date = parseISODate(target.date);
  return `${recipeTitle(target.recipeTitle)} · ${date.getMonth() + 1}/${date.getDate()}`;
}

const targetKey = (t: Pick<SubstituteTarget, "entryId" | "recipeId">) => `${t.entryId}:${t.recipeId}`;

export function SubstituteModal({ range, item, onClose }: SubstituteModalProps) {
  const presence = useModalPresence(item);
  if (!presence.value) return null;
  return (
    <SubstituteModalBody
      key={presence.value.id}
      range={range}
      item={presence.value}
      onClose={onClose}
      open={presence.open}
      onExited={presence.onExited}
    />
  );
}

function SubstituteModalBody({
  range,
  item,
  onClose,
  open,
  onExited,
}: { range: ShoppingRangeKey; item: ShoppingItem; onClose: () => void } & ModalPresenceProps) {
  const toast = useToast();
  const options = useSubstituteOptions(range, item.id);
  const apply = useApplySubstitute(range);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [confirmedUncertain, setConfirmedUncertain] = useState(false);

  const targets = options.data?.targets ?? [];
  const target = targets.find((t) => targetKey(t) === selectedTarget) ?? targets[0];
  const candidate = target?.candidates.find((c) => c.id === candidateId) ?? null;
  const needsConfirm = !!candidate?.uncertain && !confirmedUncertain;

  const submit = () => {
    if (!target || !candidate || needsConfirm) return;
    apply.mutate(
      { itemId: item.id, entryId: target.entryId, recipeId: target.recipeId, candidateId: candidate.id, confirmedUncertain },
      {
        onSuccess: () => {
          toast.show({
            type: "success",
            message: `${recipeTitle(target.recipeTitle)}의 ${target.originalName}을(를) ${candidate.name}${withRo(candidate.name)} 바꿨어요. 이 레시피에만 적용돼요.`,
          });
          onClose();
        },
        onError: (err) =>
          toast.show({ type: "error", message: `대체 재료를 적용하지 못했어요. 장보기 목록은 그대로예요. ${errorMessage(err)}` }),
      },
    );
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title={`${item.name} 대체`}
      description={describeTarget(target, targets.length)}
      busy={apply.isPending}
      footer={
        <div className="flex flex-col gap-1">
          <Button onClick={submit} loading={apply.isPending} disabled={!candidate || needsConfirm}>
            {candidate ? `${candidate.name}${withRo(candidate.name)} 바꾸기` : "바꿀 재료를 골라 주세요"}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={apply.isPending}>
            원래 재료 그대로 사기
          </Button>
        </div>
      }
    >
      {options.isPending ? (
        <LoadingState label="대체 후보를 찾는 중" />
      ) : options.isError ? (
        <ErrorState message={errorMessage(options.error)} onRetry={() => options.refetch()} retrying={options.isFetching} />
      ) : targets.length === 0 ? (
        <p className="py-6 text-center text-body-md text-muted">적용할 수 있는 대체 후보가 없어요.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {targets.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-label text-ink">적용할 메뉴</legend>
              <div className="flex flex-col gap-2">
                {targets.map((t) => (
                  <label
                    key={targetKey(t)}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border px-3 py-2 text-body-md",
                      target && targetKey(t) === targetKey(target) ? "border-secondary bg-primary-soft" : "border-hairline",
                    )}
                  >
                    <input
                      type="radio"
                      name="substitute-target"
                      className="size-4 accent-[var(--color-secondary)]"
                      checked={!!target && targetKey(t) === targetKey(target)}
                      onChange={() => {
                        setSelectedTarget(targetKey(t));
                        setCandidateId(null);
                        setConfirmedUncertain(false);
                      }}
                    />
                    <span>
                      {formatDateWithWeekday(t.date)} · {recipeTitle(t.recipeTitle)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {target && (
            <fieldset>
              <legend className="mb-2 text-label text-ink">
                {targets.length === 1 && `${formatDateWithWeekday(target.date)} · ${recipeTitle(target.recipeTitle)}의 `}
                {target.originalName} 대체 후보
              </legend>
              <div className="flex flex-col gap-2">
                {target.candidates.map((c) => (
                  <CandidateOption
                    key={c.id}
                    candidate={c}
                    selected={candidateId === c.id}
                    onSelect={() => {
                      setCandidateId(c.id);
                      setConfirmedUncertain(false);
                    }}
                  />
                ))}
              </div>
            </fieldset>
          )}

          {candidate?.uncertain && (
            <div className="rounded-sm bg-surface-soft p-3">
              <Checkbox
                checked={confirmedUncertain}
                onChange={setConfirmedUncertain}
                label={<span className="text-body-md text-ink">필요량을 확정할 수 없어요. 직접 확인하고 준비할게요.</span>}
              />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function CandidateOption({ candidate, selected, onSelect }: { candidate: SubstituteCandidate; selected: boolean; onSelect: () => void }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-md border p-3",
        selected ? "border-secondary bg-primary-soft" : "border-hairline bg-surface",
      )}
    >
      <input
        type="radio"
        name="substitute-candidate"
        className="mt-1 size-4 shrink-0 accent-[var(--color-secondary)]"
        checked={selected}
        onChange={onSelect}
      />
      <span className="flex min-w-0 flex-col gap-1 text-body-md">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-body-lg font-bold text-ink">{candidate.name}</span>
          {candidate.uncertain && <StatusBadge tone="warning">확인 필요</StatusBadge>}
        </span>
        <span className="text-body-md text-muted">
          {formatQuantity(candidate.quantity, candidate.unit)} · {candidate.tasteDifference}
        </span>
        {candidate.cookingChange && <span className="text-body-md text-muted">조리 변경: {candidate.cookingChange}</span>}
        {candidate.caution && <span className="text-body-md text-warning">{candidate.caution}</span>}
      </span>
    </label>
  );
}
