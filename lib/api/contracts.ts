/**
 * TypeScript API contracts for the FastAPI backend.
 *
 * The backend is not implemented yet; these types are the agreed draft that the
 * MSW mocks implement. JSON fields are camelCase (FastAPI/Pydantic `alias_generator=to_camel`).
 * Dates are local calendar dates `YYYY-MM-DD`; timestamps are ISO 8601 strings.
 * `null` quantities, servings or minutes mean "미확인" — never an estimated value.
 */

export type ISODate = string;
export type ISODateTime = string;

/* ---------- Errors ---------- */

export type ApiErrorCode =
  | "validation_error"
  | "duplicate_recipe"
  | "not_found"
  | "conflict"
  | "no_candidates"
  | "unauthorized"
  | "forbidden"
  | "invalid_credentials"
  | "username_taken"
  | "server_error";

export interface ApiErrorBody {
  code: ApiErrorCode;
  message: string;
  /** Field-level validation messages, keyed by field name. */
  fieldErrors?: Record<string, string>;
  /** Extra payload, e.g. the existing recipe for `duplicate_recipe`. */
  details?: unknown;
}

/* ---------- Auth (AUTH-002, API_SPEC.md §11) ---------- */

export interface AuthUser {
  id: string;
  /** `null` for an account without a profile (created in the Supabase dashboard). */
  username: string | null;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  /** Access token expiry, Unix seconds. */
  expiresAt: number;
  user: AuthUser;
}

/** Body of `POST /auth/signup` and `POST /auth/login`. */
export interface AuthCredentials {
  username: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

/* ---------- Recipes (F-01, F-11) ---------- */

export type RecipeStatus = "importing" | "needs_review" | "saved" | "failed";

export const RECIPE_CATEGORIES = ["main", "simple", "soup", "side", "sauce"] as const;
export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number];

export interface RecipeIngredient {
  id: string;
  /** Ingredient master ID. The analyzer links every extracted name to the shared ingredient table. */
  ingredientId: string;
  name: string;
  quantity: number | null;
  unit: string | null;
}

export interface CookingLogSummary {
  id: string;
  mealDate: ISODate;
  completedAt: ISODateTime;
  rating: number | null;
  memo: string | null;
}

/** One row of `GET /cooking-logs` (viewer's own logs, meal-plan completions included): the log plus a recipe summary. */
export interface MyCookingLog extends CookingLogSummary {
  recipe: { id: string; title: string | null; imageUrl: string | null; cookMinutes: number | null; grade: RecipeGrade | null };
}

/** `GET /me/summary`. */
export interface MySummary {
  recipeCount: number;
  cookingLogCount: number;
  receivedLikeCount: number;
}

/** `GET /recipes` sort keys (API_SPEC.md §2.1). `grade` is the server default. */
export const RECIPE_SORT_KEYS = ["grade", "likes", "cooks", "views", "newest"] as const;
export type RecipeSortKey = (typeof RECIPE_SORT_KEYS)[number];

export const RECIPE_GRADES = ["S", "A", "B", "C", "D"] as const;
export type RecipeGrade = (typeof RECIPE_GRADES)[number];

/** Per-account counts plus the server-computed grade (API_SPEC.md §12). */
export interface RecipeStats {
  viewCount: number;
  likeCount: number;
  cookCount: number;
  /** 0–100, one decimal. */
  score: number;
  /** `null` while there is no view and no cook yet ("집계 중"). */
  grade: RecipeGrade | null;
}

/** The requester's own state; `Recipe.me` is `null` for guests. `cooked` is read-only: it follows the viewer's cooking logs. */
export interface RecipeMe {
  liked: boolean;
  cooked: boolean;
}

export interface RecipeLikeResponse {
  liked: boolean;
  likeCount: number;
}

/**
 * `POST /recipes/{id}/cooking-logs` (no meal needed). Every field is optional: no rating and memo = "요리 완료" only.
 * 422 `fieldErrors`: `cookedOn` in the future, `rating` outside 1–5, `memo` without a `rating`.
 * The first log of an account also sets `me.cooked` and counts once in `stats.cookCount` (both read-only).
 */
export interface CookingLogCreateRequest {
  /** Day cooked, `YYYY-MM-DD`, not in the future; the server uses today when omitted. */
  cookedOn?: ISODate;
  rating?: number | null;
  memo?: string | null;
}

/** Query of `GET /recipes` (API_SPEC.md §2.1). `limit` 1–100 (default 50), `offset` ≥ 0. */
export interface RecipeListParams {
  q?: string;
  category?: RecipeCategory | null;
  /** Own recipes only; needs an account. */
  mine?: boolean;
  sort?: RecipeSortKey;
  limit?: number;
  offset?: number;
}

