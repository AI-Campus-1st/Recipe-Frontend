import { beforeEach, describe, expect, it } from "vitest";
import { applyRecipeCook, applyRecipeLike, canLikeRecipe, recipeGradeLabel } from "@/services/recipeStats";
import { COMMUNITY_ACCOUNT, createSeed, DEMO_ACCOUNT, resetDb } from "@/mocks/db";
import { computeRecipeStats, gradePriors } from "@/mocks/grade";
import * as api from "@/mocks/service";

const DEMO = DEMO_ACCOUNT.id;
const KIM = COMMUNITY_ACCOUNT.id;

beforeEach(() => resetDb(createSeed()));

describe("recipeGrade (mock of API_SPEC.md §12.4)", () => {
  const priors = gradePriors([
    { views: 100, likes: 10, cooks: 20, likedCooked: 10 },
    { views: 100, likes: 10, cooks: 20, likedCooked: 10 },
  ]);

  it("has no grade until the recipe is viewed or cooked", () => {
    expect(computeRecipeStats({ views: 0, likes: 0, cooks: 0, likedCooked: 0 }, priors).grade).toBeNull();
    expect(computeRecipeStats({ views: 1, likes: 0, cooks: 0, likedCooked: 0 }, priors).grade).not.toBeNull();
  });

  it("does not let one view and one like outrank a well-tried recipe", () => {
    const tiny = computeRecipeStats({ views: 1, likes: 1, cooks: 1, likedCooked: 1 }, priors);
    const proven = computeRecipeStats({ views: 400, likes: 240, cooks: 300, likedCooked: 240 }, priors);
    expect(tiny.score).toBeLessThan(proven.score);
  });

  it("maps score thresholds to S–D", () => {
    const high = computeRecipeStats({ views: 300, likes: 200, cooks: 150, likedCooked: 146 }, priors);
    expect(high.grade).toBe("S");
    expect(computeRecipeStats({ views: 300, likes: 3, cooks: 100, likedCooked: 2 }, priors).grade).toBe("D");
  });
});

describe("recipeStats service helpers", () => {
  const recipe = api.getRecipe("r-c-bibimbap", DEMO);

  it("predicts like and cook toggles without touching other counts", () => {
    const liked = applyRecipeLike(recipe, true);
    expect(liked.me?.liked).toBe(true);
    expect(liked.stats.likeCount).toBe(recipe.stats.likeCount + 1);
    expect(liked.stats.cookCount).toBe(recipe.stats.cookCount);
    expect(applyRecipeLike(liked, true)).toBe(liked);
    expect(applyRecipeLike(liked, false).stats.likeCount).toBe(recipe.stats.likeCount);
    expect(applyRecipeCook(recipe, true).stats.cookCount).toBe(recipe.stats.cookCount + 1);
  });

  it("leaves a guest's recipe unchanged and blocks owner likes", () => {
    const guest = api.getRecipe("r-c-bibimbap", null);
    expect(guest.me).toBeNull();
    expect(applyRecipeLike(guest, true)).toBe(guest);
    expect(canLikeRecipe(api.getRecipe("r-jeyuk", DEMO))).toBe(false);
    expect(canLikeRecipe(recipe)).toBe(true);
  });

  it("labels grades for screen readers", () => {
    expect(recipeGradeLabel("A", 72.2)).toBe("등급 A (점수 72.2)");
    expect(recipeGradeLabel(null, 60)).toBe("등급 집계 중");
  });
});

