import { delay, http, HttpResponse, type HttpResponseResolver } from "msw";
import type {
  AddMealsRequest,
  ApplySubstituteRequest,
  AuthCredentials,
  CookingLogCreateRequest,
  CookingReviewRequest,
  ImportRecipeRequest,
  RecipeCategory,
  RecipeCreateRequest,
  RecipeSortKey,
  RefreshRequest,
  RevisionRequest,
  ShoppingRangeQuery,
  SideDishRecommendationRequest,
  UpdateMealRequest,
} from "@/lib/api/contracts";
import { API_BASE_URL } from "@/lib/api/client";
import * as auth from "./auth";
import { currentScenario } from "./db";
import * as api from "./service";

const url = (path: string) => `${API_BASE_URL}${path}`;
const LATENCY_MS = process.env.NODE_ENV === "test" ? 0 : 350;

/** Wraps a resolver with scenario switching, latency and MockHttpError → HTTP error mapping. */
function route(resolver: HttpResponseResolver): HttpResponseResolver {
  return async (info) => {
    const scenario = currentScenario();
    await delay(scenario === "slow" ? 2500 : LATENCY_MS);
    if (scenario === "server-error") {
      return HttpResponse.json({ code: "server_error", message: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." }, { status: 500 });
    }
    if (scenario === "unauthorized") {
      return HttpResponse.json({ code: "unauthorized", message: "로그인이 필요합니다." }, { status: 401 });
    }
    try {
      const { method } = info.request;
      const { pathname } = new URL(info.request.url);
      const path = pathname.slice(new URL(API_BASE_URL).pathname.replace(/\/$/, "").length);
      if (!auth.isPublicRoute(method, path)) auth.requireViewer(info.request.headers.get("authorization"));
      return await resolver(info);
    } catch (error) {
      if (error instanceof api.MockHttpError) return HttpResponse.json(error.body, { status: error.status });
      throw error;
    }
  };
}

/** The signed-in account's id, `null` for guests. Routes that need an account already got a 401 from `route`. */
const viewerIdOf = (request: Request): string | null => auth.viewerOf(request.headers.get("authorization"))?.id ?? null;
const requireViewerId = (request: Request): string => auth.requireViewer(request.headers.get("authorization")).id;

async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}

/** `?from=&to=` of the shopping routes; absent params fall back to the server defaults. */
function rangeOf(request: Request): ShoppingRangeQuery {
  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export const handlers = [
  /* Auth (AUTH-002) */
  http.post(url("/auth/signup"), route(async ({ request }) => HttpResponse.json(auth.signup(await body<AuthCredentials>(request)), { status: 201 }))),
  http.post(url("/auth/login"), route(async ({ request }) => HttpResponse.json(auth.login(await body<AuthCredentials>(request))))),
  http.post(url("/auth/refresh"), route(async ({ request }) => HttpResponse.json(auth.refresh((await body<RefreshRequest>(request)).refreshToken)))),
  http.get(url("/auth/me"), route(({ request }) => HttpResponse.json(auth.me(request.headers.get("authorization"))))),
  http.post(url("/auth/logout"), route(() => new HttpResponse(null, { status: 204 }))),

  /* Recipes */
  http.get(
    url("/recipes"),
    route(({ request }) => {
      const query = new URL(request.url).searchParams;
      const number = (name: string) => (query.has(name) ? Number(query.get(name)) : undefined);
      return HttpResponse.json(
        api.listRecipes(viewerIdOf(request), {
          q: query.get("q") ?? undefined,
          category: query.get("category") as RecipeCategory | null,
          mine: query.get("mine") === "true",
          sort: (query.get("sort") ?? undefined) as RecipeSortKey | undefined,
          limit: number("limit"),
          offset: number("offset"),
        }),
      );
    }),
  ),
  /* RECIPE-001: manual input */
  http.post(
    url("/recipes"),
    route(async ({ request }) =>
      HttpResponse.json(api.createRecipe(await body<RecipeCreateRequest>(request), requireViewerId(request)), { status: 201 }),
    ),
  ),
  http.post(
    url("/recipes/import"),
    route(async ({ request }) => {
      const { recipe, restored } = api.importRecipe(await body<ImportRecipeRequest>(request), requireViewerId(request));
      return HttpResponse.json(recipe, { status: restored ? 200 : 202 });
    }),
  ),
  http.get(url("/recipes/:id"), route(({ params, request }) => HttpResponse.json(api.getRecipe(String(params.id), viewerIdOf(request))))),
  http.post(
    url("/recipes/:id/retry"),
    route(({ params, request }) => HttpResponse.json(api.retryRecipe(String(params.id), requireViewerId(request)), { status: 202 })),
  ),
  http.post(
    url("/recipes/:id/revision-requests"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.requestRevision(String(params.id), (await body<RevisionRequest>(request)).comment, requireViewerId(request)), {
        status: 202,
      }),
    ),
  ),
  http.post(
    url("/recipes/:id/confirm"),
    route(({ params, request }) => HttpResponse.json(api.confirmRecipe(String(params.id), requireViewerId(request)))),
  ),
  http.delete(
    url("/recipes/:id"),
    route(({ params, request }) => {
      api.deleteRecipe(String(params.id), requireViewerId(request));
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  /* RECIPE-005: view, like and cook counts */
  http.post(
    url("/recipes/:id/views"),
    route(({ params, request }) => {
      api.recordRecipeView(String(params.id), requireViewerId(request));
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  http.put(
    url("/recipes/:id/like"),
    route(({ params, request }) => HttpResponse.json(api.setRecipeLike(String(params.id), requireViewerId(request), true))),
  ),
  http.delete(
    url("/recipes/:id/like"),
    route(({ params, request }) => HttpResponse.json(api.setRecipeLike(String(params.id), requireViewerId(request), false))),
  ),
  /* RECIPE-007: cooking record without a meal (devsosin/Recipe-Backend#26) */
  http.post(
    url("/recipes/:id/cooking-logs"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.createCookingLog(String(params.id), requireViewerId(request), await body<CookingLogCreateRequest>(request)), {
        status: 201,
      }),
    ),
  ),

  /* MY: own cooking logs and summary (devsosin/Recipe-Backend#26) */
  http.get(
    url("/cooking-logs"),
    route(({ request }) => {
      const params = new URL(request.url).searchParams;
      return HttpResponse.json(
        api.listMyCookingLogs(requireViewerId(request), { limit: Number(params.get("limit") ?? 20), offset: Number(params.get("offset") ?? 0) }),
      );
    }),
  ),
  http.get(url("/me/summary"), route(({ request }) => HttpResponse.json(api.getMySummary(requireViewerId(request))))),

  /* Side dishes */
  http.get(url("/recipes/:id/side-dishes"), route(({ params }) => HttpResponse.json(api.listSideDishes(String(params.id))))),
  http.put(
    url("/recipes/:id/side-dishes/:sideId"),
    route(({ params }) => HttpResponse.json(api.linkSideDish(String(params.id), String(params.sideId)))),
  ),
  http.delete(
    url("/recipes/:id/side-dishes/:sideId"),
    route(({ params }) => {
      api.unlinkSideDish(String(params.id), String(params.sideId));
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  http.post(
    url("/recipes/:id/side-dishes/recommendations"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.recommendSideDishes(String(params.id), (await body<SideDishRecommendationRequest>(request)).limit)),
    ),
  ),

  /* Meal plans (API_SPEC.md §4) */
  http.get(url("/meal-plans/months/:month"), route(({ params }) => HttpResponse.json(api.getMonthPlan(String(params.month))))),
  http.post(
    url("/meal-plans/days/:date/meals"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.addMeals(String(params.date), await body<AddMealsRequest>(request)), { status: 201 }),
    ),
  ),
  http.patch(
    url("/meal-plans/entries/:id"),
    route(async ({ params, request }) => HttpResponse.json(api.updateMeal(String(params.id), await body<UpdateMealRequest>(request)))),
  ),
  http.delete(
    url("/meal-plans/entries/:id"),
    route(({ params }) => {
      api.removeMeal(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  http.post(url("/meal-plans/entries/:id/complete"), route(({ params }) => HttpResponse.json(api.completeMeal(String(params.id))))),
  http.delete(url("/meal-plans/entries/:id/complete"), route(({ params }) => HttpResponse.json(api.uncompleteMeal(String(params.id))))),
  http.get(url("/meals/today"), route(() => HttpResponse.json(api.getTodayMeals()))),
  http.put(
    url("/cooking-logs/:id/review"),
    route(async ({ params, request }) => {
      const { rating, memo } = await body<CookingReviewRequest>(request);
      return HttpResponse.json(api.reviewCookingLog(String(params.id), rating, memo));
    }),
  ),

  /* Shopping list (API_SPEC.md §6): every route takes ?from=&to= */
  http.get(url("/shopping-lists/summary"), route(({ request }) => HttpResponse.json(api.getShoppingSummary(rangeOf(request))))),
  http.get(url("/shopping-lists"), route(({ request }) => HttpResponse.json(api.getShoppingList(rangeOf(request))))),
  http.patch(
    url("/shopping-lists/items/:itemId"),
    route(async ({ params, request }) => {
      const { checked } = await body<{ checked: boolean }>(request);
      return HttpResponse.json(api.setItemChecked(rangeOf(request), decodeURIComponent(String(params.itemId)), !!checked));
    }),
  ),
  http.get(
    url("/shopping-lists/items/:itemId/substitutes"),
    route(({ params, request }) =>
      HttpResponse.json(api.getSubstituteOptions(rangeOf(request), decodeURIComponent(String(params.itemId)))),
    ),
  ),
  http.post(
    url("/shopping-lists/items/:itemId/substitutes/apply"),
    route(async ({ params, request }) =>
      HttpResponse.json(
        api.applySubstitute(rangeOf(request), decodeURIComponent(String(params.itemId)), await body<ApplySubstituteRequest>(request)),
      ),
    ),
  ),

  /* Units (RECIPE-001) */
  http.get(url("/units"), route(() => HttpResponse.json(api.listUnits()))),
];
