import type {
  AddMealsRequest,
  ApiErrorBody,
  ApplySubstituteRequest,
  CompleteMealResponse,
  CookingLogCreateRequest,
  CookingLogSummary,
  ImportRecipeRequest,
  MealDay,
  MealEntry,
  MonthPlan,
  MyCookingLog,
  MySummary,
  Recipe,
  RecipeCreateRequest,
  RecipeLikeResponse,
  RecipeListParams,
  RecipeSortKey,
  RecipeSummary,
  ShoppingItem,
  ShoppingList,
  ShoppingRangeQuery,
  ShoppingSummary,
  SideDishRecommendationResponse,
  SubstituteCandidate,
  SubstituteOptions,
  TodayMealResponse,
  Unit,
  UpdateMealRequest,
} from "@/lib/api/contracts";
import {
  MEAL_SERVINGS_MAX,
  MEAL_SERVINGS_MIN,
  MEALS_PER_DAY_MAX,
  RATING_MAX,
  RATING_MIN,
  RECIPE_CATEGORIES,
  RECIPE_SORT_KEYS,
} from "@/lib/api/contracts";
import { addDays, monthOf, todayISO } from "@/lib/date";
import { scaleQuantity } from "@/services/scaling";
import {
  aggregateShoppingItems,
  baseQuantity,
  checkRecordKey,
  computeCoverage,
  dimensionOf,
  normalizeIngredientName,
  type ShoppingSourceInput,
} from "@/services/shopping";
import { COMMUNITY_ACCOUNT, DEMO_ACCOUNT, ensureIngredient, getDb, linkIngredients, nextId, persist, UNITS, type DbEntry, type DbReaction, type DbRecipe } from "./db";
import { computeRecipeStats, gradePriors, type RecipeTally } from "./grade";
import { EXTRACTION_TEMPLATES, REVISED_INGREDIENTS, SUBSTITUTE_RULES, SUPPORTED_HOSTS } from "./fixtures";

export class MockHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
}

const NO_SEED_STATS = { views: 0, likes: 0, cooks: 0, likedCooked: 0 };
const IMPORT_DURATION_MS = process.env.NODE_ENV === "test" ? 0 : 2500;

/* ---------- Mapping ---------- */

function summary(recipe: DbRecipe | undefined, fallbackId: string): RecipeSummary {
  if (!recipe) return { id: fallbackId, title: "삭제된 레시피", imageUrl: null, cookMinutes: null };
  return { id: recipe.id, title: recipe.title, imageUrl: recipe.imageUrl, cookMinutes: recipe.cookMinutes };
}

/** Includes soft-deleted recipes so past meals and logs keep their references. */
function findRecipe(id: string): DbRecipe | undefined {
  return getDb().recipes.find((r) => r.id === id);
}

function isActive(recipe: DbRecipe | undefined): recipe is DbRecipe {
  return !!recipe && !recipe.isDelete;
}

/** Saved, not deleted, and usable in the user's meals. The mock meal data is single-tenant: only the seeded community account's recipes are left out. */
function isPlannable(recipe: DbRecipe | undefined): recipe is DbRecipe {
  return isActive(recipe) && recipe.status === "saved" && recipe.ownerId !== COMMUNITY_ACCOUNT.id;
}

/** Public = readable by everyone and counted in grades (`API_SPEC.md` §2.0, §12). */
function isPublic(recipe: DbRecipe | undefined): recipe is DbRecipe {
  return isActive(recipe) && recipe.status === "saved";
}

/** Public recipes plus the viewer's own recipes in any status. */
function isVisibleTo(recipe: DbRecipe | undefined, viewerId: string | null): recipe is DbRecipe {
  if (!isActive(recipe)) return false;
  return recipe.status === "saved" || (viewerId !== null && recipe.ownerId === viewerId);
}

/* ---------- Counts and grade (RECIPE-005, `API_SPEC.md` §12) ---------- */

function reactionsOf(recipeId: string): DbReaction[] {
  return getDb().reactions.filter((r) => r.recipeId === recipeId);
}

function tallyOf(recipe: DbRecipe): RecipeTally {
  const reactions = reactionsOf(recipe.id);
  const { views, likes, cooks, likedCooked } = recipe.seedStats;
  return {
    views: views + reactions.filter((r) => r.viewed).length,
    likes: likes + reactions.filter((r) => r.liked).length,
    cooks: cooks + reactions.filter((r) => r.cooked).length,
    likedCooked: likedCooked + reactions.filter((r) => r.liked && r.cooked).length,
  };
}

function currentPriors() {
  return gradePriors(getDb().recipes.filter(isPublic).map(tallyOf));
}

/** The viewer's reaction row; created on first write. */
function reactionFor(recipeId: string, userId: string): DbReaction {
  const db = getDb();
  let reaction = db.reactions.find((r) => r.recipeId === recipeId && r.userId === userId);
  if (!reaction) {
    reaction = { recipeId, userId, viewed: false, liked: false, cooked: false };
    db.reactions.push(reaction);
  }
  return reaction;
}

/** The viewer's own logs of a recipe; meal logs (no `userId`) belong to the demo account. */
function logsForRecipe(recipeId: string, viewerId: string | null): CookingLogSummary[] {
  if (!viewerId) return [];
  return getDb()
    .logs.filter((log) => log.recipeId === recipeId && (log.userId ?? DEMO_ACCOUNT.id) === viewerId)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .map(({ id, mealDate, completedAt, rating, memo }) => ({ id, mealDate, completedAt, rating, memo }));
}

/** `viewerId` decides `isMine`, `me`, the viewer's own `cookingLogs` (any visible recipe) and the owner-only `failureReason`, `uncertainFields`. */
function toRecipe(recipe: DbRecipe, viewerId: string | null, priors = currentPriors()): Recipe {
  const isMine = viewerId !== null && recipe.ownerId === viewerId;
  const reaction = viewerId ? getDb().reactions.find((r) => r.recipeId === recipe.id && r.userId === viewerId) : undefined;
  const owner = getDb().accounts.find((a) => a.id === recipe.ownerId);
  return {
    id: recipe.id,
    sourceUrl: recipe.sourceUrl,
    title: recipe.title,
    imageUrl: recipe.imageUrl,
    status: recipe.status,
    category: recipe.category,
    baseServings: recipe.baseServings,
    cookMinutes: recipe.cookMinutes,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    uncertainFields: isMine ? recipe.uncertainFields : [],
    failureReason: isMine ? recipe.failureReason : null,
    cookingLogs: logsForRecipe(recipe.id, viewerId),
    ownerId: recipe.ownerId,
    ownerUsername: owner?.username ?? null,
    isMine,
    stats: computeRecipeStats(tallyOf(recipe), priors),
    me: viewerId ? { liked: reaction?.liked ?? false, cooked: reaction?.cooked ?? false } : null,
    createdAt: recipe.createdAt,
  };
}

