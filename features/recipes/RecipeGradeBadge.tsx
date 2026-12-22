import { GradePill } from "@/components/GradePill";
import type { RecipeStats } from "@/lib/api/contracts";
import { recipeGradeLabel } from "@/services/recipeStats";
import { RECIPE_GRADE_PENDING_LABEL } from "./constants";

/** The grade pill with the score in its accessible name; `grade=null` reads "집계 중". Letter and text, never colour alone. */
export function RecipeGradeBadge({ recipeGrade, className }: { recipeGrade: Pick<RecipeStats, "grade" | "score">; className?: string }) {
  const { grade, score } = recipeGrade;
  return (
    <span role="img" aria-label={recipeGradeLabel(grade, score)} title={grade ? `점수 ${score}` : undefined} className="inline-flex">
      <GradePill grade={grade} pendingLabel={RECIPE_GRADE_PENDING_LABEL} className={className} />
    </span>
  );
}
