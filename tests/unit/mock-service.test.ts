import { beforeEach, describe, expect, it } from "vitest";
import type { ShoppingRangeQuery } from "@/lib/api/contracts";
import { createSeed, DEMO_ACCOUNT, resetDb } from "@/mocks/db";
import * as api from "@/mocks/service";
import { addDays, todayISO } from "@/lib/date";

/** Domain rules the mock backend must uphold, mirroring API_SPEC.md §4 and §6. */

const today = todayISO();
const DEMO = DEMO_ACCOUNT.id;

beforeEach(() => resetDb(createSeed()));

/** Shopping item IDs are ingredient master IDs, so tests look items up by name. */
const item = (name: string, query: ShoppingRangeQuery = {}) => {
  const found = api.getShoppingList(query).items.find((i) => i.name === name);
  if (!found) throw new Error(`no shopping item ${name}`);
  return found;
};
const mealsOn = (date: string) => api.getMonthPlan(date.slice(0, 7)).days.find((d) => d.date === date)?.meals ?? [];
const errorOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as api.MockHttpError;
  }
  throw new Error("expected an error");
};

describe("month plan (API_SPEC §4)", () => {
  it("holds one row per recipe, only days with meals, in day order", () => {
    const meals = mealsOn(today);
    expect(meals.map((m) => m.recipe.id)).toEqual(["r-jeyuk", "r-doenjang", "r-egg-roll"]);
    expect(meals[0]).toMatchObject({ servings: 2, completedAt: null, cookingLogId: null, recipe: { category: "main" } });
    const days = api.getMonthPlan(today.slice(0, 7)).days.map((d) => d.date);
    expect(days).toEqual([...days].sort());
    expect(days.every((d) => d.startsWith(today.slice(0, 7)))).toBe(true);
  });

  it("rejects a malformed month with 422", () => {
    expect(errorOf(() => api.getMonthPlan("2026-13")).status).toBe(422);
  });
});

describe("adding meals", () => {
  const future = addDays(today, 8);

  it("adds several recipes at once, all or nothing", () => {
    const day = api.addMeals(future, { meals: [{ recipeId: "r-jeyuk", servings: 2 }, { recipeId: "r-egg-roll", servings: 3 }] });
    expect(day.meals.map((m) => [m.recipe.id, m.servings])).toEqual([["r-jeyuk", 2], ["r-egg-roll", 3]]);

    const error = errorOf(() => api.addMeals(addDays(today, 9), { meals: [{ recipeId: "r-jeyuk", servings: 2 }, { recipeId: "r-review-1", servings: 2 }] }));
    expect(error.status).toBe(422);
    expect(error.body.fieldErrors).toHaveProperty("meals");
    expect(mealsOn(addDays(today, 9))).toEqual([]);
  });

  it("refuses past days and recipes already on the day with 409", () => {
    expect(errorOf(() => api.addMeals(addDays(today, -1), { meals: [{ recipeId: "r-jeyuk", servings: 1 }] })).status).toBe(409);
    expect(errorOf(() => api.addMeals(today, { meals: [{ recipeId: "r-jeyuk", servings: 1 }] })).status).toBe(409);
    expect(mealsOn(today)).toHaveLength(3);
  });

  it("validates servings and the 1–20 meals per request with 422", () => {
    const bad = errorOf(() => api.addMeals(future, { meals: [{ recipeId: "r-jeyuk", servings: 0 }] }));
    expect(bad.status).toBe(422);
    expect(bad.body.fieldErrors).toHaveProperty("servings");
    expect(errorOf(() => api.addMeals(future, { meals: [{ recipeId: "r-jeyuk", servings: 21 }] })).status).toBe(422);
    expect(errorOf(() => api.addMeals(future, { meals: [] })).status).toBe(422);
  });
});