function notFound(what: string): MockHttpError {
  return new MockHttpError(404, { code: "not_found", message: `${what}을(를) 찾을 수 없습니다.` });
}

/* ---------- Recipes (F-01) ---------- */

/** Advance simulated import jobs whose time has come. */
function advanceJobs(now = Date.now()): void {
  const db = getDb();
  let changed = false;
  for (const recipe of db.recipes) {
    if (recipe.status !== "importing" || !recipe.job || recipe.job.readyAt > now) continue;
    if (recipe.job.outcome === "failed") {
      recipe.status = "failed";
      recipe.failureReason = "페이지 본문을 가져오지 못했습니다. 재시도하거나 수정 요청을 남겨 주세요.";
    } else {
      const seed = Number(recipe.id.replace(/\D/g, "")) || 0;
      const template = EXTRACTION_TEMPLATES[(seed + recipe.attempts - 1) % EXTRACTION_TEMPLATES.length];
      const keepTitle = recipe.title;
      if (!recipe.job.revised || recipe.ingredients.length === 0) {
        recipe.title = keepTitle ?? template.title;
        recipe.category = template.category;
        recipe.baseServings = template.baseServings;
        recipe.cookMinutes = template.cookMinutes;
        recipe.steps = template.steps;
        recipe.ingredients = linkIngredients(db, recipe.id, template.ingredients);
        recipe.uncertainFields = template.uncertainFields;
      }
      if (recipe.job.revised) {
        if (recipe.ingredients.length === 0) {
          recipe.ingredients = linkIngredients(db, recipe.id, REVISED_INGREDIENTS, "r");
        }
        recipe.uncertainFields = recipe.uncertainFields.filter((field) => field !== "ingredients");
      }
      recipe.status = "needs_review";
      recipe.failureReason = null;
    }
    recipe.job = null;
    changed = true;
  }
  if (changed) persist();
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function plannedOutcome(url: string, attempts: number): "needs_review" | "failed" {
  const host = hostOf(url);
  if (!host || !SUPPORTED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return "failed";
  if (url.includes("always-fail")) return "failed";
  if (url.includes("fail") && attempts <= 1) return "failed";
  return "needs_review";
}

const MANGAE_RECIPE_URL = /^https?:\/\/(?:www\.|m\.)?10000recipe\.com\/recipe\/(\d+)\/?(?:[?#].*)?$/;
const INSTAGRAM_POST_PATH = /^\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,40})\/?$/;
const TRACKING_PARAM = /^(utm_.+|fbclid|gclid|si)$/;

/**
 * Duplicate key of a recipe source: YouTube video ID, 만개의레시피 recipe ID, Instagram post code, or a normalized URL.
 * Returns null for YouTube/만개의레시피/Instagram URLs that carry no ID (not a recipe page).
 */
export function sourceKey(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www\.|m\.)/, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/")[1];
    return id ? `youtube:${id}` : null;
  }
  if (host === "youtube.com") {
    const id = parsed.pathname === "/watch" ? parsed.searchParams.get("v") : parsed.pathname.match(/^\/shorts\/([^/]+)/)?.[1];
    return id ? `youtube:${id}` : null;
  }
  if (host === "10000recipe.com") {
    const match = url.match(MANGAE_RECIPE_URL);
    return match ? `10000recipe:${match[1]}` : null;
  }
  if (host === "instagram.com") {
    const code = parsed.pathname.match(INSTAGRAM_POST_PATH)?.[1];
    return code ? `instagram:${code}` : null;
  }
  for (const key of [...parsed.searchParams.keys()]) if (TRACKING_PARAM.test(key)) parsed.searchParams.delete(key);
  return `web:${host}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`;
}

const LIST_LIMIT_DEFAULT = 50;
const LIST_LIMIT_MAX = 100;

const searchKey = (value: string) => value.normalize("NFC").toLowerCase().replace(/\s+/g, "");

/** `API_SPEC.md` §2.1 order: grade → score, cooks, likes, views desc; `likes`/`cooks`/`views` → that count desc, then grade order; always `createdAt desc, id` last. */
function compareRecipes(sort: RecipeSortKey): (a: Recipe, b: Recipe) => number {
  const byGrade = (a: Recipe, b: Recipe) =>
    b.stats.score - a.stats.score ||
    b.stats.cookCount - a.stats.cookCount ||
    b.stats.likeCount - a.stats.likeCount ||
    b.stats.viewCount - a.stats.viewCount;
  const count = { likes: "likeCount", cooks: "cookCount", views: "viewCount" } as const;
  const primary =
    sort === "newest"
      ? () => 0
      : sort === "grade"
        ? byGrade
        : (a: Recipe, b: Recipe) => b.stats[count[sort]] - a.stats[count[sort]] || byGrade(a, b);
  return (a, b) => primary(a, b) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
}

/** `GET /recipes`: everyone's saved recipes plus the viewer's own, filtered, sorted and paged like the server. */
export function listRecipes(viewerId: string | null, params: RecipeListParams = {}): Recipe[] {
  const { q, category, mine = false, sort = "grade", limit = LIST_LIMIT_DEFAULT, offset = 0 } = params;
  const fieldErrors: Record<string, string> = {};
  if (category && !(RECIPE_CATEGORIES as readonly string[]).includes(category)) fieldErrors.category = "허용되지 않은 분류입니다.";
  if (!(RECIPE_SORT_KEYS as readonly string[]).includes(sort)) fieldErrors.sort = "허용되지 않은 정렬입니다.";
  if (!Number.isInteger(limit) || limit < 1 || limit > LIST_LIMIT_MAX) fieldErrors.limit = "limit 은 1~100 이어야 합니다.";
  if (!Number.isInteger(offset) || offset < 0) fieldErrors.offset = "offset 은 0 이상이어야 합니다.";
  if (Object.keys(fieldErrors).length > 0) {
    throw new MockHttpError(422, { code: "validation_error", message: "입력값을 확인해 주세요.", fieldErrors });
  }
  if (mine && !viewerId) throw new MockHttpError(401, { code: "unauthorized", message: "로그인이 필요합니다." });

  advanceJobs();
  const key = searchKey(q ?? "");
  const priors = currentPriors();
  return getDb()
    .recipes.filter(
      (recipe) =>
        isVisibleTo(recipe, viewerId) &&
        (!mine || recipe.ownerId === viewerId) &&
        (!category || recipe.category === category) &&
        (!key || (recipe.title !== null && searchKey(recipe.title).includes(key))),
    )
    .map((recipe) => toRecipe(recipe, viewerId, priors))
    .sort(compareRecipes(sort))
    .slice(offset, offset + limit);
}

