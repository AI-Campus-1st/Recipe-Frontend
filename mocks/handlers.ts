import { delay, http, HttpResponse, type HttpResponseResolver } from "msw";
import type {
  ApplySubstituteRequest,
  AuthCredentials,
  CookingReviewRequest,
  GenerateMealPlanRequest,
  ImportRecipeRequest,
  RecipeCreateRequest,
  RefreshRequest,
  RegenerateMealRequest,
  RevisionRequest,
  SetDayMealRequest,
  SideDishRecommendationRequest,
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

async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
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
      const guest = !auth.viewerOf(request.headers.get("authorization"));
      return HttpResponse.json(api.listRecipes(new URL(request.url).searchParams.get("category"), { savedOnly: guest }));
    }),
  ),
  /* RECIPE-001: manual input */
  http.post(
    url("/recipes"),
    route(async ({ request }) => HttpResponse.json(api.createRecipe(await body<RecipeCreateRequest>(request)), { status: 201 })),
  ),
  http.post(
    url("/recipes/import"),
    route(async ({ request }) => {
      const { recipe, restored } = api.importRecipe(await body<ImportRecipeRequest>(request));
      return HttpResponse.json(recipe, { status: restored ? 200 : 202 });
    }),
  ),
  http.get(url("/recipes/:id"), route(({ params, request }) => {
      const guest = !auth.viewerOf(request.headers.get("authorization"));
      return HttpResponse.json(api.getRecipe(String(params.id), { savedOnly: guest }));
    }),),
  http.post(url("/recipes/:id/retry"), route(({ params }) => HttpResponse.json(api.retryRecipe(String(params.id)), { status: 202 }))),
  http.post(
    url("/recipes/:id/revision-requests"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.requestRevision(String(params.id), (await body<RevisionRequest>(request)).comment), { status: 202 }),
    ),
  ),
  http.post(url("/recipes/:id/confirm"), route(({ params }) => HttpResponse.json(api.confirmRecipe(String(params.id))))),
  http.delete(
    url("/recipes/:id"),
    route(({ params }) => {
      api.deleteRecipe(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  ),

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

  /* Meal plans */
  http.get(url("/meal-plans/weeks/:weekStart"), route(({ params }) => HttpResponse.json(api.getWeeklyPlan(String(params.weekStart))))),
  http.get(url("/meal-plans/months/:month"), route(({ params }) => HttpResponse.json(api.getMonthSummary(String(params.month))))),
  http.post(
    url("/meal-plans/generate"),
    route(async ({ request }) => HttpResponse.json(api.generateMealPlan(await body<GenerateMealPlanRequest>(request)))),
  ),
  http.post(
    url("/meal-plans/entries/:id/regenerate"),
    route(async ({ params, request }) =>
      HttpResponse.json(api.regenerateMeal(String(params.id), (await body<RegenerateMealRequest>(request)).comment)),
    ),
  ),
  http.get(url("/meal-plans/entries/:id"), route(({ params }) => HttpResponse.json(api.getMealDetail(String(params.id))))),
  http.post(
    url("/meal-plans/entries/:id/complete"),
    route(({ params }) => HttpResponse.json(api.completeMeal(String(params.id)))),
  ),
  http.get(url("/meals/today"), route(() => HttpResponse.json(api.getTodayMeal()))),
  /* MEAL-001: manual day meal and completion undo */
  http.put(
    url("/meal-plans/days/:date"),
    route(async ({ params, request }) => HttpResponse.json(api.setDayMeal(String(params.date), await body<SetDayMealRequest>(request)))),
  ),
  http.delete(
    url("/meal-plans/days/:date"),
    route(({ params }) => {
      api.clearDayMeal(String(params.date));
      return new HttpResponse(null, { status: 204 });
    }),
  ),
  http.delete(
    url("/meal-plans/entries/:id/complete"),
    route(({ params }) => HttpResponse.json(api.uncompleteMeal(String(params.id)))),
  ),
  http.put(
    url("/cooking-logs/:id/review"),
    route(async ({ params, request }) => {
      const { rating, memo } = await body<CookingReviewRequest>(request);
      return HttpResponse.json(api.reviewCookingLog(String(params.id), rating, memo));
    }),
  ),

  /* Shopping list */
  http.get(url("/shopping-lists/:weekStart"), route(({ params }) => HttpResponse.json(api.getShoppingList(String(params.weekStart))))),
  http.patch(
    url("/shopping-lists/:weekStart/items/:itemId"),
    route(async ({ params, request }) => {
      const { checked } = await body<{ checked: boolean }>(request);
      return HttpResponse.json(api.setItemChecked(String(params.weekStart), decodeURIComponent(String(params.itemId)), !!checked));
    }),
  ),
  http.get(
    url("/shopping-lists/:weekStart/items/:itemId/substitutes"),
    route(({ params }) =>
      HttpResponse.json(api.getSubstituteOptions(String(params.weekStart), decodeURIComponent(String(params.itemId)))),
    ),
  ),
  http.post(
    url("/shopping-lists/:weekStart/items/:itemId/substitutes/apply"),
    route(async ({ params, request }) =>
      HttpResponse.json(
        api.applySubstitute(
          String(params.weekStart),
          decodeURIComponent(String(params.itemId)),
          await body<ApplySubstituteRequest>(request),
        ),
      ),
    ),
  ),

  /* Units (RECIPE-001) */
  http.get(url("/units"), route(() => HttpResponse.json(api.listUnits()))),
];
