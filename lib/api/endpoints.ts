import { AUTH_API_PATHS } from "@/lib/auth/constants";
import { apiRequest } from "./client";
import type {
  ApplySubstituteRequest,
  AuthCredentials,
  AuthSession,
  AuthUser,
  CompleteMealResponse,
  CookingLogCreateRequest,
  CookingLogSummary,
  CookingReviewRequest,
  ImportRecipeRequest,
  ISODate,
  MealDetail,
  MealPlanEntry,
  MonthSummary,
  MyCookingLog,
  MySummary,
  Recipe,
  RecipeCreateRequest,
  RecipeLikeResponse,
  RecipeListParams,
  RecipeSummary,
  RefreshRequest,
  SetDayMealRequest,
  ShoppingList,
  SideDishRecommendationRequest,
  SideDishRecommendationResponse,
  SubstituteOptions,
  TodayMeals,
  ShoppingSummary,
  Unit,
  WeeklyMealPlan,
} from "./contracts";

/** All FastAPI endpoints used by the app. UI code goes through feature hooks, not this file directly. */

const enc = encodeURIComponent;

/** `?q=…&sort=…` for `GET /recipes`; unset values are left out so the server defaults apply. */
function recipeListQuery({ q, category, mine, sort, limit, offset }: RecipeListParams): string {
  const query = new URLSearchParams();
  if (q?.trim()) query.set("q", q.trim());
  if (category) query.set("category", category);
  if (mine) query.set("mine", "true");
  if (sort) query.set("sort", sort);
  if (limit !== undefined) query.set("limit", String(limit));
  if (offset) query.set("offset", String(offset));
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** Account endpoints (AUTH-002, API_SPEC.md §11). Session handling lives in `lib/api/client.ts` and `features/auth`. */
export const authApi = {
  signup: (body: AuthCredentials) => apiRequest<AuthSession>(AUTH_API_PATHS.signup, { method: "POST", body }),
  login: (body: AuthCredentials) => apiRequest<AuthSession>(AUTH_API_PATHS.login, { method: "POST", body }),
  refresh: (body: RefreshRequest) => apiRequest<AuthSession>(AUTH_API_PATHS.refresh, { method: "POST", body }),
  me: () => apiRequest<AuthUser>(AUTH_API_PATHS.me),
  logout: () => apiRequest<void>(AUTH_API_PATHS.logout, { method: "POST" }),
};

export const recipesApi = {
  list: (params: RecipeListParams = {}) => apiRequest<Recipe[]>(`/recipes${recipeListQuery(params)}`),
  detail: (id: string) => apiRequest<Recipe>(`/recipes/${enc(id)}`),
  import: (body: ImportRecipeRequest) => apiRequest<Recipe>("/recipes/import", { method: "POST", body }),
  retry: (id: string) => apiRequest<Recipe>(`/recipes/${enc(id)}/retry`, { method: "POST" }),
  requestRevision: (id: string, comment?: string) =>
    apiRequest<Recipe>(`/recipes/${enc(id)}/revision-requests`, { method: "POST", body: { comment } }),
  confirm: (id: string) => apiRequest<Recipe>(`/recipes/${enc(id)}/confirm`, { method: "POST" }),
  remove: (id: string) => apiRequest<void>(`/recipes/${enc(id)}`, { method: "DELETE" }),
  /** Manual input (RECIPE-001, §2.8). */
  create: (body: RecipeCreateRequest) => apiRequest<Recipe>("/recipes", { method: "POST", body }),
  /* RECIPE-005: counted once per account (API_SPEC.md §12) */
  recordView: (id: string) => apiRequest<void>(`/recipes/${enc(id)}/views`, { method: "POST" }),
  like: (id: string) => apiRequest<RecipeLikeResponse>(`/recipes/${enc(id)}/like`, { method: "PUT" }),
  unlike: (id: string) => apiRequest<RecipeLikeResponse>(`/recipes/${enc(id)}/like`, { method: "DELETE" }),
  /** Cooking record without a meal (RECIPE-007). Same-day duplicates are allowed. */
  createCookingLog: (id: string, body: CookingLogCreateRequest) =>
    apiRequest<CookingLogSummary>(`/recipes/${enc(id)}/cooking-logs`, { method: "POST", body }),
};

/** Viewer's own cooking logs, newest first (meal_date desc, completed_at desc). No total: an empty page is the end. */
export const cookingLogsApi = {
  list: ({ limit, offset }: { limit?: number; offset?: number } = {}) => {
    const query = new URLSearchParams();
    if (limit !== undefined) query.set("limit", String(limit));
    if (offset) query.set("offset", String(offset));
    const text = query.toString();
    return apiRequest<MyCookingLog[]>(`/cooking-logs${text ? `?${text}` : ""}`);
  },
};

export const meApi = {
  summary: () => apiRequest<MySummary>("/me/summary"),
};

export const sideDishesApi = {
  list: (recipeId: string) => apiRequest<RecipeSummary[]>(`/recipes/${enc(recipeId)}/side-dishes`),
  link: (recipeId: string, sideRecipeId: string) =>
    apiRequest<RecipeSummary[]>(`/recipes/${enc(recipeId)}/side-dishes/${enc(sideRecipeId)}`, { method: "PUT" }),
  unlink: (recipeId: string, sideRecipeId: string) =>
    apiRequest<void>(`/recipes/${enc(recipeId)}/side-dishes/${enc(sideRecipeId)}`, { method: "DELETE" }),
  recommend: (recipeId: string, body: SideDishRecommendationRequest = {}) =>
    apiRequest<SideDishRecommendationResponse>(`/recipes/${enc(recipeId)}/side-dishes/recommendations`, {
      method: "POST",
      body,
    }),
};

export const mealPlansApi = {
  week: (weekStart: ISODate) => apiRequest<WeeklyMealPlan>(`/meal-plans/weeks/${enc(weekStart)}`),
  month: (month: string) => apiRequest<MonthSummary>(`/meal-plans/months/${enc(month)}`),
  detail: (entryId: string) => apiRequest<MealDetail>(`/meal-plans/entries/${enc(entryId)}`),
  complete: (entryId: string) =>
    apiRequest<CompleteMealResponse>(`/meal-plans/entries/${enc(entryId)}/complete`, { method: "POST" }),
  today: () => apiRequest<TodayMeals>("/meals/today"),
  review: (logId: string, body: CookingReviewRequest) =>
    apiRequest<CookingLogSummary>(`/cooking-logs/${enc(logId)}/review`, { method: "PUT", body }),
  /* MEAL-001: manual day meal and completion undo */
  setDay: (date: ISODate, body: SetDayMealRequest) =>
    apiRequest<MealPlanEntry>(`/meal-plans/days/${enc(date)}`, { method: "PUT", body }),
  clearDay: (date: ISODate) => apiRequest<void>(`/meal-plans/days/${enc(date)}`, { method: "DELETE" }),
  uncomplete: (entryId: string) =>
    apiRequest<MealPlanEntry>(`/meal-plans/entries/${enc(entryId)}/complete`, { method: "DELETE" }),
};

export const shoppingApi = {
  summary: () => apiRequest<ShoppingSummary>("/shopping-lists/summary"),
  list: (weekStart: ISODate) => apiRequest<ShoppingList>(`/shopping-lists/${enc(weekStart)}`),
  setChecked: (weekStart: ISODate, itemId: string, checked: boolean) =>
    apiRequest<ShoppingList>(`/shopping-lists/${enc(weekStart)}/items/${enc(itemId)}`, {
      method: "PATCH",
      body: { checked },
    }),
  substitutes: (weekStart: ISODate, itemId: string) =>
    apiRequest<SubstituteOptions>(`/shopping-lists/${enc(weekStart)}/items/${enc(itemId)}/substitutes`),
  applySubstitute: (weekStart: ISODate, itemId: string, body: ApplySubstituteRequest) =>
    apiRequest<ShoppingList>(`/shopping-lists/${enc(weekStart)}/items/${enc(itemId)}/substitutes/apply`, {
      method: "POST",
      body,
    }),
};

/* ---------- Units (RECIPE-001, §2.10) ---------- */

export const unitsApi = {
  list: () => apiRequest<Unit[]>("/units"),
};