/** `restored` = a soft-deleted recipe of the same source came back (HTTP 200 instead of 202). */
export function importRecipe({ url, title }: ImportRecipeRequest, viewerId: string): { recipe: Recipe; restored: boolean } {
  const trimmed = url?.trim() ?? "";
  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed);
  } catch {
    parsed = null;
  }
  if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "올바른 URL을 입력해 주세요.",
      fieldErrors: { url: "http 또는 https로 시작하는 URL을 입력해 주세요." },
    });
  }
  const key = sourceKey(trimmed);
  if (!key) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "레시피 페이지 주소를 입력해 주세요.",
      fieldErrors: { url: "유튜브 영상, 만개의레시피 레시피 페이지 또는 인스타그램 릴스 주소를 입력해 주세요." },
    });
  }
  const db = getDb();
  // Duplicates are per owner (API_SPEC.md §2.0).
  const sameSource = db.recipes.filter((r) => r.ownerId === viewerId && r.sourceUrl !== null && sourceKey(r.sourceUrl) === key);
  const active = sameSource.find((r) => !r.isDelete);
  const deleted = sameSource.filter((r) => r.isDelete);
  // Soft-deleted recipes of the same source are restored as they were, without a new import job.
  for (const r of deleted) r.isDelete = false;
  if (deleted.length > 0) persist();
  if (active) {
    throw new MockHttpError(409, {
      code: "duplicate_recipe",
      message: "이미 저장된 레시피입니다.",
      details: { existingRecipe: summary(active, active.id) },
    });
  }
  if (deleted.length > 0) return { recipe: toRecipe(deleted[0], viewerId), restored: true };
  const recipe: DbRecipe = {
    id: nextId("r"),
    ownerId: viewerId,
    seedStats: NO_SEED_STATS,
    sourceUrl: trimmed,
    title: title?.trim() || null,
    imageUrl: null,
    status: "importing",
    category: null,
    baseServings: null,
    cookMinutes: null,
    ingredients: [],
    steps: [],
    uncertainFields: [],
    failureReason: null,
    createdAt: new Date().toISOString(),
    sideDishIds: [],
    isDelete: false,
    job: { readyAt: Date.now() + IMPORT_DURATION_MS, outcome: plannedOutcome(trimmed, 1), revised: false },
    attempts: 1,
  };
  db.recipes.push(recipe);
  persist();
  return { recipe: toRecipe(recipe, viewerId), restored: false };
}

function requireRecipe(id: string): DbRecipe {
  advanceJobs();
  const recipe = findRecipe(id);
  if (!isActive(recipe)) throw notFound("레시피");
  return recipe;
}

/** Readable recipe, else 404 (other users' unsaved recipes look missing). */
function requireVisibleRecipe(id: string, viewerId: string | null): DbRecipe {
  advanceJobs();
  const recipe = findRecipe(id);
  if (!isVisibleTo(recipe, viewerId)) throw notFound("레시피");
  return recipe;
}

/** Changes are the owner's only: someone else's public recipe → 403, anything not readable → 404 (API_SPEC.md §2.0). */
function requireOwnedRecipe(id: string, viewerId: string): DbRecipe {
  const recipe = requireVisibleRecipe(id, viewerId);
  if (recipe.ownerId !== viewerId) {
    throw new MockHttpError(403, { code: "forbidden", message: "내 레시피만 변경할 수 있습니다." });
  }
  return recipe;
}

export function getRecipe(id: string, viewerId: string | null): Recipe {
  return toRecipe(requireVisibleRecipe(id, viewerId), viewerId);
}

export function retryRecipe(id: string, viewerId: string): Recipe {
  const recipe = requireOwnedRecipe(id, viewerId);
  if (recipe.status !== "failed") {
    throw new MockHttpError(409, { code: "conflict", message: "수집 실패 상태에서만 재시도할 수 있습니다." });
  }
  recipe.attempts += 1;
  recipe.status = "importing";
  recipe.job = { readyAt: Date.now() + IMPORT_DURATION_MS, outcome: plannedOutcome(recipe.sourceUrl ?? "", recipe.attempts), revised: false };
  persist();
  return toRecipe(recipe, viewerId);
}

export function requestRevision(id: string, comment: string | undefined, viewerId: string): Recipe {
  const recipe = requireOwnedRecipe(id, viewerId);
  if (recipe.status !== "needs_review" && recipe.status !== "failed") {
    throw new MockHttpError(409, { code: "conflict", message: "확인 필요 또는 수집 실패 상태에서만 수정을 요청할 수 있습니다." });
  }
  // `확인 필요` revisions never re-read the source, so an empty comment leaves nothing to change.
  // `수집 실패` re-analyzes the source and accepts an empty comment (logics/RECIPE_ANALYSIS.md §9).
  if (recipe.status === "needs_review" && !comment?.trim()) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "수정할 내용을 입력해 주세요.",
      fieldErrors: { comment: "수정할 내용을 입력해 주세요." },
    });
  }
  recipe.attempts += 1;
  recipe.status = "importing";
  recipe.job = { readyAt: Date.now() + IMPORT_DURATION_MS, outcome: "needs_review", revised: true };
  persist();
  return toRecipe(recipe, viewerId);
}

export function confirmRecipe(id: string, viewerId: string): Recipe {
  const recipe = requireOwnedRecipe(id, viewerId);
  if (recipe.status !== "needs_review") {
    throw new MockHttpError(409, { code: "conflict", message: "확인 필요 상태의 레시피만 확인 처리할 수 있습니다." });
  }
  const fieldErrors: Record<string, string> = {};
  if (recipe.ingredients.length === 0) fieldErrors.ingredients = "재료가 입력되어 있어야 합니다.";
  if (!recipe.title) fieldErrors.title = "레시피명이 필요합니다.";
  if (Object.keys(fieldErrors).length > 0) {
    throw new MockHttpError(422, { code: "validation_error", message: "필수 항목이 누락되었습니다.", fieldErrors });
  }
  recipe.status = "saved";
  recipe.uncertainFields = [];
  persist();
  return toRecipe(recipe, viewerId);
}

export function deleteRecipe(id: string, viewerId: string): void {
  const recipe = requireOwnedRecipe(id, viewerId);
  const db = getDb();
  const today = todayISO();
  const inUse = db.entries.some(
    (entry) => entry.date >= today && entry.recipeId === recipe.id,
  );
  if (inUse) {
    throw new MockHttpError(409, { code: "conflict", message: "예정된 식단에 사용 중인 레시피는 삭제할 수 없습니다." });
  }
  // Soft delete: past meals, logs and substitutions keep pointing at the recipe.
  recipe.isDelete = true;
  recipe.sideDishIds = [];
  for (const other of db.recipes) other.sideDishIds = other.sideDishIds.filter((sid) => sid !== recipe.id);
  persist();
}