export interface Recipe {
  id: string;
  /** `null` for a manually entered recipe without a reference link (§2.8). */
  sourceUrl: string | null;
  title: string | null;
  imageUrl: string | null;
  status: RecipeStatus;
  category: RecipeCategory | null;
  baseServings: number | null;
  cookMinutes: number | null;
  ingredients: RecipeIngredient[];
  steps: string[];
  /** Fields the extractor could not confirm. */
  uncertainFields: string[];
  failureReason: string | null;
  /** The viewer's own cooking logs of this recipe (any visible recipe); `[]` for guests. */
  cookingLogs: CookingLogSummary[];
  ownerId: string;
  /** `null` when the owner has no profile. */
  ownerUsername: string | null;
  /** Whether the requester owns it (`false` for guests). Gates edit/delete in the UI; the server enforces it. */
  isMine: boolean;
  stats: RecipeStats;
  /** `null` for guests. */
  me: RecipeMe | null;
  createdAt: ISODateTime;
}

export interface RecipeSummary {
  id: string;
  title: string | null;
  imageUrl: string | null;
  cookMinutes: number | null;
}

/**
 * The same source (YouTube video ID, 만개의레시피 recipe ID, Instagram post code or normalized URL) is never saved twice:
 * a duplicate returns 409 `duplicate_recipe`; a soft-deleted one is restored (200 instead of 202).
 */
export interface ImportRecipeRequest {
  url: string;
  title?: string;
}

export interface DuplicateRecipeDetails {
  existingRecipe: RecipeSummary;
}

export interface RevisionRequest {
  comment?: string;
}

/* ---------- Side dishes (F-04) ---------- */

export interface SideDishCandidate {
  recipe: RecipeSummary;
  reason: string;
  alreadyLinked: boolean;
}

export interface SideDishRecommendationRequest {
  limit?: number;
}

export interface SideDishRecommendationResponse {
  recipeId: string;
  candidates: SideDishCandidate[];
}

/* ---------- Meal plans (API_SPEC.md §4, month calendar) ---------- */

/** A planned recipe in the calendar: `RecipeSummary` plus grade and category. */
export interface MealRecipe extends RecipeSummary {
  grade: RecipeGrade | null;
  category: RecipeCategory | null;
}

/** One planned recipe on one date (date + recipe = one row); servings, completion and cooking log are its own. */
export interface MealEntry {
  id: string;
  date: ISODate;
  recipe: MealRecipe;
  /** Integer 1–20. */
  servings: number;
  completedAt: ISODateTime | null;
  /** Current completion log (rated with `PUT /cooking-logs/{id}/review`). */
  cookingLogId: string | null;
}

export interface MealDay {
  date: ISODate;
  meals: MealEntry[];
}

/** `GET /meal-plans/months/{month}`: only dates that have meals (ascending), no days of neighbouring months. */
export interface MonthPlan {
  month: string; // YYYY-MM
  days: MealDay[];
}

/** `POST /meal-plans/days/{date}/meals`: 1–20 recipes at once, all or nothing. */
export interface AddMealsRequest {
  meals: Array<{ recipeId: string; servings: number }>;
}

/** `PATCH /meal-plans/entries/{id}`: at least one of the two; `date` moves the entry (same id, shopping checks follow). */
export interface UpdateMealRequest {
  servings?: number;
  date?: ISODate;
}

export interface CompleteMealResponse {
  entry: MealEntry;
}

/** `GET /meals/today` */
export interface TodayMealResponse {
  date: ISODate;
  meals: MealEntry[];
  hasSavedRecipes: boolean;
}

/** Most meals one date can hold (API_SPEC.md §4). */
export const MEALS_PER_DAY_MAX = 20;
export const MEAL_SERVINGS_MIN = 1;
export const MEAL_SERVINGS_MAX = 20;

export const RATING_MIN = 1;
export const RATING_MAX = 5;

export interface CookingReviewRequest {
  /** Required integer 1–5. */
  rating: number;
  memo?: string | null;
}

/* ---------- Shopping list (API_SPEC.md §6) ---------- */

export interface ShoppingAmount {
  quantity: number | null;
  unit: string | null;
}

export interface ShoppingItemSource {
  entryId: string;
  date: ISODate;
  recipeId: string;
  recipeTitle: string | null;
  originalName: string;
  quantity: number | null;
  unit: string | null;
}

