import type { ReturnedSource, ShoppingAmount, ShoppingItemSource } from "@/lib/api/contracts";
import { roundQuantity } from "./scaling";

/** Normalized ingredient name: the ingredient master's unique key (spaces and case only; "마늘" ≠ "다진 마늘"). */
export function normalizeIngredientName(name: string): string {
  return name.trim().replace(/\s+/g, "").toLowerCase();
}

/** Units that can be converted safely. Anything else is merged only with the exact same unit. */
const UNIT_FAMILIES: Record<string, { base: string; factor: number }> = {
  g: { base: "g", factor: 1 },
  kg: { base: "g", factor: 1000 },
  ml: { base: "ml", factor: 1 },
  l: { base: "ml", factor: 1000 },
};

function unitKey(unit: string | null): { key: string; factor: number; display: string | null } {
  if (unit === null) return { key: "", factor: 1, display: null };
  const lower = unit.trim().toLowerCase();
  const family = UNIT_FAMILIES[lower];
  if (family) return { key: family.base, factor: family.factor, display: family.base };
  return { key: unit.trim(), factor: 1, display: unit.trim() };
}

/**
 * Merge source usages into display amounts.
 * Only compatible units are summed; unknown quantities are kept as a separate "미확인" amount
 * and are never folded into a numeric total.
 */
export function mergeAmounts(sources: Pick<ShoppingItemSource, "quantity" | "unit">[]): ShoppingAmount[] {
  const known = new Map<string, { quantity: number; unit: string | null }>();
  const unknownUnits = new Map<string, string | null>();

  for (const source of sources) {
    const { key, factor, display } = unitKey(source.unit);
    if (source.quantity === null) {
      unknownUnits.set(key, display);
      continue;
    }
    const current = known.get(key);
    const value = source.quantity * factor;
    known.set(key, { quantity: (current?.quantity ?? 0) + value, unit: display });
  }

  const amounts: ShoppingAmount[] = [];
  for (const { quantity, unit } of known.values()) {
    amounts.push(promoteUnit(roundQuantity(quantity), unit));
  }
  for (const unit of unknownUnits.values()) {
    amounts.push({ quantity: null, unit });
  }
  return amounts;
}

function promoteUnit(quantity: number, unit: string | null): ShoppingAmount {
  if (unit === "g" && quantity >= 1000) return { quantity: roundQuantity(quantity / 1000), unit: "kg" };
  if (unit === "ml" && quantity >= 1000) return { quantity: roundQuantity(quantity / 1000), unit: "L" };
  return { quantity, unit };
}

export interface ShoppingSourceInput extends ShoppingItemSource {
  /** Purchase target ingredient master ID: the substitute's ID when one is applied. */
  targetIngredientId: string;
  /** Purchase target name: the substitute name when one is applied. */
  targetName: string;
}

export interface AggregatedItem {
  id: string;
  name: string;
  amounts: ShoppingAmount[];
  sources: ShoppingItemSource[];
}

/** Group usages by purchase target ingredient (master ID), preserving per-recipe sources. */
export function aggregateShoppingItems(inputs: ShoppingSourceInput[]): AggregatedItem[] {
  const groups = new Map<string, { name: string; sources: ShoppingItemSource[] }>();
  for (const { targetIngredientId: id, targetName, ...source } of inputs) {
    const group = groups.get(id) ?? { name: targetName.trim(), sources: [] };
    group.sources.push(source);
    groups.set(id, group);
  }
  return [...groups.entries()].map(([id, group]) => ({
    id,
    name: group.name,
    amounts: mergeAmounts(group.sources),
    sources: group.sources,
  }));
}

/* ---------- Check coverage (API_SPEC.md §6 "체크가 덮는 범위"; the mock backend's version of the server rule) ---------- */

/** Unit dimension of a usage: `mass`/`volume` are converted to g/ml, other units only match themselves, no quantity is `none`. */
export function dimensionOf(quantity: number | null, unit: string | null): string {
  if (quantity === null) return "none";
  const { key } = unitKey(unit);
  return key === "g" ? "mass" : key === "ml" ? "volume" : `count:${key}`;
}

/** Quantity in the base unit of its dimension (g, ml, or the unit itself). */
export function baseQuantity(quantity: number, unit: string | null): number {
  return quantity * unitKey(unit).factor;
}