/* ---------- View, like and cook (RECIPE-005, API_SPEC.md §12) ---------- */

const OWN_RECIPE_LIKE_MESSAGE = "내 레시피는 추천할 수 없습니다.";

/** `POST /recipes/{id}/views`: the account's first view counts; the owner's views are not counted. Always 204. */
export function recordRecipeView(id: string, viewerId: string): void {
  const recipe = requireVisibleRecipe(id, viewerId);
  if (!isPublic(recipe)) throw notFound("레시피");
  if (recipe.ownerId === viewerId) return;
  reactionFor(id, viewerId).viewed = true;
  persist();
}

/** `PUT|DELETE /recipes/{id}/like`: idempotent. Recommending also records the view, so likes never exceed views. */
export function setRecipeLike(id: string, viewerId: string, liked: boolean): RecipeLikeResponse {
  const recipe = requireVisibleRecipe(id, viewerId);
  if (!isPublic(recipe)) throw notFound("레시피");
  if (liked && recipe.ownerId === viewerId) throw new MockHttpError(403, { code: "forbidden", message: OWN_RECIPE_LIKE_MESSAGE });
  const reaction = reactionFor(id, viewerId);
  reaction.liked = liked;
  if (liked) reaction.viewed = true;
  persist();
  return { liked, likeCount: tallyOf(recipe).likes };
}

/**
 * `POST /recipes/{id}/cooking-logs` → 201: a record without a meal (RECIPE-007). Any recipe the viewer can see, the owner's own
 * included. Same-day duplicates are allowed; the first record of an account sets the once-per-account cook mark.
 * 422 `fieldErrors`: `cookedOn` (future or not a date), `rating` (outside 1–5), `memo` (without a rating).
 */
export function createCookingLog(id: string, viewerId: string, { cookedOn, rating, memo }: CookingLogCreateRequest = {}): CookingLogSummary {
  requireVisibleRecipe(id, viewerId);
  const today = todayISO();
  const fieldErrors: Record<string, string> = {};
  if (cookedOn !== undefined && cookedOn !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cookedOn) || Number.isNaN(Date.parse(cookedOn))) fieldErrors.cookedOn = "날짜 형식이 올바르지 않습니다.";
    else if (cookedOn > today) fieldErrors.cookedOn = "오늘 이후 날짜는 선택할 수 없어요.";
  }
  const hasRating = rating !== undefined && rating !== null;
  if (hasRating && (!Number.isInteger(rating) || rating < RATING_MIN || rating > RATING_MAX)) {
    fieldErrors.rating = `별점은 ${RATING_MIN}~${RATING_MAX}점 중에서 선택해 주세요.`;
  }
  const text = memo?.trim() ?? "";
  if (text && !hasRating) fieldErrors.memo = "메모는 별점과 함께 남길 수 있어요.";
  if (Object.keys(fieldErrors).length > 0) {
    throw new MockHttpError(422, { code: "validation_error", message: "입력값을 확인해 주세요.", fieldErrors });
  }
  const mealDate = cookedOn || today;
  const completedAt = mealDate === today ? new Date().toISOString() : new Date(`${mealDate}T12:00:00`).toISOString();
  const log = { id: nextId("log"), entryId: null, userId: viewerId, recipeId: id, mealDate, completedAt, rating: hasRating ? rating : null, memo: text || null };
  getDb().logs.push(log);
  reactionFor(id, viewerId).cooked = true;
  persist();
  return { id: log.id, mealDate, completedAt, rating: log.rating, memo: log.memo };
}

/**
 * `GET /cooking-logs`: the viewer's logs (meal completions and meal-less records), meal_date desc then completed_at desc.
 * Logs of deleted recipes are left out; same-day logs of one recipe stay separate rows. An empty page is the end.
 */
export function listMyCookingLogs(viewerId: string, { limit = 20, offset = 0 }: { limit?: number; offset?: number } = {}): MyCookingLog[] {
  const db = getDb();
  const priors = currentPriors();
  return db.logs
    .filter((log) => (log.userId ?? DEMO_ACCOUNT.id) === viewerId)
    .flatMap((log) => {
      const recipe = db.recipes.find((r) => r.id === log.recipeId);
      return recipe && !recipe.isDelete ? [{ log, recipe }] : [];
    })
    .sort((a, b) => b.log.mealDate.localeCompare(a.log.mealDate) || b.log.completedAt.localeCompare(a.log.completedAt))
    .slice(offset, offset + limit)
    .map(({ log, recipe }) => ({
      id: log.id,
      mealDate: log.mealDate,
      completedAt: log.completedAt,
      rating: log.rating,
      memo: log.memo,
      recipe: {
        id: recipe.id,
        title: recipe.title,
        imageUrl: recipe.imageUrl,
        cookMinutes: recipe.cookMinutes,
        grade: toRecipe(recipe, viewerId, priors).stats.grade,
      },
    }));
}

/** `GET /me/summary`: own saved recipes, own cooking logs, likes on the viewer's recipes. */
export function getMySummary(viewerId: string): MySummary {
  const db = getDb();
  const priors = currentPriors();
  const own = db.recipes.filter((r) => r.ownerId === viewerId && !r.isDelete);
  return {
    recipeCount: own.filter((r) => r.status === "saved").length,
    cookingLogCount: listMyCookingLogs(viewerId, { limit: Number.MAX_SAFE_INTEGER }).length,
    receivedLikeCount: own.reduce((sum, r) => sum + toRecipe(r, viewerId, priors).stats.likeCount, 0),
  };
}

/* ---------- Side dishes (F-04) ---------- */

export function listSideDishes(recipeId: string): RecipeSummary[] {
  const recipe = requireRecipe(recipeId);
  return recipe.sideDishIds
    .map(findRecipe)
    .filter(isActive)
    .map((side) => summary(side, side.id));
}

/** Idempotent. Only changes this pair; existing meal plans keep their sides. */
export function linkSideDish(recipeId: string, sideRecipeId: string): RecipeSummary[] {
  const recipe = requireRecipe(recipeId);
  const side = findRecipe(sideRecipeId);
  if (!isActive(side)) throw notFound("곁들임 레시피");
  if (side.id === recipe.id || side.status !== "saved") {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: side.id === recipe.id ? "자기 자신은 곁들임으로 연결할 수 없습니다." : "저장된 레시피만 곁들임으로 연결할 수 있습니다.",
    });
  }
  if (!recipe.sideDishIds.includes(side.id)) {
    recipe.sideDishIds.push(side.id);
    persist();
  }
  return listSideDishes(recipeId);
}