describe("changing meals", () => {
  const entryOn = (date: string, recipeId: string) => mealsOn(date).find((m) => m.recipe.id === recipeId)!;

  it("changes servings and removes a row", () => {
    const entry = entryOn(addDays(today, 1), "r-kimchi-rice");
    expect(api.updateMeal(entry.id, { servings: 4 }).servings).toBe(4);
    expect(errorOf(() => api.updateMeal(entry.id, { servings: 21 })).status).toBe(422);
    expect(errorOf(() => api.updateMeal(entry.id, {})).status).toBe(422);
    api.removeMeal(entry.id);
    expect(mealsOn(addDays(today, 1)).map((m) => m.recipe.id)).toEqual(["r-cucumber"]);
    expect(errorOf(() => api.removeMeal(entry.id)).status).toBe(404);
  });

  it("refuses edits of past days and completed meals with 409", () => {
    const past = entryOn(addDays(today, -2), "r-doenjang");
    expect(errorOf(() => api.updateMeal(past.id, { servings: 3 })).status).toBe(409);
    expect(errorOf(() => api.removeMeal(past.id)).status).toBe(409);
    const meal = entryOn(today, "r-jeyuk");
    api.completeMeal(meal.id);
    expect(errorOf(() => api.updateMeal(meal.id, { servings: 3 })).status).toBe(409);
    expect(errorOf(() => api.updateMeal(meal.id, { date: addDays(today, 6) })).status).toBe(409);
    expect(errorOf(() => api.removeMeal(meal.id)).status).toBe(409);
  });

  it("moves a meal to another date keeping its id; past dates and a duplicate recipe are refused", () => {
    const entry = entryOn(addDays(today, 3), "r-cream-pasta");
    const target = addDays(today, 6);
    const moved = api.updateMeal(entry.id, { date: target });
    expect(moved).toMatchObject({ id: entry.id, date: target });
    expect(mealsOn(addDays(today, 3))).toEqual([]);

    const pastError = errorOf(() => api.updateMeal(entry.id, { date: addDays(today, -1) }));
    expect(pastError.status).toBe(422);
    expect(pastError.body.fieldErrors).toHaveProperty("date");
    // r-cucumber is on both today+1 and today+5.
    const cucumber = entryOn(addDays(today, 1), "r-cucumber");
    expect(errorOf(() => api.updateMeal(cucumber.id, { date: addDays(today, 5) })).status).toBe(409);
  });

  it("keeps the shopping check when a checked meal moves, and drops it when the meal is removed", () => {
    const pasta = entryOn(addDays(today, 3), "r-cream-pasta");
    api.setItemChecked({}, item("생크림").id, true);
    expect(item("생크림").status).toBe("checked");
    api.updateMeal(pasta.id, { date: addDays(today, 6) });
    expect(item("생크림").status).toBe("checked");
    api.removeMeal(pasta.id);
    expect(api.getShoppingList().items.some((i) => i.name === "생크림")).toBe(false);
    api.addMeals(addDays(today, 6), { meals: [{ recipeId: "r-cream-pasta", servings: 1 }] });
    expect(item("생크림").status).toBe("todo");
  });
});

describe("cooking completion = recording (F-08)", () => {
  it("is idempotent: one log per meal, however often it is completed", () => {
    const meal = mealsOn(today)[0];
    const first = api.completeMeal(meal.id).entry;
    const second = api.completeMeal(meal.id).entry;
    expect(second.completedAt).toBe(first.completedAt);
    expect(second.cookingLogId).toBe(first.cookingLogId);
    expect(api.listMyCookingLogs(DEMO, { limit: 50, offset: 0 }).filter((l) => l.id === first.cookingLogId)).toHaveLength(1);
    expect(api.getTodayMeals().meals[0].completedAt).toBe(first.completedAt);
  });

  it("stores the review on that same log", () => {
    const { cookingLogId } = api.completeMeal(mealsOn(today)[0].id).entry;
    const before = api.listMyCookingLogs(DEMO, { limit: 50, offset: 0 }).length;
    expect(api.reviewCookingLog(cookingLogId!, 4, " 맛있음 ")).toMatchObject({ rating: 4, memo: "맛있음" });
    expect(api.listMyCookingLogs(DEMO, { limit: 50, offset: 0 })).toHaveLength(before);
  });

  it("requires a 1–5 integer rating (F-09)", () => {
    const { cookingLogId } = api.completeMeal(mealsOn(today)[0].id).entry;
    expect(() => api.reviewCookingLog(cookingLogId!, null, "메모만")).toThrowError(/별점/);
    expect(() => api.reviewCookingLog(cookingLogId!, 6, null)).toThrowError(/별점/);
    expect(() => api.reviewCookingLog(cookingLogId!, 2.5, null)).toThrowError(/별점/);
    expect(api.reviewCookingLog(cookingLogId!, 5, "  ")).toMatchObject({ rating: 5, memo: null });
  });

  it("un-completing deletes the log; a past day cannot be un-completed", () => {
    const meal = mealsOn(today)[0];
    const { cookingLogId } = api.completeMeal(meal.id).entry;
    const undone = api.uncompleteMeal(meal.id);
    expect(undone).toMatchObject({ completedAt: null, cookingLogId: null });
    expect(api.listMyCookingLogs(DEMO, { limit: 50, offset: 0 }).some((l) => l.id === cookingLogId)).toBe(false);
    expect(api.uncompleteMeal(meal.id).completedAt).toBeNull();
    const history = api.getMonthPlan(addDays(today, -7).slice(0, 7)).days.flatMap((d) => d.meals).find((m) => m.completedAt && m.date < today)!;
    expect(errorOf(() => api.uncompleteMeal(history.id)).status).toBe(409);
  });
});

