import { beforeEach, describe, expect, it } from "vitest";
import { applyRecipeLike, canLikeRecipe, recipeGradeLabel } from "@/services/recipeStats";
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

  it("predicts like toggles without touching other counts", () => {
    const liked = applyRecipeLike(recipe, true);
    expect(liked.me?.liked).toBe(true);
    expect(liked.stats.likeCount).toBe(recipe.stats.likeCount + 1);
    expect(liked.stats.cookCount).toBe(recipe.stats.cookCount);
    expect(applyRecipeLike(liked, true)).toBe(liked);
    expect(applyRecipeLike(liked, false).stats.likeCount).toBe(recipe.stats.likeCount);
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

  it("lets the owner not like their own recipe", () => {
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
    expect(() => api.createCookingLog("nope", DEMO, {})).toThrowError(/찾을 수 없습니다/);
  });
});

describe("cooking records without a meal (mock of devsosin/Recipe-Backend#26)", () => {
  it("saves a bare completion, sets the cook mark once per account and allows same-day duplicates", () => {
    const before = api.getRecipe("r-c-bibimbap", DEMO);
    expect(before.cookingLogs).toEqual([]);
    const first = api.createCookingLog("r-c-bibimbap", DEMO, {});
    expect(first).toMatchObject({ rating: null, memo: null });
    api.createCookingLog("r-c-bibimbap", DEMO, { rating: 4, memo: "간이 딱 맞았다" });
    const after = api.getRecipe("r-c-bibimbap", DEMO);
    expect(after.me?.cooked).toBe(true);
    expect(after.stats.cookCount).toBe(before.stats.cookCount + 1);
    expect(after.cookingLogs).toHaveLength(2);
  });

  it("shows each viewer only their own logs, on someone else's recipe too, and none to guests", () => {
    api.createCookingLog("r-c-bibimbap", DEMO, { cookedOn: "2020-01-02", rating: 5 });
    expect(api.getRecipe("r-c-bibimbap", DEMO).cookingLogs).toHaveLength(1);
    expect(api.getRecipe("r-c-bibimbap", KIM).cookingLogs).toEqual([]);
    expect(api.getRecipe("r-c-bibimbap", null).cookingLogs).toEqual([]);
  });

  it("rejects a future day, a memo without a rating and a rating out of range with fieldErrors", () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const fieldErrors = (body: Parameters<typeof api.createCookingLog>[2]) => {
      try {
        api.createCookingLog("r-c-bibimbap", DEMO, body);
      } catch (error) {
        return (error as { body: { fieldErrors: Record<string, string> } }).body.fieldErrors;
      }
      return null;
    };
    expect(Object.keys(fieldErrors({ cookedOn: tomorrow }) ?? {})).toEqual(["cookedOn"]);
    expect(Object.keys(fieldErrors({ memo: "메모만" }) ?? {})).toEqual(["memo"]);
    expect(Object.keys(fieldErrors({ rating: 6 }) ?? {})).toEqual(["rating"]);
    expect(api.getRecipe("r-c-bibimbap", DEMO).cookingLogs).toEqual([]);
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
});