/** Idempotent: unlinking a pair that is not linked still succeeds. */
export function unlinkSideDish(recipeId: string, sideRecipeId: string): void {
  const recipe = requireRecipe(recipeId);
  recipe.sideDishIds = recipe.sideDishIds.filter((id) => id !== sideRecipeId);
  persist();
}

/** Mock "AI": saved side/soup recipes, the ones the user linked before first. Nothing is stored. */
export function recommendSideDishes(recipeId: string, limit = 3): SideDishRecommendationResponse {
  if (!Number.isInteger(limit) || limit < 1 || limit > 5) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "추천 개수는 1~5 사이여야 합니다.",
      fieldErrors: { limit: "1~5 사이로 입력해 주세요." },
    });
  }
  const recipe = requireRecipe(recipeId);
  const linked = (id: string) => recipe.sideDishIds.includes(id);
  const candidates = getDb()
    .recipes.filter((r) => r.id !== recipe.id && isPlannable(r) && (r.category === "side" || r.category === "soup" || r.category === "sauce"))
    .sort((a, b) => Number(linked(b.id)) - Number(linked(a.id)))
    .slice(0, limit)
    .map((side) => ({
      recipe: summary(side, side.id),
      reason: linked(side.id)
        ? "이전에 연결한 곁들임이에요."
        : side.category === "soup"
          ? "주 요리와 함께 먹기 좋은 국물 요리예요."
          : side.category === "sauce"
            ? "주 요리에 곁들이기 좋은 소스예요."
          : "주 요리와 곁들이기 좋은 반찬이에요.",
      alreadyLinked: linked(side.id),
    }));
  return { recipeId: recipe.id, candidates };
}

/* ---------- Meal plans (API_SPEC.md §4: month calendar, one row per date and recipe) ---------- */

const PAST_MESSAGE = "지난 날짜의 식단은 바꿀 수 없어요.";
const COMPLETED_MESSAGE = "완료한 식단은 바꿀 수 없어요. 완료를 취소한 뒤 바꿔 주세요.";
const DUPLICATE_MESSAGE = "이미 그 날짜에 있는 레시피예요.";

const conflict = (message: string) => new MockHttpError(409, { code: "conflict", message });
const invalid = (message: string, fieldErrors?: Record<string, string>) =>
  new MockHttpError(422, { code: "validation_error", message, ...(fieldErrors ? { fieldErrors } : {}) });

const isIsoDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isServings = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= MEAL_SERVINGS_MIN && value <= MEAL_SERVINGS_MAX;
const SERVINGS_MESSAGE = `인분은 ${MEAL_SERVINGS_MIN}~${MEAL_SERVINGS_MAX} 사이의 정수여야 합니다.`;

function toEntry(entry: DbEntry): MealEntry {
  const recipe = findRecipe(entry.recipeId);
  return {
    id: entry.id,
    date: entry.date,
    recipe: {
      ...summary(recipe, entry.recipeId),
      grade: recipe ? toRecipe(recipe, DEMO_ACCOUNT.id).stats.grade : null,
      category: recipe?.category ?? null,
    },
    servings: entry.servings,
    completedAt: entry.completedAt,
    cookingLogId: entry.cookingLogId,
  };
}

const byPosition = (a: DbEntry, b: DbEntry) => a.position - b.position;

function entriesOn(date: string): DbEntry[] {
  return getDb().entries.filter((e) => e.date === date).sort(byPosition);
}

function requireEntry(entryId: string): DbEntry {
  const entry = getDb().entries.find((e) => e.id === entryId);
  if (!entry) throw notFound("식단");
  return entry;
}

function assertEditable(entry: DbEntry): void {
  if (entry.date < todayISO()) throw conflict(PAST_MESSAGE);
  if (entry.completedAt) throw conflict(COMPLETED_MESSAGE);
}

/** `GET /meal-plans/months/{month}`: only the dates with meals, ascending. */
export function getMonthPlan(month: string): MonthPlan {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw invalid("월 형식이 올바르지 않습니다.", { month: "YYYY-MM 형식이어야 합니다." });
  const dates = [...new Set(getDb().entries.filter((e) => e.date.startsWith(`${month}-`)).map((e) => e.date))].sort();
  return { month, days: dates.map((date) => ({ date, meals: entriesOn(date).map(toEntry) })) };
}

/** `POST /meal-plans/days/{date}/meals`: all or nothing. */
export function addMeals(date: string, request: Partial<AddMealsRequest>): MealDay {
  if (!isIsoDate(date)) throw invalid("날짜 형식이 올바르지 않습니다.", { date: "YYYY-MM-DD 형식이어야 합니다." });
  const meals = request.meals;
  if (!Array.isArray(meals) || meals.length < 1 || meals.length > MEALS_PER_DAY_MAX) {
    throw invalid(`레시피는 1~${MEALS_PER_DAY_MAX}개를 보내 주세요.`, { meals: `레시피는 1~${MEALS_PER_DAY_MAX}개여야 합니다.` });
  }
  // The real API reports a bad servings value on `servings` (checked against Recipe-Backend PR #29), not on `meals`.
  if (meals.some((meal) => !isServings(meal?.servings))) throw invalid(SERVINGS_MESSAGE, { servings: SERVINGS_MESSAGE });
  if (date < todayISO()) throw conflict(PAST_MESSAGE);
  const ids = meals.map((meal) => meal.recipeId);
  if (new Set(ids).size !== ids.length) throw invalid("같은 레시피를 한 번에 두 번 담을 수 없습니다.", { meals: "같은 레시피가 중복됐습니다." });
  if (ids.some((id) => !isPlannable(findRecipe(id)))) {
    throw invalid("저장된 내 레시피만 담을 수 있습니다.", { meals: "저장된 내 레시피만 담을 수 있습니다." });
  }
  const existing = entriesOn(date);
  if (existing.some((entry) => ids.includes(entry.recipeId))) throw conflict(DUPLICATE_MESSAGE);
  if (existing.length + meals.length > MEALS_PER_DAY_MAX) {
    throw invalid(`하루에는 레시피를 ${MEALS_PER_DAY_MAX}개까지 담을 수 있습니다.`, { meals: `하루 최대 ${MEALS_PER_DAY_MAX}개입니다.` });
  }
  const db = getDb();
  let position = existing.reduce((max, entry) => Math.max(max, entry.position), -1);
  for (const meal of meals) {
    position += 1;
    db.entries.push({ id: nextId("m"), date, recipeId: meal.recipeId, servings: meal.servings, position, completedAt: null, cookingLogId: null });
  }
  persist();
  return { date, meals: entriesOn(date).map(toEntry) };
}