describe("shopping list by date range (API_SPEC §6)", () => {
  it("defaults to today…+6 days; next-meal ends at the nearest uncompleted meal day", () => {
    expect(api.getShoppingList()).toMatchObject({ from: today, to: addDays(today, 6) });
    expect(api.getShoppingList({ to: "next-meal" })).toMatchObject({ from: today, to: today, mealCount: 3 });
    expect(api.getShoppingList({ from: today, to: addDays(today, 13) }).to).toBe(addDays(today, 13));
    const error = errorOf(() => api.getShoppingList({ from: today, to: addDays(today, 62) }));
    expect(error.status).toBe(422);
    expect(error.body.fieldErrors).toHaveProperty("to");
  });

  it("summarises the same numbers as the list", () => {
    const list = api.getShoppingList();
    expect(api.getShoppingSummary()).toEqual({ from: list.from, to: list.to, neededCount: list.neededCount, mealCount: list.mealCount });
  });

  it("leaves completed meals out", () => {
    const before = api.getShoppingList().mealCount;
    api.completeMeal(mealsOn(today)[0].id);
    expect(api.getShoppingList().mealCount).toBe(before - 1);
  });

  it("returns a checked ingredient with only the shortfall when a later meal needs more", () => {
    const onion = item("양파");
    expect(onion.status).toBe("todo");
    api.setItemChecked({}, onion.id, true);
    expect(item("양파")).toMatchObject({ status: "checked", checked: true });

    const target = addDays(today, 2);
    api.addMeals(target, { meals: [{ recipeId: "r-bulgogi-set", servings: 2 }] });
    const returned = item("양파");
    expect(returned.status).toBe("returned");
    expect(returned.checked).toBe(false);
    expect(returned.shortfall).toEqual([{ quantity: 1, unit: "개" }]);
    expect(returned.covered).toEqual(onion.amounts);
    expect(returned.returnedSources).toEqual([expect.objectContaining({ date: target, recipeId: "r-bulgogi-set", reason: "new_meal" })]);
    const list = api.getShoppingList();
    expect(list.returnedCount).toBe(1);
    expect(list.neededCount).toBe(list.items.filter((i) => i.status !== "checked").length);
    // The other ingredients of the new meal are plain todo; only the checked one returned.
    expect(item("간장").status).toBe("todo");
  });

  it("returns for extra servings, and checking again covers everything", () => {
    const onion = item("양파");
    api.setItemChecked({}, onion.id, true);
    const jeyuk = mealsOn(today)[0];
    api.updateMeal(jeyuk.id, { servings: 4 });
    expect(item("양파")).toMatchObject({ status: "returned" });
    expect(item("양파").returnedSources[0].reason).toBe("more_servings");
    api.setItemChecked({}, onion.id, true);
    expect(item("양파").status).toBe("checked");
  });

  it("shows an ingredient without a quantity as 새 식단에도 필요 after a new meal", () => {
    const state = createSeed();
    const doenjang = state.recipes.find((r) => r.id === "r-doenjang")!;
    doenjang.ingredients.push({ ...doenjang.ingredients[0], id: "ing-none", name: "후춧가루", ingredientId: "ing-pepper", quantity: null, unit: null });
    const bulgogi = state.recipes.find((r) => r.id === "r-bulgogi-set")!;
    bulgogi.ingredients.push({ ...bulgogi.ingredients[0], id: "ing-none-2", name: "후춧가루", ingredientId: "ing-pepper", quantity: null, unit: null });
    resetDb(state);
    api.setItemChecked({}, item("후춧가루").id, true);
    expect(item("후춧가루").status).toBe("checked");
    api.addMeals(addDays(today, 2), { meals: [{ recipeId: "r-bulgogi-set", servings: 1 }] });
    const pepper = item("후춧가루");
    expect(pepper.status).toBe("returned");
    expect(pepper.shortfall.every((a) => a.quantity === null)).toBe(true);
  });

  it("answers 404 for an item that is not in the range", () => {
    expect(errorOf(() => api.setItemChecked({}, "nope", true)).status).toBe(404);
  });
});

