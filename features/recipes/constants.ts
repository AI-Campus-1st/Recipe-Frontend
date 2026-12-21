import type { RecipeGrade, RecipeSortKey } from "@/lib/api/contracts";

/** Recipe list/detail constants (RECIPE-005, RECIPE-006): routes, paging, sort keys and grade presentation. */

export const RECIPE_ROUTES = {
  list: "/recipes",
  detail: (recipeId: string) => `/recipes/${encodeURIComponent(recipeId)}`,
} as const;

/** `limit` of `GET /recipes` per page on the recipe list; the server allows 1–100 (default 50). */
export const RECIPE_PAGE_SIZE = 20;
/** Delay before typing in the search box becomes a `q` request. */
export const RECIPE_SEARCH_DEBOUNCE_MS = 300;

export const RECIPE_SCOPES = ["all", "mine"] as const;
export type RecipeScope = (typeof RECIPE_SCOPES)[number];
export const RECIPE_SCOPE_LABELS: Record<RecipeScope, string> = { all: "전체", mine: "내 레시피" };

/** Largest page the server allows: used to load every own recipe for the meal pickers. */
export const RECIPE_MAX_PAGE_SIZE = 100;

export const DEFAULT_RECIPE_SORT: RecipeSortKey = "grade";

export const RECIPE_SORT_OPTION_LABELS: Record<RecipeSortKey, string> = {
  grade: "등급순",
  newest: "최신순",
  likes: "추천순",
  cooks: "조리순",
  views: "조회순",
};

/** Chips shown on the recipe list, in order. `views` is accepted by the API but not offered here. */
export const RECIPE_SORT_CHIPS: RecipeSortKey[] = ["grade", "newest", "likes", "cooks"];

/** Grade chip classes. The letter is always printed, so colour is never the only cue. `null` grade = still being tallied. */
export const RECIPE_GRADE_STYLES: Record<RecipeGrade, string> = {
  S: "bg-secondary text-white",
  A: "bg-primary text-on-primary",
  B: "bg-primary-soft text-success ring-1 ring-inset ring-success/40",
  C: "bg-surface-soft text-warning ring-1 ring-inset ring-warning/40",
  D: "bg-surface-soft text-muted ring-1 ring-inset ring-border-strong",
};

export const RECIPE_GRADE_PENDING_LABEL = "집계 중";