/** `PATCH /meal-plans/entries/{id}`: servings and/or a new date; the entry keeps its id, so checks, substitutes and logs follow. */
export function updateMeal(entryId: string, request: Partial<UpdateMealRequest>): MealEntry {
  const entry = requireEntry(entryId);
  const { servings, date } = request;
  if (servings === undefined && date === undefined) throw invalid("인분이나 날짜 중 하나는 보내 주세요.");
  if (servings !== undefined && !isServings(servings)) throw invalid(SERVINGS_MESSAGE, { servings: SERVINGS_MESSAGE });
  if (date !== undefined && !isIsoDate(date)) throw invalid("날짜 형식이 올바르지 않습니다.", { date: "YYYY-MM-DD 형식이어야 합니다." });
  assertEditable(entry);
  const moving = date !== undefined && date !== entry.date;
  if (moving) {
    if (date < todayISO()) throw invalid("지난 날짜로는 옮길 수 없습니다.", { date: "오늘 이후 날짜를 골라 주세요." });
    const target = entriesOn(date);
    if (target.some((other) => other.recipeId === entry.recipeId)) throw conflict(DUPLICATE_MESSAGE);
    if (target.length >= MEALS_PER_DAY_MAX) {
      throw invalid(`그 날짜에는 레시피를 ${MEALS_PER_DAY_MAX}개까지 담을 수 있습니다.`, { date: `하루 최대 ${MEALS_PER_DAY_MAX}개입니다.` });
    }
    entry.date = date;
    entry.position = target.reduce((max, other) => Math.max(max, other.position), -1) + 1;
  }
  if (servings !== undefined) entry.servings = servings;
  persist();
  return toEntry(entry);
}

/** `DELETE /meal-plans/entries/{id}`: the entry's substitutes and shopping checks go with it. */
export function removeMeal(entryId: string): void {
  const entry = requireEntry(entryId);
  assertEditable(entry);
  const db = getDb();
  db.entries = db.entries.filter((e) => e.id !== entry.id);
  db.substitutions = db.substitutions.filter((s) => s.entryId !== entry.id);
  db.checks = db.checks.filter((c) => c.entryId !== entry.id);
  persist();
}

/** `DELETE /meal-plans/entries/{id}/complete`: idempotent; deletes the entry's current log (rating and memo too). Past days: 409. */
export function uncompleteMeal(entryId: string): MealEntry {
  const db = getDb();
  const entry = requireEntry(entryId);
  if (entry.date < todayISO()) throw conflict(PAST_MESSAGE);
  if (entry.completedAt) {
    const completedAt = entry.completedAt;
    db.logs = db.logs.filter((log) => !(log.entryId === entry.id && log.completedAt === completedAt));
    entry.completedAt = null;
    entry.cookingLogId = null;
    persist();
  }
  return toEntry(entry);
}

/** Current completion log of an entry; logs from before an undo keep an older completedAt. */
function currentLogId(entry: DbEntry): string | null {
  if (!entry.completedAt) return null;
  return getDb().logs.find((l) => l.entryId === entry.id && l.completedAt === entry.completedAt)?.id ?? null;
}

/**
 * `POST /meal-plans/entries/{id}/complete`: completing = recording, per entry. Idempotent: a second call returns the first
 * completion and never creates a second log. Past days can be completed late; the account's cook mark is set once.
 */
export function completeMeal(entryId: string): CompleteMealResponse {
  const db = getDb();
  const entry = requireEntry(entryId);
  if (!entry.completedAt) {
    const completedAt = new Date().toISOString();
    db.logs.push({ id: nextId("log"), entryId, recipeId: entry.recipeId, mealDate: entry.date, completedAt, rating: null, memo: null });
    entry.completedAt = completedAt;
    entry.cookingLogId = currentLogId(entry);
    reactionFor(entry.recipeId, DEMO_ACCOUNT.id).cooked = true;
    persist();
  }
  return { entry: toEntry(entry) };
}

/** `GET /meals/today` */
export function getTodayMeals(): TodayMealResponse {
  const date = todayISO();
  return { date, meals: entriesOn(date).map(toEntry), hasSavedRecipes: getDb().recipes.some(isPlannable) };
}

/** `PUT /cooking-logs/{id}/review`: rating is required (integer 1–5); memo is optional. */
export function reviewCookingLog(logId: string, rating: number | null | undefined, memo: string | null | undefined): CookingLogSummary {
  const log = getDb().logs.find((l) => l.id === logId);
  if (!log) throw notFound("요리 기록");
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < RATING_MIN || rating > RATING_MAX) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "별점을 선택해 주세요.",
      fieldErrors: { rating: `별점은 ${RATING_MIN}~${RATING_MAX}점 중에서 선택해 주세요.` },
    });
  }
  log.rating = rating;
  log.memo = memo?.trim() ? memo.trim() : null;
  persist();
  return { id: log.id, mealDate: log.mealDate, completedAt: log.completedAt, rating: log.rating, memo: log.memo };
}

/* ---------- Shopping list (API_SPEC.md §6: date range, check coverage) ---------- */

interface Range {
  from: string;
  to: string;
}

/** Range rules of §6: `from` defaults to today, `to` to from+6, `to=next-meal` ends at the nearest uncompleted meal day; at most 62 days. */
function resolveRange({ from, to }: ShoppingRangeQuery = {}): Range {
  if (from !== undefined && !isIsoDate(from)) throw invalid("날짜 형식이 올바르지 않습니다.", { from: "YYYY-MM-DD 형식이어야 합니다." });
  const start = from ?? todayISO();
  let end: string;
  if (to === "next-meal") {
    end =
      getDb()
        .entries.filter((e) => !e.completedAt && e.date >= start)
        .map((e) => e.date)
        .sort()[0] ?? start;
  } else if (to === undefined) {
    end = addDays(start, 6);
  } else if (!isIsoDate(to)) {
    throw invalid("날짜 형식이 올바르지 않습니다.", { to: "YYYY-MM-DD 형식이어야 합니다." });
  } else {
    end = to;
  }
  if (end < start) throw invalid("끝 날짜가 시작 날짜보다 빠릅니다.", { to: "시작 날짜 이후여야 합니다." });
  if (addDays(start, 61) < end) throw invalid("범위는 최대 62일입니다.", { to: "범위는 최대 62일입니다." });
  return { from: start, to: end };
}

/** Uncompleted meals in the range, in date and day order. */
function mealsInRange({ from, to }: Range): DbEntry[] {
  return getDb()
    .entries.filter((e) => !e.completedAt && e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || byPosition(a, b));
}