describe("substitutes (F-06)", () => {
  it("uses ingredient master IDs as stable item keys", () => {
    const recipe = api.getRecipe("r-jeyuk", DEMO);
    const onion = recipe.ingredients.find((i) => i.name === "양파")!;
    expect(item("양파").id).toBe(onion.ingredientId);
  });

  it("applies a substitute to one recipe only and preserves other usages", () => {
    const greenOnion = item("대파");
    expect(greenOnion.sources.length).toBeGreaterThan(1);
    const target = api.getSubstituteOptions({}, greenOnion.id).targets[0];
    const candidate = target.candidates.find((c) => c.name === "쪽파")!;
    const after = api.applySubstitute({}, greenOnion.id, { entryId: target.entryId, recipeId: target.recipeId, candidateId: candidate.id });

    const replaced = after.items.find((i) => i.name === "쪽파")!;
    expect(replaced.substituteFor).toEqual([expect.objectContaining({ recipeId: target.recipeId, originalName: "대파" })]);
    const remaining = after.items.find((i) => i.id === greenOnion.id)!;
    expect(remaining.sources).toHaveLength(greenOnion.sources.length - 1);
  });

  it("refuses a substitute for a completed meal with 409 and an unknown candidate with 404", () => {
    const greenOnion = item("대파");
    const target = api.getSubstituteOptions({}, greenOnion.id).targets[0];
    expect(errorOf(() => api.applySubstitute({}, greenOnion.id, { entryId: target.entryId, candidateId: "nope" })).status).toBe(404);
    api.completeMeal(target.entryId);
    expect(errorOf(() => api.applySubstitute({}, greenOnion.id, { entryId: target.entryId, candidateId: target.candidates[0].id })).status).toBe(409);
  });

  it("requires confirmation for uncertain substitutes (422 confirmedUncertain)", () => {
    const cream = item("생크림");
    const target = api.getSubstituteOptions({}, cream.id).targets[0];
    const uncertain = target.candidates.find((c) => c.uncertain)!;
    const request = { entryId: target.entryId, recipeId: target.recipeId, candidateId: uncertain.id };
    const error = errorOf(() => api.applySubstitute({}, cream.id, request));
    expect(error.status).toBe(422);
    expect(error.body.fieldErrors).toHaveProperty("confirmedUncertain");
    const after = api.applySubstitute({}, cream.id, { ...request, confirmedUncertain: true });
    expect(after.items.find((i) => i.name === "무가당 두유")?.amounts).toEqual([{ quantity: null, unit: "ml" }]);
  });

  it("drops the original ingredient's check of that meal when the substitute is applied", () => {
    const greenOnion = item("대파");
    api.setItemChecked({}, greenOnion.id, true);
    const target = api.getSubstituteOptions({}, greenOnion.id).targets[0];
    const candidate = target.candidates[0];
    const after = api.applySubstitute({}, greenOnion.id, { entryId: target.entryId, candidateId: candidate.id, confirmedUncertain: true });
    expect(after.items.find((i) => i.name === candidate.name)?.status).toBe("todo");
  });
});

