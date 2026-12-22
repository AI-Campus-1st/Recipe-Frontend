import type { Recipe } from "@/lib/api/contracts";

/** Pure helpers for recipe view/like/cook counts (RECIPE-005); the cook mark is read-only and only follows cooking logs. The server owns the numbers; these only predict them. */

/** Reactions need an account, and an owner cannot recommend their own recipe (`403`). */
export function canLikeRecipe(recipe: Recipe): boolean {
  return !recipe.isMine;
}

/** The recipe as it will look once the like toggle succeeds (optimistic update). Guests have no `me`, so nothing changes. */
export function applyRecipeLike(recipe: Recipe, liked: boolean): Recipe {
  if (!recipe.me || recipe.me.liked === liked) return recipe;
  const likeCount = Math.max(0, recipe.stats.likeCount + (liked ? 1 : -1));
  return { ...recipe, me: { ...recipe.me, liked }, stats: { ...recipe.stats, likeCount } };
}

/** Screen-reader labels: `조회 12회`, `추천 3개`, `조리 5회`. */
export const recipeStatLabels = {
  view: (count: number) => `조회 ${count}회`,
  like: (count: number) => `추천 ${count}개`,
  cook: (count: number) => `요리 ${count}회`,
};

/** `등급 A (점수 72.5)`, or `등급 집계 중`. */
export function recipeGradeLabel(grade: Recipe["stats"]["grade"], score: number): string {
  return grade ? `등급 ${grade} (점수 ${score})` : "등급 집계 중";
}
