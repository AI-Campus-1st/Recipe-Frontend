import type { RecipeCategory, RecipeGrade, RecipeSortKey } from "@/lib/api/contracts";

/** Recipe list/detail constants (RECIPE-005, RECIPE-006): routes, paging, sort keys and grade presentation. */

export const RECIPE_ROUTES = {
  list: "/recipes",
  detail: (recipeId: string) => `/recipes/${encodeURIComponent(recipeId)}`,
} as const;

/** `limit` of `GET /recipes` per page on the recipe list; the server allows 1–100 (default 50). */
export const RECIPE_PAGE_SIZE = 20;
/** Delay before typing in the search box becomes a `q` request. */
export const RECIPE_SEARCH_DEBOUNCE_MS = 300;

/** Largest page the server allows: used to load every own recipe for the meal pickers. */
export const RECIPE_MAX_PAGE_SIZE = 100;

export const DEFAULT_RECIPE_SORT: RecipeSortKey = "grade";

export const RECIPE_SORT_OPTION_LABELS: Record<RecipeSortKey, string> = {
  grade: "등급순",
  newest: "최신순",
  likes: "추천순",
  cooks: "요리순",
  views: "조회순",
};

/** Options of the sort dropdown and the filter sheet, in order (every API sort key). */
export const RECIPE_SORT_CHIPS: RecipeSortKey[] = ["grade", "newest", "likes", "cooks", "views"];

/**
 * Explore quick chips (RECIPE-008): a sort (single choice, replaces the dropdown there) and a category (single choice,
 * combines with the sort). 반찬·소스 are side-dish kinds and live in the filter sheet only. Revisit with real usage data.
 */
export const RECIPE_QUICK_SORTS: RecipeSortKey[] = ["grade", "cooks", "newest"];
export const RECIPE_QUICK_SORT_LABELS: Partial<Record<RecipeSortKey, string>> = { grade: "인기", cooks: "많이 만든", newest: "최신" };
export const RECIPE_QUICK_CATEGORIES: RecipeCategory[] = ["main", "simple", "soup"];

/** Status filter of 내 레시피 (no API support: applied to the loaded list). */
export const RECIPE_STATUS_FILTERS = ["all", "needs_review", "failed"] as const;
export type RecipeStatusFilter = (typeof RECIPE_STATUS_FILTERS)[number];
export const RECIPE_STATUS_FILTER_LABELS: Record<RecipeStatusFilter, string> = { all: "전체", needs_review: "검토 필요", failed: "수집 실패" };

/** Grade chip classes. The letter is always printed, so colour is never the only cue. `null` grade = still being tallied. */
export const RECIPE_GRADE_STYLES: Record<RecipeGrade, string> = {
  S: "bg-secondary text-white",
  A: "bg-accent text-on-accent",
  B: "bg-primary-soft text-success ring-1 ring-inset ring-success/40",
  C: "bg-surface-soft text-warning ring-1 ring-inset ring-warning/40",
  D: "bg-surface-soft text-muted ring-1 ring-inset ring-border-strong",
};

export const RECIPE_GRADE_PENDING_LABEL = "집계 중";
