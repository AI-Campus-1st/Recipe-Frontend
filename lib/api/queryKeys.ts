import type { RecipeListParams } from "./contracts";

export const queryKeys = {
  recipes: (params: Omit<RecipeListParams, "offset">) => ["recipes", "list", params] as const,
  recipesAll: ["recipes"] as const,
  recipeLists: ["recipes", "list"] as const,
  recipe: (id: string) => ["recipes", "detail", id] as const,
  sideDishes: (recipeId: string) => ["recipes", "sideDishes", recipeId] as const,
  month: (month: string) => ["mealPlans", "month", month] as const,
  mealPlansAll: ["mealPlans"] as const,
  today: ["today"] as const,
  shopping: (range: string) => ["shopping", "list", range] as const,
  shoppingAll: ["shopping"] as const,
  shoppingSummary: ["shopping", "summary"] as const,
  substitutes: (range: string, itemId: string) => ["shopping", "substitutes", range, itemId] as const,
  cookingLogs: ["cookingLogs"] as const,
  mySummary: ["me", "summary"] as const,
  /* RECIPE-001 */
  units: ["units"] as const,
};
