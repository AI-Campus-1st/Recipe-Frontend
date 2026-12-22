"use client";

import { AlertTriangle, ShoppingCart } from "lucide-react";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { cn } from "@/lib/cn";
import { buildCoupangSearchUrl } from "@/lib/coupang";
import { errorMessage } from "@/lib/api/client";
import type { ISODate, ShoppingAmount, ShoppingItem, ShoppingList } from "@/lib/api/contracts";
import { parseISODate } from "@/lib/date";
import { formatQuantity, recipeTitle } from "@/lib/format";
import { useAuth } from "@/features/auth/hooks";
import { MealsTab } from "@/features/meals/MealsTab";
import { useSetItemChecked, useShoppingList } from "./hooks";
import { DEFAULT_SHOPPING_RANGE, SHOPPING_RANGES, type ShoppingRangeKey } from "./range";
import { SubstituteModal } from "./SubstituteModal";

/** Scroll hysteresis of the compact header: enter past 260px, leave under 40px (no flicker in between). */
const COMPACT_ENTER = 260;
const COMPACT_EXIT = 40;

const md = (date: ISODate) => `${parseISODate(date).getMonth() + 1}/${parseISODate(date).getDate()}`;
const korean = new Intl.Collator("ko");

/** Amounts as "4개", several units joined with " + ". */
export function formatAmounts(amounts: readonly ShoppingAmount[]): string {
  if (amounts.length === 0) return "";
  return amounts.map((amount) => formatQuantity(amount.quantity, amount.unit)).join(" + ");
}

const recipeCount = (item: ShoppingItem) => new Set(item.sources.map((source) => source.recipeId)).size;

/** "가나다순": the order the user sees is the order of the Korean collation, not the server's. */
export function sortByName(items: readonly ShoppingItem[]): ShoppingItem[] {
  return [...items].sort((a, b) => korean.compare(a.name, b.name));
}