describe("recipe view, like and cook (mock of API_SPEC.md §12)", () => {
  it("counts a like once per account and ignores repeats", () => {
    const before = api.getRecipe("r-c-bibimbap", DEMO).stats;
    expect(api.setRecipeLike("r-c-bibimbap", DEMO, true)).toEqual({ liked: true, likeCount: before.likeCount + 1 });
    expect(api.setRecipeLike("r-c-bibimbap", DEMO, true).likeCount).toBe(before.likeCount + 1);
    // Recommending also records the view, so likes never exceed views.
    const after = api.getRecipe("r-c-bibimbap", DEMO);
    expect(after.stats.viewCount).toBe(before.viewCount + 1);
    expect(after.me).toEqual({ liked: true, cooked: false });
    expect(api.setRecipeLike("r-c-bibimbap", DEMO, false).likeCount).toBe(before.likeCount);
    expect(api.setRecipeLike("r-c-bibimbap", DEMO, false).likeCount).toBe(before.likeCount);
  });

  it("counts cooks per account and lets the owner cook but not like their own recipe", () => {
    const before = api.getRecipe("r-jeyuk", DEMO).stats;
    expect(api.setRecipeCook("r-jeyuk", DEMO, true)).toEqual({ cooked: true, cookCount: before.cookCount + 1 });
    expect(api.setRecipeCook("r-jeyuk", DEMO, true).cookCount).toBe(before.cookCount + 1);
    expect(api.setRecipeCook("r-jeyuk", DEMO, false).cookCount).toBe(before.cookCount);
    expect(() => api.setRecipeLike("r-jeyuk", DEMO, true)).toThrowError(/추천할 수 없습니다/);
    expect(api.setRecipeLike("r-jeyuk", DEMO, false).liked).toBe(false);
  });

  it("counts a view once per account and never the owner's", () => {
    const before = api.getRecipe("r-c-bibimbap", DEMO).stats.viewCount;
    api.recordRecipeView("r-c-bibimbap", DEMO);
    api.recordRecipeView("r-c-bibimbap", DEMO);
    expect(api.getRecipe("r-c-bibimbap", DEMO).stats.viewCount).toBe(before + 1);
    const own = api.getRecipe("r-jeyuk", DEMO).stats.viewCount;
    api.recordRecipeView("r-jeyuk", DEMO);
    expect(api.getRecipe("r-jeyuk", DEMO).stats.viewCount).toBe(own);
  });

  it("answers 404 for recipes that are not public", () => {
    expect(() => api.recordRecipeView("r-review-1", DEMO)).toThrowError(/찾을 수 없습니다/);
    expect(() => api.setRecipeLike("r-review-1", KIM, true)).toThrowError(/찾을 수 없습니다/);
    expect(() => api.setRecipeCook("nope", DEMO, true)).toThrowError(/찾을 수 없습니다/);
  });
});

describe("recipe ownership (mock of API_SPEC.md §2.0)", () => {
  it("marks isMine and hides the owner-only fields from other users and guests", () => {
    const mine = api.getRecipe("r-jeyuk", DEMO);
    expect(mine).toMatchObject({ isMine: true, ownerUsername: "demo_cook", ownerId: DEMO });
    expect(mine.cookingLogs.length).toBeGreaterThan(0);

    for (const viewer of [KIM, null]) {
      const theirs = api.getRecipe("r-jeyuk", viewer);
      expect(theirs).toMatchObject({ isMine: false, cookingLogs: [], failureReason: null, uncertainFields: [] });
    }
    expect(api.getRecipe("r-jeyuk", null).me).toBeNull();
  });

  it("shows other users only saved recipes, and the owner all of theirs", () => {
    expect(api.listRecipes(null).some((r) => r.status !== "saved")).toBe(false);
    expect(api.listRecipes(KIM).some((r) => r.id === "r-review-1")).toBe(false);
    expect(api.listRecipes(DEMO).some((r) => r.id === "r-review-1")).toBe(true);
    expect(() => api.getRecipe("r-review-1", KIM)).toThrowError(/찾을 수 없습니다/);
  });

  it("refuses changes to someone else's public recipe with 403", () => {
    for (const change of [
      () => api.deleteRecipe("r-c-japchae", DEMO),
      () => api.retryRecipe("r-c-japchae", DEMO),
      () => api.confirmRecipe("r-c-japchae", DEMO),
      () => api.requestRevision("r-c-japchae", "수정", DEMO),
    ]) {
      expect(change).toThrowError(/내 레시피만/);
    }
    expect(api.getRecipe("r-c-japchae", DEMO).isMine).toBe(false);
  });

  it("keeps other users' recipes out of the meal plan", () => {
    const week = api.generateMealPlan({ days: [{ date: "2099-01-05", servings: 2, cookMinutes: 60 }] });
    const ids = week.plan.entries.map((e) => e.mainRecipe.id);
    expect(ids.every((id) => !id.startsWith("r-c-"))).toBe(true);
  });
});
