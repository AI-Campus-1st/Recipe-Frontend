import { ChefHat, Eye, ThumbsUp } from "lucide-react";
import type { ReactNode } from "react";
import type { RecipeStats } from "@/lib/api/contracts";
import { recipeStatLabels } from "@/services/recipeStats";

/** View, like and cook counts side by side (the three are separate numbers). */
export function RecipeStatsRow({ recipeStats }: { recipeStats: RecipeStats }) {
  return (
    <ul aria-label="레시피 집계" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
      <Stat icon={<Eye className="size-3.5" aria-hidden />} label={recipeStatLabels.view(recipeStats.viewCount)} text={`조회 ${recipeStats.viewCount}`} />
      <Stat icon={<ThumbsUp className="size-3.5" aria-hidden />} label={recipeStatLabels.like(recipeStats.likeCount)} text={`추천 ${recipeStats.likeCount}`} />
      <Stat icon={<ChefHat className="size-3.5" aria-hidden />} label={recipeStatLabels.cook(recipeStats.cookCount)} text={`조리 ${recipeStats.cookCount}`} />
    </ul>
  );
}

function Stat({ icon, label, text }: { icon: ReactNode; label: string; text: string }) {
  return (
    <li aria-label={label} className="inline-flex items-center gap-1">
      {icon}
      <span aria-hidden>{text}</span>
    </li>
  );
}