/** What a check recorded for one meal entry: per ingredient and dimension, the covered amount in the base unit. */
export interface CheckRecord {
  entryId: string;
  itemId: string;
  dimension: string;
  quantity: number;
}

export const checkRecordKey = (entryId: string, itemId: string, dimension: string) => `${entryId}|${itemId}|${dimension}`;

export interface ItemCoverage {
  status: "todo" | "checked" | "returned";
  covered: ShoppingAmount[];
  shortfall: ShoppingAmount[];
  returnedSources: ReturnedSource[];
}

function amountOf(dimension: string, quantity: number, sample: Pick<ShoppingItemSource, "unit">): ShoppingAmount {
  if (dimension === "mass") return promoteUnit(roundQuantity(quantity), "g");
  if (dimension === "volume") return promoteUnit(roundQuantity(quantity), "ml");
  return { quantity: roundQuantity(quantity), unit: sample.unit === null ? null : sample.unit.trim() };
}

/**
 * Coverage of one shopping item: each source (meal entry) is covered up to what its check recorded. A source without a record is a
 * `new_meal` shortfall, a source whose need grew past its record is `more_servings`; quantity-less sources are covered by any record
 * and otherwise come back as "new meal needs it too" (null quantity). `todo` = nothing recorded for any source.
 */
export function computeCoverage(sources: ShoppingItemSource[], records: ReadonlyMap<string, number>, itemId: string, amounts: ShoppingAmount[]): ItemCoverage {
  const covered = new Map<string, number>();
  const shortfall = new Map<string, number>();
  const sample = new Map<string, ShoppingItemSource>();
  const returnedSources: ReturnedSource[] = [];
  let anyRecord = false;
  let coveredNone = false;
  const noneShortfall = new Map<string, ShoppingAmount>();

  for (const source of sources) {
    const dimension = dimensionOf(source.quantity, source.unit);
    const recorded = records.get(checkRecordKey(source.entryId, itemId, dimension));
    const hasRecord = recorded !== undefined;
    if (hasRecord) anyRecord = true;
    const base = (q: number) => baseQuantity(q, source.unit);
    const sourceShortfall: ShoppingAmount[] = [];
    let reason: "new_meal" | "more_servings" | null = null;
    if (source.quantity === null) {
      if (hasRecord) coveredNone = true;
      else {
        reason = "new_meal";
        const unit = source.unit === null ? null : source.unit.trim();
        noneShortfall.set(unit ?? "", { quantity: null, unit });
        sourceShortfall.push({ quantity: null, unit });
      }
    } else {
      const need = base(source.quantity);
      const have = Math.min(need, recorded ?? 0);
      sample.set(dimension, source);
      covered.set(dimension, (covered.get(dimension) ?? 0) + have);
      if (need - have > 1e-9) {
        shortfall.set(dimension, (shortfall.get(dimension) ?? 0) + (need - have));
        reason = hasRecord ? "more_servings" : "new_meal";
        sourceShortfall.push(amountOf(dimension, need - have, source));
      }
    }
    if (reason && anyRecordFor(sources, records, itemId)) {
      returnedSources.push({ entryId: source.entryId, date: source.date, recipeId: source.recipeId, recipeTitle: source.recipeTitle, reason, shortfall: sourceShortfall });
    }
  }

  const coveredAmounts: ShoppingAmount[] = [...covered.entries()].filter(([, q]) => q > 0).map(([d, q]) => amountOf(d, q, sample.get(d)!));
  if (coveredNone && coveredAmounts.length === 0) coveredAmounts.push({ quantity: null, unit: null });
  const shortfallAmounts: ShoppingAmount[] = [...shortfall.entries()].map(([d, q]) => amountOf(d, q, sample.get(d)!));
  shortfallAmounts.push(...noneShortfall.values());

  if (!anyRecord) return { status: "todo", covered: [], shortfall: amounts, returnedSources: [] };
  if (shortfallAmounts.length === 0) return { status: "checked", covered: coveredAmounts, shortfall: [], returnedSources: [] };
  return { status: "returned", covered: coveredAmounts, shortfall: shortfallAmounts, returnedSources };
}

function anyRecordFor(sources: ShoppingItemSource[], records: ReadonlyMap<string, number>, itemId: string): boolean {
  return sources.some((s) => records.has(checkRecordKey(s.entryId, itemId, dimensionOf(s.quantity, s.unit))));
}