/** 식단 tab, 장보기 side (UI-010): a date-range list, one line per ingredient with one Coupang button; returned items show the shortfall only. */
export function ShoppingScreen() {
  const { isAuthenticated } = useAuth();
  const [range, setRange] = useState<ShoppingRangeKey>(DEFAULT_SHOPPING_RANGE);
  const list = useShoppingList(range, { enabled: isAuthenticated });
  const setChecked = useSetItemChecked(range);
  const [substituting, setSubstituting] = useState<ShoppingItem | null>(null);
  const compact = useCompactHeader();
  const data = list.data;
  const dayCount = data ? new Set(data.meals.map((meal) => meal.date)).size : 0;
  const rangeText = data ? `${md(data.from)} – ${md(data.to)}` : "";
  const label = SHOPPING_RANGES.find((r) => r.key === range)?.label ?? "";

  const header = (
    <div className="pt-5">
      <h2 className="text-[40px] leading-none font-bold tracking-tight text-on-primary">{label}</h2>
      <p className="mt-2 min-h-5 text-body-md text-on-primary/80">
        {data && `${rangeText} · 식단 ${dayCount}일 · 레시피 ${data.mealCount}개`}
      </p>
      <div role="group" aria-label="장보기 범위" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {SHOPPING_RANGES.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={range === option.key}
            onClick={() => setRange(option.key)}
            className={cn(
              "min-h-11 shrink-0 rounded-chip border px-4 text-label font-bold",
              range === option.key ? "border-white bg-white text-primary" : "border-white/40 text-on-primary",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );

  const needed = data ? sortByName(data.items.filter((item) => !item.checked)) : [];
  const have = data ? sortByName(data.items.filter((item) => item.checked)) : [];
  const returned = data?.items.filter((item) => item.status === "returned") ?? [];
  const toggle = (item: ShoppingItem) => setChecked.mutate({ itemId: item.id, checked: !item.checked });

  return (
    <MealsTab view="shopping" header={header}>
      {compact && data && (
        <div className="fixed inset-x-0 top-0 z-30 mx-auto w-full max-w-[var(--app-max-width)] bg-primary px-5 pt-[calc(8px+env(safe-area-inset-top))] pb-3 text-on-primary">
          <p className="text-label font-bold">
            {label} · {rangeText}
          </p>
          <p className="text-caption text-on-primary/80">
            살 재료 {data.neededCount} · 이미 있어요 {data.checkedCount} · 식단 {dayCount}일 · 레시피 {data.mealCount}개
          </p>
        </div>
      )}

      {!data ? (
        list.isError ? (
          <div className="page-x pt-6">
            <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} retrying={list.isFetching} />
          </div>
        ) : (
          <LoadingState label="장보기 목록을 불러오는 중" />
        )
      ) : data.mealCount === 0 && data.items.length === 0 ? (
        <EmptyShopping range={range} onWiden={() => setRange("14d")} />
      ) : (
        <div className="pb-8">
          <section aria-label="요약" className="page-x -mt-12 relative">
            <dl className="grid grid-cols-3 divide-x divide-hairline rounded-xl bg-surface p-4 shadow-lift">
              <Summary label="살 재료" value={String(data.neededCount)} tone="primary" />
              <Summary label="이미 있어요" value={String(data.checkedCount)} />
              <Summary label="식단" value={`${dayCount}일`} />
            </dl>
          </section>

          {returned.length > 0 && <ReturnedBanner list={data} returned={returned} />}

          <ItemSection title="살 재료" count={needed.length} items={needed} onToggle={toggle} onSubstitute={setSubstituting} pending={setChecked.isPending} />
          {have.length > 0 && <ItemSection title="이미 있어요" count={have.length} items={have} onToggle={toggle} onSubstitute={setSubstituting} pending={setChecked.isPending} />}
          {setChecked.isError && (
            <p role="alert" className="page-x pt-3 text-body-md text-error">
              체크를 저장하지 못했어요. 목록은 그대로예요. {errorMessage(setChecked.error)}
            </p>
          )}
        </div>
      )}
      <SubstituteModal range={range} item={substituting} onClose={() => setSubstituting(null)} />
    </MealsTab>
  );
}

function useCompactHeader(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setCompact((current) => (current ? y > COMPACT_EXIT : y > COMPACT_ENTER));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return compact;
}

function Summary({ label, value, tone }: { label: string; value: string; tone?: "primary" }) {
  return (
    <div className="px-3 first:pl-0">
      <dt className="text-body-md text-muted">{label}</dt>
      <dd className={cn("mt-1 text-[36px] leading-none font-bold", tone === "primary" ? "text-primary" : "text-ink")}>{value}</dd>
    </div>
  );
}

function ReturnedBanner({ list, returned }: { list: ShoppingList; returned: ShoppingItem[] }) {
  // The banner names the day with the most returned causes, e.g. "12/26에 레시피 2개가 추가돼 재료 3개가 다시 살 재료로 돌아왔어요".
  const perDate = new Map<ISODate, Set<string>>();
  for (const item of returned) {
    for (const source of item.returnedSources) perDate.set(source.date, (perDate.get(source.date) ?? new Set()).add(source.entryId));
  }
  const [date, entries] = [...perDate.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0] ?? [null, new Set<string>()];
  const text = date
    ? `${md(date)}에 레시피 ${entries.size}개가 추가돼 재료 ${returned.length}개가 다시 살 재료로 돌아왔어요`
    : `재료 ${list.returnedCount}개가 다시 살 재료로 돌아왔어요`;
  return (
    <p role="status" className="page-x mt-5">
      <span className="flex items-start gap-3 rounded-lg bg-warning-soft p-4 text-body-md text-warning">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
        {text}
      </span>
    </p>
  );
}

function ItemSection({
  title,
  count,
  items,
  onToggle,
  onSubstitute,
  pending,
}: {
  title: string;
  count: number;
  items: ShoppingItem[];
  onToggle: (item: ShoppingItem) => void;
  onSubstitute: (item: ShoppingItem) => void;
  pending: boolean;
}) {
  return (
    <section aria-label={title} className="page-x pt-6">
      <div className="flex items-baseline justify-between">
        <h3 className="text-heading-lg text-ink">
          {title} {count}
        </h3>
        <span className="text-body-md text-muted">가나다순</span>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-body-md text-muted">모두 챙겼어요.</p>
      ) : (
        <ul className="mt-1 divide-y divide-hairline">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} onToggle={() => onToggle(item)} onSubstitute={() => onSubstitute(item)} pending={pending} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ItemRow({ item, onToggle, onSubstitute, pending }: { item: ShoppingItem; onToggle: () => void; onSubstitute: () => void; pending: boolean }) {
  const returned = item.status === "returned";
  const count = recipeCount(item);
  const only = item.sources[0];
  const meta = `${formatAmounts(item.amounts)} · ${count === 1 && only ? recipeTitle(only.recipeTitle) : `레시피 ${count}개`}`;
  return (
    <li className="flex min-h-16 items-center gap-3 py-3">
      <input
        type="checkbox"
        aria-label={`${item.name} 챙김`}
        checked={item.checked}
        disabled={pending}
        onChange={onToggle}
        className="size-6 shrink-0 cursor-pointer appearance-none rounded-sm border-2 border-border-strong bg-surface checked:border-secondary checked:bg-primary"
      />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className={cn("text-body-lg font-bold", item.checked ? "text-muted line-through" : "text-ink")}>{item.name}</span>
          {returned && <span className="rounded-sm bg-warning-soft px-2 py-1 text-badge text-warning">추가 필요</span>}
        </p>
        {returned ? (
          <ReturnedDetail item={item} />
        ) : (
          <p className="text-body-md text-muted">
            {meta}
            {item.substituteFor.length > 0 && ` · ${item.substituteFor.map((s) => `${s.originalName} 대체`).join(", ")}`}
            {item.hasSubstituteCandidates && !item.checked && <SubstituteLink name={item.name} onClick={onSubstitute} />}
          </p>
        )}

      </div>
      {!item.checked && (
        <a
          href={buildCoupangSearchUrl(item.name)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${item.name} 쿠팡에서 찾기`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] bg-primary-soft px-3 text-label font-bold text-primary"
        >
          <ShoppingCart className="size-5" aria-hidden />
          쿠팡
        </a>
      )}
    </li>
  );
}

/** Small green link in the meta line; the invisible padding keeps a 44px touch target. */
function SubstituteLink({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <>
      {" · "}
      <button
        type="button"
        onClick={onClick}
        aria-label={`${name} 대체 재료 보기`}
        className="relative font-bold text-primary before:absolute before:-inset-x-3 before:-inset-y-3.5 before:content-['']"
      >
        대체
      </button>
    </>
  );
}

/** Only what is missing, then what is already covered and which meal caused it. Items without a quantity read "새 식단에도 필요". */
function ReturnedDetail({ item }: { item: ShoppingItem }) {
  const unknown = item.shortfall.every((amount) => amount.quantity === null);
  const cause = item.returnedSources[0];
  const covered = formatAmounts(item.covered.filter((amount) => amount.quantity !== null));
  const why = cause
    ? `${md(cause.date)} ${recipeTitle(cause.recipeTitle)} ${cause.reason === "more_servings" ? "인분 늘림" : "추가"}`
    : "";
  return (
    <>
      <p className="text-body-md font-bold text-ink">{unknown ? "새 식단에도 필요" : `추가로 ${formatAmounts(item.shortfall)}`}</p>
      <p className="text-body-md text-muted">{[covered && `${covered}은 준비됨`, why].filter(Boolean).join(" · ")}</p>
    </>
  );
}

function EmptyShopping({ range, onWiden }: { range: ShoppingRangeKey; onWiden: () => void }) {
  return (
    <div className="page-x pt-6">
      <EmptyState
        title="다가오는 식단이 없어요"
        description="식단을 정하면 필요한 재료가 여기에 모여요."
        action={
          <>
            <NextLink href="/meals" className={buttonClass("primary", "md", "w-full")}>
              캘린더에서 레시피 추가
            </NextLink>
            {range !== "14d" && (
              <button type="button" onClick={onWiden} className="min-h-11 text-label font-bold text-primary">
                다음 14일로 넓혀 보기
              </button>
            )}
          </>
        }
      />
    </div>
  );
}
