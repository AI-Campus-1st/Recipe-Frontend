import { beforeEach, describe, expect, it } from "vitest";
import { createSeed, DEMO_ACCOUNT, resetDb } from "@/mocks/db";
import * as api from "@/mocks/service";
import { startOfWeek, todayISO } from "@/lib/date";

/** Domain rules the mock backend must uphold, mirroring FEATURE_SPEC. */

const weekStart = startOfWeek(todayISO());

const DEMO = DEMO_ACCOUNT.id;

beforeEach(() => resetDb(createSeed()));

/** Shopping item IDs are ingredient master IDs, so tests look items up by name. */
const itemId = (name: string) => {
  const item = api.getShoppingList(weekStart).items.find((i) => i.name === name);
  if (!item) throw new Error(`no shopping item ${name}`);
  return item.id;
};

describe("cooking completion (F-08)", () => {
  it("is idempotent", () => {
    const entry = api.getWeeklyPlan(weekStart).entries[0];
    const first = api.completeMeal(entry.id).entry;
    const second = api.completeMeal(entry.id).entry;
    expect(second.completedAt).toBe(first.completedAt);
    expect(second.cookingLogId).toBe(first.cookingLogId);
    const logs = api.listRecipes(DEMO).find((r) => r.id === entry.mainRecipe.id)!.cookingLogs;
    expect(logs.filter((l) => l.id === first.cookingLogId)).toHaveLength(1);
  });

  it("stores a review independently of completion", () => {
    const entry = api.getWeeklyPlan(weekStart).entries[0];
    const { cookingLogId } = api.completeMeal(entry.id).entry;
    expect(api.reviewCookingLog(cookingLogId!, 4, " 맛있음 ")).toMatchObject({ rating: 4, memo: "맛있음" });
    expect(api.getMealDetail(entry.id).entry.completedAt).not.toBeNull();
  });

  it("requires a 1–5 integer rating (F-09)", () => {
    const entry = api.getWeeklyPlan(weekStart).entries[0];
    const { cookingLogId } = api.completeMeal(entry.id).entry;
    expect(() => api.reviewCookingLog(cookingLogId!, null, "메모만")).toThrowError(/별점/);
    expect(() => api.reviewCookingLog(cookingLogId!, 6, null)).toThrowError(/별점/);
    expect(() => api.reviewCookingLog(cookingLogId!, 2.5, null)).toThrowError(/별점/);
    expect(api.reviewCookingLog(cookingLogId!, 5, "  ")).toMatchObject({ rating: 5, memo: null });
  });

  it("creates one log per recipe so main and side are reviewed separately", () => {
    const entry = api.getWeeklyPlan(weekStart).entries.find((e) => e.sideRecipes.length > 0)!;
    const { cookingLogs } = api.completeMeal(entry.id);
    expect(cookingLogs.map((l) => l.recipeId)).toEqual([entry.mainRecipe.id, ...entry.sideRecipes.map((r) => r.id)]);
    expect(api.completeMeal(entry.id).cookingLogs).toEqual(cookingLogs);

    const side = cookingLogs[1];
    api.reviewCookingLog(side.cookingLogId, 3, "곁들임 평가");
    const detail = api.getMealDetail(entry.id);
    expect(detail.sides[0].cookingLogId).toBe(side.cookingLogId);
    expect(detail.sides[0].previousLogs.find((l) => l.id === side.cookingLogId)).toMatchObject({ rating: 3 });
    expect(detail.main.previousLogs.find((l) => l.id === detail.main.cookingLogId)).toMatchObject({ rating: null });
  });
});

describe("shopping list and substitutes (F-05, F-06)", () => {
  it("uses ingredient master IDs as stable item keys", () => {
    const recipe = api.getRecipe("r-jeyuk", DEMO);
    const onion = recipe.ingredients.find((i) => i.name === "양파")!;
    expect(itemId("양파")).toBe(onion.ingredientId);
    expect(api.getRecipe("r-doenjang", DEMO).ingredients.find((i) => i.name === "양파")?.ingredientId).toBe(onion.ingredientId);
  });

  it("keeps the checked state of items that remain needed", () => {
    const onionId = itemId("양파");
    api.setItemChecked(weekStart, onionId, true);
    api.setDayMeal(todayISO(), { mainRecipeId: "r-jeyuk", sideRecipeIds: [], servings: 2 });
    const onion = api.getShoppingList(weekStart).items.find((i) => i.id === onionId);
    expect(onion?.checked).toBe(true);
  });

  it("applies a substitute to one recipe only and preserves other usages", () => {
    const greenOnionId = itemId("대파");
    const list = api.getShoppingList(weekStart);
    const greenOnion = list.items.find((i) => i.id === greenOnionId)!;
    expect(greenOnion.sources.length).toBeGreaterThan(1);

    const options = api.getSubstituteOptions(weekStart, greenOnionId);
    const target = options.targets[0];
    const candidate = target.candidates.find((c) => c.name === "쪽파")!;
    const after = api.applySubstitute(weekStart, greenOnionId, {
      entryId: target.entryId,
      recipeId: target.recipeId,
      candidateId: candidate.id,
    });

    const replaced = after.items.find((i) => i.name === "쪽파")!;
    expect(replaced.substituteFor).toEqual([expect.objectContaining({ recipeId: target.recipeId, originalName: "대파" })]);
    const remaining = after.items.find((i) => i.id === greenOnionId)!;
    expect(remaining.sources).toHaveLength(greenOnion.sources.length - 1);
    expect(remaining.sources.some((s) => s.entryId === target.entryId && s.recipeId === target.recipeId)).toBe(false);
  });

  it("requires confirmation for uncertain substitutes", () => {
    const creamId = itemId("생크림");
    const options = api.getSubstituteOptions(weekStart, creamId);
    const target = options.targets[0];
    const uncertain = target.candidates.find((c) => c.uncertain)!;
    const request = { entryId: target.entryId, recipeId: target.recipeId, candidateId: uncertain.id };
    expect(() => api.applySubstitute(weekStart, creamId, request)).toThrowError(/확인/);
    const after = api.applySubstitute(weekStart, creamId, { ...request, confirmedUncertain: true });
    expect(after.items.find((i) => i.name === "무가당 두유")?.amounts).toEqual([{ quantity: null, unit: "ml" }]);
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

  it("keeps confirmed meals when the link changes", () => {
    const entry = api.getWeeklyPlan(weekStart).entries.find((e) => e.mainRecipe.id === "r-jeyuk")!;
    api.unlinkSideDish("r-jeyuk", entry.sideRecipes[0]?.id ?? "none");
    expect(api.getWeeklyPlan(weekStart).entries.find((e) => e.id === entry.id)).toEqual(entry);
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