function shoppingInputs(range: Range): ShoppingSourceInput[] {
  const db = getDb();
  const inputs: ShoppingSourceInput[] = [];
  for (const entry of mealsInRange(range)) {
    const recipe = findRecipe(entry.recipeId);
    if (!recipe) continue;
    for (const ingredient of recipe.ingredients) {
      const sub = db.substitutions.find((s) => s.entryId === entry.id && s.ingredientId === ingredient.id);
      inputs.push({
        targetIngredientId: sub ? sub.substituteIngredientId : ingredient.ingredientId,
        targetName: sub ? sub.name : ingredient.name,
        entryId: entry.id,
        date: entry.date,
        recipeId: entry.recipeId,
        recipeTitle: recipe.title,
        originalName: ingredient.name,
        quantity: scaleQuantity(sub ? sub.baseQuantity : ingredient.quantity, recipe.baseServings, entry.servings),
        unit: sub ? sub.unit : ingredient.unit,
      });
    }
  }
  return inputs;
}

function isSubstituted(entryId: string, originalName: string): boolean {
  return getDb().substitutions.some((s) => s.entryId === entryId && s.originalName === originalName);
}

function checkRecords(): Map<string, number> {
  return new Map(getDb().checks.map((c) => [checkRecordKey(c.entryId, c.itemId, c.dimension), c.quantity]));
}

function buildShoppingList(range: Range): ShoppingList {
  const records = checkRecords();
  const meals = mealsInRange(range);
  const items: ShoppingItem[] = aggregateShoppingItems(shoppingInputs(range)).map((item) => {
    const coverage = computeCoverage(item.sources, records, item.id, item.amounts);
    return {
      id: item.id,
      name: item.name,
      status: coverage.status,
      checked: coverage.status === "checked",
      amounts: item.amounts,
      covered: coverage.covered,
      shortfall: coverage.shortfall,
      returnedSources: coverage.returnedSources,
      sources: item.sources,
      substituteFor: item.sources
        .filter((s) => isSubstituted(s.entryId, s.originalName) && item.name !== s.originalName)
        .map(({ entryId, date, recipeId, recipeTitle, originalName }) => ({ entryId, date, recipeId, recipeTitle, originalName })),
      hasSubstituteCandidates: item.sources.some(
        (s) => !isSubstituted(s.entryId, s.originalName) && !!SUBSTITUTE_RULES[normalizeIngredientName(s.originalName)],
      ),
    };
  });
  return {
    ...range,
    mealCount: meals.length,
    meals: meals.map((entry) => ({
      entryId: entry.id,
      date: entry.date,
      recipeId: entry.recipeId,
      recipeTitle: findRecipe(entry.recipeId)?.title ?? null,
      servings: entry.servings,
    })),
    items,
    neededCount: items.filter((item) => item.status !== "checked").length,
    checkedCount: items.filter((item) => item.status === "checked").length,
    returnedCount: items.filter((item) => item.status === "returned").length,
  };
}

export function getShoppingList(query?: ShoppingRangeQuery): ShoppingList {
  return buildShoppingList(resolveRange(query));
}

/** `GET /shopping-lists/summary`: same numbers as the list, for the badges. */
export function getShoppingSummary(query?: ShoppingRangeQuery): ShoppingSummary {
  const list = buildShoppingList(resolveRange(query));
  return { from: list.from, to: list.to, neededCount: list.neededCount, mealCount: list.mealCount };
}

/**
 * `PATCH /shopping-lists/items/{id}`: `true` records what each meal of the item needs right now (a larger earlier record stays);
 * `false` deletes the records of the meals in the range only.
 */
export function setItemChecked(query: ShoppingRangeQuery | undefined, itemId: string, value: boolean): ShoppingList {
  const range = resolveRange(query);
  const item = buildShoppingList(range).items.find((i) => i.id === itemId);
  if (!item) throw notFound("장보기 항목");
  const db = getDb();
  for (const source of item.sources) {
    const dimension = dimensionOf(source.quantity, source.unit);
    const existing = db.checks.find((c) => c.entryId === source.entryId && c.itemId === itemId && c.dimension === dimension);
    if (value) {
      const need = source.quantity === null ? 0 : baseQuantity(source.quantity, source.unit);
      if (existing) existing.quantity = Math.max(existing.quantity, need);
      else db.checks.push({ entryId: source.entryId, itemId, dimension, quantity: need });
    } else if (existing) {
      db.checks = db.checks.filter((c) => c !== existing);
    }
  }
  persist();
  return buildShoppingList(range);
}

function candidateId(name: string, index: number): string {
  return `${normalizeIngredientName(name)}-${index}`;
}

export function getSubstituteOptions(query: ShoppingRangeQuery | undefined, itemId: string): SubstituteOptions {
  const item = aggregateShoppingItems(shoppingInputs(resolveRange(query))).find((i) => i.id === itemId);
  if (!item) throw notFound("장보기 항목");
  const targets = item.sources
    .filter((source) => !isSubstituted(source.entryId, source.originalName))
    .map((source) => {
      const rules = SUBSTITUTE_RULES[normalizeIngredientName(source.originalName)] ?? [];
      const candidates: SubstituteCandidate[] = rules.slice(0, 2).map((rule, index) => ({
        id: candidateId(rule.name, index),
        name: rule.name,
        ratio: rule.ratioLabel,
        quantity: rule.factor !== null && source.quantity !== null ? Math.round(source.quantity * rule.factor * 100) / 100 : null,
        unit: rule.unit ?? source.unit,
        tasteDifference: rule.tasteDifference,
        cookingChange: rule.cookingChange,
        caution: rule.caution,
        uncertain: rule.factor === null || source.quantity === null,
      }));
      return {
        entryId: source.entryId,
        date: source.date,
        recipeId: source.recipeId,
        recipeTitle: source.recipeTitle,
        originalName: source.originalName,
        candidates,
      };
    })
    .filter((target) => target.candidates.length > 0);
  return { itemId: item.id, itemName: item.name, targets };
}