describe("recipe import (F-01)", () => {
  it("rejects non-http URLs and recipe-less YouTube/만개의레시피 URLs", () => {
    expect(() => api.importRecipe({ url: "javascript:alert(1)" }, DEMO)).toThrowError(/URL/);
    expect(() => api.importRecipe({ url: "https://www.youtube.com/feed/trending" }, DEMO)).toThrowError(/레시피 페이지/);
    expect(() => api.importRecipe({ url: "https://www.10000recipe.com/recipe/list.html" }, DEMO)).toThrowError(/레시피 페이지/);
    expect(() => api.importRecipe({ url: "https://www.instagram.com/cook.daily/" }, DEMO)).toThrowError(/레시피 페이지/);
    expect(() => api.importRecipe({ url: "https://www.instagram.com/stories/cook.daily/1/" }, DEMO)).toThrowError(/레시피 페이지/);
  });

  it("imports an Instagram reel and detects other URL forms of the same post as duplicates", () => {
    const { recipe } = api.importRecipe({ url: "https://www.instagram.com/reel/DeoNEDwBZsZ/?utm_source=ig_web_copy_link&igsh=abc" }, DEMO);
    expect(recipe.status).toBe("importing");
    for (const url of [
      "https://instagram.com/p/DeoNEDwBZsZ",
      "https://m.instagram.com/reels/DeoNEDwBZsZ/",
      "https://www.instagram.com/cook.daily/reel/DeoNEDwBZsZ/",
    ]) {
      expect(() => api.importRecipe({ url }, DEMO)).toThrowError(/이미 저장된/);
    }
  });

  it("detects duplicates by video ID, recipe ID or normalized URL", () => {
    for (const url of [
      "https://youtu.be/jeyuk001",
      "https://m.youtube.com/watch?v=jeyuk001&t=30",
      "http://m.10000recipe.com/recipe/6835511/?utm_source=x",
      "https://m.blog.naver.com/cook/doenjang/?utm_medium=share",
    ]) {
      expect(() => api.importRecipe({ url }, DEMO)).toThrowError(/이미 저장된/);
    }
  });

  it("restores a soft-deleted recipe instead of importing it again", () => {
    api.deleteRecipe("r-potato", DEMO);
    expect(api.listRecipes(DEMO).some((r) => r.id === "r-potato")).toBe(false);
    expect(() => api.getRecipe("r-potato", DEMO)).toThrowError(/찾을 수 없습니다/);
    const sourceUrl = createSeed().recipes.find((r) => r.id === "r-potato")!.sourceUrl!;
    const { recipe, restored } = api.importRecipe({ url: sourceUrl }, DEMO);
    expect(restored).toBe(true);
    expect(recipe).toMatchObject({ id: "r-potato", status: "saved" });
  });

  it("blocks confirmation without ingredients and fills them on revision", () => {
    const state = createSeed();
    state.recipes.find((r) => r.id === "r-review-1")!.ingredients = [];
    resetDb(state);
    expect(() => api.confirmRecipe("r-review-1", DEMO)).toThrowError(/필수 항목/);

    api.requestRevision("r-review-1", "재료 목록을 다시 확인해 주세요", DEMO);
    const reviewed = api.listRecipes(DEMO).find((r) => r.id === "r-review-1")!;
    expect(reviewed.status).toBe("needs_review");
    expect(reviewed.ingredients.length).toBeGreaterThan(0);
    expect(api.confirmRecipe("r-review-1", DEMO).status).toBe("saved");
  });

  it("rejects an empty revision comment for a reviewed recipe without changing it", () => {
    expect(() => api.requestRevision("r-review-1", "  ", DEMO)).toThrowError(/수정할 내용을 입력해 주세요/);
    expect(api.listRecipes(DEMO).find((r) => r.id === "r-review-1")!.status).toBe("needs_review");
  });

  it("keeps the original URL when collection fails, and retry re-collects it", () => {
    const url = "https://www.10000recipe.com/recipe/7000001?fail-once";
    const { recipe } = api.importRecipe({ url }, DEMO);
    const failed = api.listRecipes(DEMO).find((r) => r.id === recipe.id)!;
    expect(failed).toMatchObject({ status: "failed", sourceUrl: url });
    api.retryRecipe(recipe.id, DEMO);
    expect(api.listRecipes(DEMO).find((r) => r.id === recipe.id)!.status).toBe("needs_review");
  });
});