export interface AppliedSubstitute {
  entryId: string;
  date: ISODate;
  recipeId: string;
  recipeTitle: string | null;
  originalName: string;
}

/** A meal that caused a shortfall after the item was checked. */
export interface ReturnedSource {
  entryId: string;
  date: ISODate;
  recipeId: string;
  recipeTitle: string | null;
  reason: "new_meal" | "more_servings";
  shortfall: ShoppingAmount[];
}

export type ShoppingItemStatus = "todo" | "checked" | "returned";

export interface ShoppingItem {
  /** Stable key: ingredient master ID. Preserved across recalculation. */
  id: string;
  /** Current purchase target name (substitute name when one is applied). */
  name: string;
  /** `todo`: nothing covered; `checked`: all covered; `returned`: checked once, a later meal needs more. */
  status: ShoppingItemStatus;
  /** `status === "checked"`. */
  checked: boolean;
  /** Needed in the whole range. */
  amounts: ShoppingAmount[];
  /** Covered by the check. */
  covered: ShoppingAmount[];
  /** Still to buy now: equals `amounts` for `todo`, empty for `checked`. A null quantity means "new meal needs it too". */
  shortfall: ShoppingAmount[];
  returnedSources: ReturnedSource[];
  sources: ShoppingItemSource[];
  /** Present when this item exists because a substitute was applied. */
  substituteFor: AppliedSubstitute[];
  hasSubstituteCandidates: boolean;
}

export interface ShoppingMeal {
  entryId: string;
  date: ISODate;
  recipeId: string;
  recipeTitle: string | null;
  servings: number;
}

export interface ShoppingList {
  from: ISODate;
  to: ISODate;
  mealCount: number;
  /** Uncompleted meals in the range. */
  meals: ShoppingMeal[];
  items: ShoppingItem[];
  /** `todo` + `returned`. */
  neededCount: number;
  checkedCount: number;
  /** Subset of `neededCount`. */
  returnedCount: number;
}

/** `GET /shopping-lists/summary` (badges): same range rules, default today…+6 days. */
export interface ShoppingSummary {
  from: ISODate;
  to: ISODate;
  neededCount: number;
  mealCount: number;
}

/** Range of a shopping request: omitted `from`/`to` mean today…+6 days; `to=next-meal` ends at the nearest uncompleted meal day. */
export interface ShoppingRangeQuery {
  from?: ISODate;
  to?: ISODate | "next-meal";
}

export interface SubstituteCandidate {
  id: string;
  name: string;
  /** e.g. "버터 1 : 식용유 0.8" */
  ratio: string | null;
  quantity: number | null;
  unit: string | null;
  tasteDifference: string;
  cookingChange: string | null;
  caution: string | null;
  /** True when quantity/ratio cannot be confirmed and the user must confirm before applying. */
  uncertain: boolean;
}

export interface SubstituteTarget {
  entryId: string;
  date: ISODate;
  recipeId: string;
  recipeTitle: string | null;
  originalName: string;
  candidates: SubstituteCandidate[];
}

export interface SubstituteOptions {
  itemId: string;
  itemName: string;
  targets: SubstituteTarget[];
}

export interface ApplySubstituteRequest {
  entryId: string;
  /** Optional; when sent it must be the entry's recipe. */
  recipeId?: string;
  candidateId: string;
  /** Required when the candidate is uncertain. */
  confirmedUncertain?: boolean;
}

/* ---------- Manual recipe input & units (RECIPE-001, §2.8, §2.10) ---------- */

/** Order of `GET /units`: mass → volume → count → unmeasured, then by label. */
export type UnitDimension = "mass" | "volume" | "count" | "unmeasured";

export interface Unit {
  code: string;
  /** Display name, e.g. "큰술". The server also accepts it as an alias inside `amount`. */
  label: string;
  dimension: UnitDimension;
}

export interface RecipeIngredientInput {
  /** Existing `RecipeIngredient.id` (§2.9 updates only). */
  id?: string;
  name: string;
  /** Raw amount text such as "2큰술" or "약간"; the server parses it (`UNIT_CONVERSION.md`). */
  amount?: string;
}

/** `POST /recipes`: saved right away (`status=saved`); 422 `fieldErrors.title | ingredients | sourceUrl | imageUrl`. */
export interface RecipeCreateRequest {
  title: string;
  category?: RecipeCategory;
  /** Integer 1–100. */
  baseServings?: number;
  /** Integer 0–1440. */
  cookMinutes?: number;
  /** At least one. */
  ingredients: RecipeIngredientInput[];
  steps?: string[];
  sourceUrl?: string;
  imageUrl?: string;
}
