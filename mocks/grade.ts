import type { RecipeGrade, RecipeStats } from "@/lib/api/contracts";

/**
 * Mock of the server's `recipe_grade` (`API_SPEC.md` §12.4): Bayesian-smoothed like and cook rates,
 * so a recipe with 1 view and 1 like does not outrank a well-tried one. The real server is authoritative.
 */

export interface RecipeTally {
  /** Viewers, likers, cookers, and accounts that did both like and cook. */
  views: number;
  likes: number;
  cooks: number;
  likedCooked: number;
}

const WEIGHT_VIEW_RATE = 0.4;
const WEIGHT_COOK_RATE = 0.6;
const PRIOR_VIEWS = 10;
const PRIOR_COOKS = 5;
const FALLBACK_LIKE_RATE = 0.1;
const FALLBACK_COOK_LIKE_RATE = 0.5;
const GRADE_THRESHOLDS: ReadonlyArray<readonly [RecipeGrade, number]> = [
  ["S", 80],
  ["A", 65],
  ["B", 50],
  ["C", 35],
];

/** Prior means over all public recipes: likes per view, and liked-and-cooked per cook. */
export function gradePriors(tallies: RecipeTally[]): { likeRate: number; cookLikeRate: number } {
  const sum = (pick: (t: RecipeTally) => number) => tallies.reduce((total, t) => total + pick(t), 0);
  const views = sum((t) => t.views);
  const cooks = sum((t) => t.cooks);
  return {
    likeRate: views > 0 ? sum((t) => t.likes) / views : FALLBACK_LIKE_RATE,
    cookLikeRate: cooks > 0 ? sum((t) => t.likedCooked) / cooks : FALLBACK_COOK_LIKE_RATE,
  };
}

export function computeRecipeStats(tally: RecipeTally, priors: ReturnType<typeof gradePriors>): RecipeStats {
  const viewRate = (tally.likes + PRIOR_VIEWS * priors.likeRate) / (tally.views + PRIOR_VIEWS);
  const cookRate = (tally.likedCooked + PRIOR_COOKS * priors.cookLikeRate) / (tally.cooks + PRIOR_COOKS);
  const score = Math.round(100 * (WEIGHT_VIEW_RATE * viewRate + WEIGHT_COOK_RATE * cookRate) * 10) / 10;
  const grade =
    tally.views === 0 && tally.cooks === 0 ? null : (GRADE_THRESHOLDS.find(([, min]) => score >= min)?.[0] ?? "D");
  return { viewCount: tally.views, likeCount: tally.likes, cookCount: tally.cooks, score, grade };
}
