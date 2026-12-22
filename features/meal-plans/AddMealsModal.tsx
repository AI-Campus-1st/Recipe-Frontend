"use client";

import { CalendarDays, Check, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { FilterChip } from "@/components/FilterChip";
import { GradePill } from "@/components/GradePill";
import { Modal, type ModalPresenceProps } from "@/components/Modal";
import { RecipeImage } from "@/components/RecipeCard";
import { ErrorState, LoadingState } from "@/components/States";
import { Stepper } from "@/components/ToggleStepper";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/cn";
import { ApiError, errorMessage } from "@/lib/api/client";
import { MEAL_SERVINGS_MAX, MEAL_SERVINGS_MIN, MEALS_PER_DAY_MAX, RECIPE_CATEGORIES, type ISODate, type MealEntry, type Recipe, type RecipeCategory } from "@/lib/api/contracts";
import { formatDateWithWeekday, formatMonthDay, todayISO } from "@/lib/date";
import { recipeTitle } from "@/lib/format";
import { useMyRecipes, useSideDishes } from "@/features/recipes/hooks";
import { CATEGORY_LABELS } from "@/features/recipes/labels";
import { filterRecipesByName } from "@/features/recipes/search";
import { useAddMeals } from "./hooks";

interface AddMealsModalProps {
  open: boolean;
  date: ISODate;
  /** Meals the day already has: their recipes cannot be added twice. */
  existing: readonly MealEntry[];
  onClose: () => void;
  /** The picker's `날짜 변경`: the calendar follows. */
  onDateChange: (date: ISODate) => void;
}

const clampServings = (value: number | null | undefined) =>
  Math.min(MEAL_SERVINGS_MAX, Math.max(MEAL_SERVINGS_MIN, Math.round(value ?? 1)));

/**
 * `레시피 추가` (1/2 pick several recipes, with the first pick's linked sides suggested; 2/2 servings per recipe).
 * One request adds them all or none. The shopping preview ("장보기에 이렇게 반영돼요") is not shown: what a new meal adds depends on
 * the check records only the server holds, so the client cannot state it correctly.
 */
export function AddMealsModal(props: AddMealsModalProps) {
  // Mount the body only while open so each opening starts from step 1 with nothing selected.
  const [exited, setExited] = useState(true);
  if (props.open && exited) setExited(false);
  if (exited && !props.open) return null;
  return <Body {...props} onExited={() => setExited(true)} />;
}

function Body({ open, date, existing, onClose, onDateChange, onExited }: AddMealsModalProps & Pick<ModalPresenceProps, "onExited">) {
  const toast = useToast();
  const add = useAddMeals(date);
  const recipes = useMyRecipes();
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [servings, setServings] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<RecipeCategory | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saved = useMemo(() => (recipes.data ?? []).filter((recipe) => recipe.status === "saved"), [recipes.data]);
  const byId = useMemo(() => new Map(saved.map((recipe) => [recipe.id, recipe])), [saved]);
  const onDay = new Set(existing.map((meal) => meal.recipe.id));
  const filtered = filterRecipesByName(saved, query).filter((recipe) => !category || recipe.category === category);
  const room = MEALS_PER_DAY_MAX - existing.length;

  const leadId = selected[0] ?? null;
  const sides = useSideDishes(leadId ?? "", { enabled: leadId !== null });
  const suggestions = (leadId ? (sides.data ?? []) : []).filter((side) => byId.has(side.id) && !onDay.has(side.id));

  const toggle = (id: string) => {
    setError(null);
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length >= room ? current : [...current, id]));
  };
  const servingsOf = (id: string) => servings[id] ?? clampServings(byId.get(id)?.baseServings);

  const submit = () => {
    setError(null);
    add.mutate(
      { meals: selected.map((recipeId) => ({ recipeId, servings: servingsOf(recipeId) })) },
      {
        onSuccess: () => {
          toast.show({ type: "success", message: `${formatMonthDay(date)}에 레시피 ${selected.length}개를 추가했어요.` });
          onClose();
        },
        onError: (err) => {
          // 409 (past day, already on the day) and 422 (`fieldErrors.meals`) stay on the sheet; the selection is kept.
          setError(err instanceof ApiError ? (err.fieldErrors.meals ?? Object.values(err.fieldErrors)[0] ?? errorMessage(err)) : `추가하지 못했어요. ${errorMessage(err)}`);
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      onExited={onExited}
      onClose={onClose}
      title="레시피 추가"
      description={<span className="text-muted">{step}/2</span>}
      size="tall"
      busy={add.isPending}
      footer={
        step === 1 ? (
          <Button onClick={() => setStep(2)} disabled={selected.length === 0}>
            {selected.length === 0 ? "레시피를 골라 주세요" : `레시피 ${selected.length}개 선택 · 다음`}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep(1)} disabled={add.isPending}>
              이전
            </Button>
            <Button onClick={submit} loading={add.isPending}>
              {formatMonthDay(date)}에 레시피 {selected.length}개 추가
            </Button>
          </>
        )
      }
    >
      <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
        <p className="inline-flex items-center gap-2 text-heading-md text-ink">
          <CalendarDays className="size-5 text-muted" aria-hidden />
          {formatDateWithWeekday(date)}
        </p>
        <label className="relative inline-flex min-h-11 cursor-pointer items-center text-label font-bold text-primary">
          날짜 변경
          <input
            type="date"
            aria-label="날짜 변경"
            min={todayISO()}
            value={date}
            onChange={(event) => event.target.value && event.target.value >= todayISO() && onDateChange(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>

      {step === 1 ? (
        <>
          <label className="relative block shrink-0">
            <span className="sr-only">레시피 검색</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="레시피 검색"
              className="h-12 w-full rounded-md border border-border-strong bg-surface pr-3 pl-10 text-body-lg text-ink outline-none placeholder:text-muted focus:border-secondary"
            />
          </label>
          <div className="-mx-5 mt-3 flex shrink-0 gap-2 overflow-x-auto px-5 pb-1">
            <FilterChip selected={category === null} onClick={() => setCategory(null)}>
              전체
            </FilterChip>
            {RECIPE_CATEGORIES.map((value) => (
              <FilterChip key={value} selected={category === value} onClick={() => setCategory(category === value ? null : value)}>
                {CATEGORY_LABELS[value]}
              </FilterChip>
            ))}
          </div>

          {leadId && suggestions.length > 0 && (
            <div className="mt-3 shrink-0 rounded-lg bg-primary-soft p-4">
              <p className="text-body-md text-body">{recipeTitle(byId.get(leadId)?.title ?? null)}과 함께 만든 레시피</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.map((side) => {
                  const on = selected.includes(side.id);
                  return (
                    <button
                      key={side.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(side.id)}
                      className={cn(
                        "inline-flex min-h-11 items-center gap-1.5 rounded-chip border px-4 text-label",
                        on ? "border-primary bg-primary font-bold text-on-primary" : "border-border-strong bg-surface text-ink",
                      )}
                    >
                      {on ? <Check className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                      {recipeTitle(side.title)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
            {recipes.isPending ? (
              <LoadingState label="내 레시피를 불러오는 중" />
            ) : recipes.isError ? (
              <ErrorState message={errorMessage(recipes.error)} onRetry={() => recipes.refetch()} retrying={recipes.isFetching} />
            ) : saved.length === 0 ? (
              <p className="py-8 text-center text-body-md text-muted">저장된 내 레시피가 없어요. 먼저 레시피를 등록해 주세요.</p>
            ) : filtered.length === 0 ? (
              <p className="py-8 text-center text-body-md text-muted">검색 결과가 없어요.</p>
            ) : (
              <ul>
                {filtered.map((recipe) => (
                  <PickRow
                    key={recipe.id}
                    recipe={recipe}
                    checked={selected.includes(recipe.id)}
                    taken={onDay.has(recipe.id)}
                    full={room <= selected.length}
                    onToggle={() => toggle(recipe.id)}
                  />
                ))}
              </ul>
            )}
          </div>
          {room < MEALS_PER_DAY_MAX && selected.length >= room && (
            <p className="mt-2 shrink-0 text-caption text-muted">하루에는 레시피를 {MEALS_PER_DAY_MAX}개까지 담을 수 있어요.</p>
          )}
        </>
      ) : (
        <>
          <ul className="divide-y divide-hairline">
            {selected.map((id) => {
              const recipe = byId.get(id);
              const title = recipeTitle(recipe?.title ?? null);
              return (
                <li key={id} className="flex items-center gap-3 py-2">
                  <RecipeImage src={recipe?.imageUrl ?? null} alt="" width={40} height={40} className="size-10 shrink-0 rounded-[10px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-lg font-bold text-ink">{title}</p>
                    <p className="text-body-md text-muted">{recipe?.category ? CATEGORY_LABELS[recipe.category] : ""}</p>
                  </div>
                  <Stepper
                    value={servingsOf(id)}
                    onChange={(value) => setServings((current) => ({ ...current, [id]: value }))}
                    label={`${title} 인분`}
                    min={MEAL_SERVINGS_MIN}
                    max={MEAL_SERVINGS_MAX}
                    disabled={add.isPending}
                  />
                </li>
              );
            })}
          </ul>
          <Button variant="secondary" className="mt-3 w-full" icon={<Plus className="size-5" aria-hidden />} onClick={() => setStep(1)} disabled={add.isPending}>
            레시피 더 고르기
          </Button>
          {error && (
            <p role="alert" className="mt-3 text-body-md text-error">
              {error}
            </p>
          )}
        </>
      )}
      </div>
    </Modal>
  );
}

function PickRow({ recipe, checked, taken, full, onToggle }: { recipe: Recipe; checked: boolean; taken: boolean; full: boolean; onToggle: () => void }) {
  const title = recipeTitle(recipe.title);
  const disabled = taken || (full && !checked);
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked || taken}
        aria-label={taken ? `${title} 이미 이 날에 있어요` : title}
        disabled={disabled}
        onClick={onToggle}
        className={cn("flex min-h-16 w-full items-center gap-3 rounded-lg px-2 py-2 text-left disabled:opacity-50", checked && "bg-primary-soft")}
      >
        <RecipeImage src={recipe.imageUrl} alt="" width={56} height={56} className="size-14 shrink-0 rounded-md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-lg font-bold text-ink">{title}</span>
          <span className="mt-1 flex items-center gap-2 text-body-md text-muted">
            <GradePill grade={recipe.stats.grade} pendingLabel="집계 중" />
            {recipe.category ? `${CATEGORY_LABELS[recipe.category]} · ` : ""}
            {recipe.cookMinutes !== null ? `${recipe.cookMinutes}분` : ""}
            {taken && " · 이미 있어요"}
          </span>
        </span>
        <span
          aria-hidden
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-sm border-2",
            checked || taken ? "border-primary bg-primary text-accent" : "border-border-strong",
          )}
        >
          {(checked || taken) && <Check className="size-4" strokeWidth={3} />}
        </span>
      </button>
    </li>
  );
}