/** Applies a substitute to one meal's ingredient only; that meal's record of the original ingredient is deleted, the substitute starts unchecked. */
export function applySubstitute(query: ShoppingRangeQuery | undefined, itemId: string, request: ApplySubstituteRequest): ShoppingList {
  const range = resolveRange(query);
  const item = aggregateShoppingItems(shoppingInputs(range)).find((i) => i.id === itemId);
  if (!item) throw notFound("장보기 항목");
  const entry = getDb().entries.find((e) => e.id === request.entryId);
  const source = item.sources.find((s) => s.entryId === request.entryId);
  if (!source) {
    if (entry?.completedAt) throw conflict("완료된 식단에는 대체를 적용할 수 없어요.");
    throw notFound("식단 항목");
  }
  if (request.recipeId !== undefined && request.recipeId !== source.recipeId) throw notFound("식단 항목");
  if (isSubstituted(source.entryId, source.originalName)) throw conflict("이미 대체가 적용된 재료입니다.");
  const options = getSubstituteOptions(query, itemId);
  const candidate = options.targets.find((t) => t.entryId === request.entryId)?.candidates.find((c) => c.id === request.candidateId);
  if (!candidate) throw notFound("대체 후보");
  if (candidate.uncertain && !request.confirmedUncertain) {
    throw new MockHttpError(422, {
      code: "validation_error",
      message: "필요량이 확인되지 않은 대체 재료입니다. 확인 후 다시 적용해 주세요.",
      fieldErrors: { confirmedUncertain: "필요량 확인이 필요합니다." },
    });
  }
  const db = getDb();
  const recipe = findRecipe(source.recipeId);
  const ingredient = recipe?.ingredients.find((i) => i.name === source.originalName);
  if (!recipe || !ingredient) throw notFound("레시피 재료");
  const rule = (SUBSTITUTE_RULES[normalizeIngredientName(ingredient.name)] ?? []).find((r) => r.name === candidate.name);
  db.substitutions.push({
    entryId: source.entryId,
    recipeId: recipe.id,
    ingredientId: ingredient.id,
    substituteIngredientId: ensureIngredient(db, candidate.name),
    originalName: ingredient.name,
    name: candidate.name,
    baseQuantity: rule?.factor != null && ingredient.quantity !== null ? Math.round(ingredient.quantity * rule.factor * 100) / 100 : null,
    unit: rule?.unit ?? ingredient.unit,
    cookingNote: candidate.cookingChange,
  });
  db.checks = db.checks.filter((c) => !(c.entryId === source.entryId && c.itemId === itemId));
  persist();
  return buildShoppingList(range);
}

export function currentMonth(): string {
  return monthOf(todayISO());
}

/* ---------- Manual recipe input & units (RECIPE-001, §2.8, §2.10) ---------- */

export function listUnits(): Unit[] {
  return UNITS;
}

/** Leading number of a raw amount: `2`, `1.5`, `1/2`, `1 1/2`; a range `2~3` takes the larger value. */
function parseLeadingNumber(text: string): { value: number; rest: string } | null {
  const range = text.match(/^(\d+(?:\.\d+)?)\s*[~-]\s*(\d+(?:\.\d+)?)/);
  if (range) return { value: Math.max(Number(range[1]), Number(range[2])), rest: text.slice(range[0].length) };
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)/);
  if (mixed) return { value: Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]), rest: text.slice(mixed[0].length) };
  const fraction = text.match(/^(\d+)\/(\d+)/);
  if (fraction) return { value: Number(fraction[1]) / Number(fraction[2]), rest: text.slice(fraction[0].length) };
  const plain = text.match(/^\d+(?:\.\d+)?/);
  if (plain) return { value: Number(plain[0]), rest: text.slice(plain[0].length) };
  return null;
}

/** Simplified `UNIT_CONVERSION.md` parsing: number + unit label; unmeasured labels have no quantity. */
export function parseRawAmount(raw: string | undefined): { quantity: number | null; unit: string | null; parsed: boolean } {
  const text = raw?.trim() ?? "";
  if (!text) return { quantity: null, unit: null, parsed: true };
  const unmeasured = UNITS.find((unit) => unit.dimension === "unmeasured" && unit.label === text);
  if (unmeasured) return { quantity: null, unit: unmeasured.label, parsed: true };
  const number = parseLeadingNumber(text);
  if (!number) return { quantity: null, unit: null, parsed: false };
  const rest = number.rest.trim();
  if (!rest) return { quantity: number.value, unit: null, parsed: true };
  const unit = UNITS.find((u) => u.label === rest || u.code.toLowerCase() === rest.toLowerCase());
  return unit ? { quantity: number.value, unit: unit.label, parsed: true } : { quantity: null, unit: null, parsed: false };
}

function isHttpUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** `POST /recipes`: saved right away, no review step. */
export function createRecipe(body: Partial<RecipeCreateRequest>, viewerId: string): Recipe {
  const fieldErrors: Record<string, string> = {};
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) fieldErrors.title = "레시피명을 입력해 주세요.";
  const ingredients = (Array.isArray(body.ingredients) ? body.ingredients : []).filter((i) => i?.name?.trim());
  if (ingredients.length === 0) fieldErrors.ingredients = "재료를 1개 이상 입력해 주세요.";
  if (body.category != null && !(RECIPE_CATEGORIES as readonly string[]).includes(body.category)) {
    fieldErrors.category = "허용되지 않은 분류입니다.";
  }
  const sourceUrl = body.sourceUrl?.trim() || null;
  if (sourceUrl && !isHttpUrl(sourceUrl)) fieldErrors.sourceUrl = "http 또는 https로 시작하는 URL을 입력해 주세요.";
  const imageUrl = body.imageUrl?.trim() || null;
  if (imageUrl && !isHttpUrl(imageUrl)) fieldErrors.imageUrl = "http 또는 https로 시작하는 URL을 입력해 주세요.";
  if (Object.keys(fieldErrors).length > 0) {
    throw new MockHttpError(422, { code: "validation_error", message: "입력값을 확인해 주세요.", fieldErrors });
  }

  const db = getDb();
  const id = nextId("r");
  const parsed = ingredients.map((ingredient) => ({ name: ingredient.name.trim(), ...parseRawAmount(ingredient.amount) }));
  const uncertainFields: string[] = [];
  if (body.baseServings == null) uncertainFields.push("baseServings");
  if (body.cookMinutes == null) uncertainFields.push("cookMinutes");
  if (parsed.some((p) => !p.parsed)) uncertainFields.push("ingredients");
  const recipe: DbRecipe = {
    id,
    ownerId: viewerId,
    seedStats: NO_SEED_STATS,
    sourceUrl,
    title,
    imageUrl,
    status: "saved",
    category: body.category ?? null,
    baseServings: body.baseServings ?? null,
    cookMinutes: body.cookMinutes ?? null,
    ingredients: linkIngredients(
      db,
      id,
      parsed.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
    ),
    steps: (body.steps ?? []).map((step) => step.trim()).filter(Boolean),
    uncertainFields,
    failureReason: null,
    createdAt: new Date().toISOString(),
    sideDishIds: [],
    isDelete: false,
    job: null,
    attempts: 0,
  };
  db.recipes.push(recipe);
  persist();
  return toRecipe(recipe, viewerId);
}
