import { RECIPE_CATEGORIES, RECIPE_SORT_KEYS, type RecipeCategory, type RecipeSortKey } from "@/lib/api/contracts";
import { DEFAULT_RECIPE_SORT, RECIPE_STATUS_FILTERS, type RecipeStatusFilter } from "./constants";

/** Search, sort, category and status of the recipe list. They live in the URL (`?q=&sort=&category=&status=`) so refresh, sharing and back keep them. */
export interface RecipeFilters {
  q: string;
  sort: RecipeSortKey;
  category: RecipeCategory | null;
  /** 내 레시피 only. */
  status: RecipeStatusFilter;
}

export const DEFAULT_RECIPE_FILTERS: RecipeFilters = { q: "", sort: DEFAULT_RECIPE_SORT, category: null, status: "all" };

const includes = <T extends string>(values: readonly T[], value: string | null): value is T => !!value && (values as readonly string[]).includes(value);

/** Unknown or missing values fall back to the defaults, so a hand-edited URL never breaks the list. */
export function parseRecipeFilters(params: { get(name: string): string | null }): RecipeFilters {
  const sort = params.get("sort");
  const category = params.get("category");
  const status = params.get("status");
  return {
    q: params.get("q")?.slice(0, 50) ?? "",
    sort: includes(RECIPE_SORT_KEYS, sort) ? sort : DEFAULT_RECIPE_FILTERS.sort,
    category: includes(RECIPE_CATEGORIES, category) ? category : null,
    status: includes(RECIPE_STATUS_FILTERS, status) ? status : "all",
  };
}

/** Query string for `filters` on top of `base`; defaults are left out and unrelated params (e.g. `highlight`) are kept. */
export function recipeFiltersQuery(filters: RecipeFilters, base: { toString(): string } = ""): string {
  const params = new URLSearchParams(base.toString());
  const set = (name: string, value: string | null) => (value ? params.set(name, value) : params.delete(name));
  set("q", filters.q.trim() || null);
  set("sort", filters.sort === DEFAULT_RECIPE_FILTERS.sort ? null : filters.sort);
  set("category", filters.category);
  set("status", filters.status === "all" ? null : filters.status);
  return params.toString();
}

/** Number on the filter button: the choices made in the sheet (search has its own box). */
export function activeFilterCount(filters: RecipeFilters, { withStatus }: { withStatus: boolean }): number {
  return (
    (filters.sort !== DEFAULT_RECIPE_FILTERS.sort ? 1 : 0) + (filters.category ? 1 : 0) + (withStatus && filters.status !== "all" ? 1 : 0)
  );
}
