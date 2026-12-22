"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { FilterChip } from "@/components/FilterChip";
import { Modal, useModalPresence, type ModalPresenceProps } from "@/components/Modal";
import { RECIPE_CATEGORIES } from "@/lib/api/contracts";
import { RECIPE_SORT_CHIPS, RECIPE_SORT_OPTION_LABELS, RECIPE_STATUS_FILTER_LABELS, RECIPE_STATUS_FILTERS } from "./constants";
import { DEFAULT_RECIPE_FILTERS, type RecipeFilters } from "./filters";
import { CATEGORY_LABELS } from "./labels";

interface RecipeFilterSheetProps {
  open: boolean;
  filters: RecipeFilters;
  /** 내 레시피 adds the status group. */
  withStatus: boolean;
  /** Called with the chosen sort, category and status when `레시피 보기` is pressed. */
  onApply: (next: Pick<RecipeFilters, "sort" | "category" | "status">) => void;
  onClose: () => void;
}

/** Filter bottom sheet (RECIPE-008): sort, category and (mine) status. Choices apply on `레시피 보기`; `초기화` resets them. */
export function RecipeFilterSheet({ open, ...rest }: RecipeFilterSheetProps) {
  const presence = useModalPresence(open);
  if (!presence.value) return null;
  return <RecipeFilterSheetBody {...rest} open={presence.open} onExited={presence.onExited} />;
}

function RecipeFilterSheetBody({
  filters,
  withStatus,
  onApply,
  onClose,
  open,
  onExited,
}: Omit<RecipeFilterSheetProps, "open"> & ModalPresenceProps) {
  const [sort, setSort] = useState(filters.sort);
  const [category, setCategory] = useState(filters.category);
  const [status, setStatus] = useState(filters.status);

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title="필터"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setSort(DEFAULT_RECIPE_FILTERS.sort);
              setCategory(null);
              setStatus("all");
            }}
          >
            초기화
          </Button>
          <Button className="flex-[2]" onClick={() => onApply({ sort, category, status })}>
            레시피 보기
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-label text-ink">정렬</legend>
          <div className="flex flex-wrap gap-2">
            {RECIPE_SORT_CHIPS.map((value) => (
              <FilterChip key={value} selected={sort === value} onClick={() => setSort(value)}>
                {RECIPE_SORT_OPTION_LABELS[value]}
              </FilterChip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-label text-ink">카테고리</legend>
          <div className="flex flex-wrap gap-2">
            {[null, ...RECIPE_CATEGORIES].map((value) => (
              <FilterChip key={value ?? "all"} selected={category === value} onClick={() => setCategory(value)}>
                {value ? CATEGORY_LABELS[value] : "전체"}
              </FilterChip>
            ))}
          </div>
        </fieldset>
        {withStatus && (
          <fieldset>
            <legend className="mb-2 text-label text-ink">상태</legend>
            <div className="flex flex-wrap gap-2">
              {RECIPE_STATUS_FILTERS.map((value) => (
                <FilterChip key={value} selected={status === value} onClick={() => setStatus(value)}>
                  {RECIPE_STATUS_FILTER_LABELS[value]}
                </FilterChip>
              ))}
            </div>
          </fieldset>
        )}
        {!withStatus && <p className="text-caption text-muted">자주 쓰는 정렬·카테고리는 위쪽 빠른 칩으로도 고를 수 있어요.</p>}
      </div>
    </Modal>
  );
}