describe("side dishes (F-04)", () => {
  it("links and unlinks idempotently without touching other recipes", () => {
    const before = api.listSideDishes("r-doenjang").map((r) => r.id);
    expect(api.linkSideDish("r-jeyuk", "r-cucumber").map((r) => r.id)).toContain("r-cucumber");
    expect(api.linkSideDish("r-jeyuk", "r-cucumber").filter((r) => r.id === "r-cucumber")).toHaveLength(1);
    api.unlinkSideDish("r-jeyuk", "r-cucumber");
    api.unlinkSideDish("r-jeyuk", "r-cucumber");
    expect(api.listSideDishes("r-jeyuk").some((r) => r.id === "r-cucumber")).toBe(false);
    expect(api.listSideDishes("r-doenjang").map((r) => r.id)).toEqual(before);
  });

  it("rejects linking a recipe to itself or to an unsaved recipe", () => {
    expect(() => api.linkSideDish("r-jeyuk", "r-jeyuk")).toThrowError(/자기 자신/);
    expect(() => api.linkSideDish("r-jeyuk", "r-review-1")).toThrowError(/저장된 레시피/);
  });

  it("keeps planned meals when the link changes", () => {
    const before = api.getMonthPlan(todayISO().slice(0, 7));
    api.unlinkSideDish("r-jeyuk", "r-doenjang");
    expect(api.getMonthPlan(todayISO().slice(0, 7))).toEqual(before);
  });

  it("recommends only saved side/soup recipes, linked ones first", () => {
    const { candidates } = api.recommendSideDishes("r-doenjang", 3);
    expect(candidates.length).toBeLessThanOrEqual(3);
    expect(candidates[0]).toMatchObject({ alreadyLinked: true });
    expect(candidates.every((c) => c.recipe.id !== "r-doenjang")).toBe(true);
  });
});

describe("manual recipe input (RECIPE-001)", () => {
  it("lists units in dimension order", () => {
    const dimensions = api.listUnits().map((u) => u.dimension);
    expect(dimensions.indexOf("unmeasured")).toBeGreaterThan(dimensions.lastIndexOf("count"));
    expect(api.listUnits()).toContainEqual({ code: "tbsp", label: "큰술", dimension: "volume" });
  });

  it("saves a recipe right away with parsed amounts", () => {
    const recipe = api.createRecipe({
      title: " 마늘 소스 ",
      category: "sauce",
      cookMinutes: 5,
      ingredients: [{ name: "다진 마늘", amount: "2큰술" }, { name: "소금", amount: "약간" }, { name: "달걀", amount: "2" }],
      steps: ["모두 섞는다."],
    }, DEMO);
    expect(recipe).toMatchObject({ title: "마늘 소스", status: "saved", sourceUrl: null, steps: ["모두 섞는다."] });
    expect(recipe.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit }))).toEqual([
      { name: "다진 마늘", quantity: 2, unit: "큰술" },
      { name: "소금", quantity: null, unit: "약간" },
      { name: "달걀", quantity: 2, unit: null },
    ]);
    expect(recipe.uncertainFields).toEqual(["baseServings"]);
    expect(api.listRecipes(DEMO, { sort: "newest" })[0].id).toBe(recipe.id);
  });

  it("rejects a missing title or ingredients with field errors", () => {
    try {
      api.createRecipe({ title: " ", ingredients: [] }, DEMO);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(api.MockHttpError);
      expect((error as api.MockHttpError).body.fieldErrors).toEqual({
        title: "레시피명을 입력해 주세요.",
        ingredients: "재료를 1개 이상 입력해 주세요.",
      });
    }
  });
});
