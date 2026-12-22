import { GradeSeal } from "@/components/GradeSeal";
import { cn } from "@/lib/cn";
import type { RecipeStats } from "@/lib/api/contracts";
import { recipeGradeLabel } from "@/services/recipeStats";
import { RECIPE_GRADE_PENDING_LABEL } from "./constants";

/** `등급 [S]` with the grade seal and the score in its label; `grade=null` reads "집계 중". Letter and text, never colour alone. */
export function RecipeGradeBadge({ recipeGrade, className }: { recipeGrade: Pick<RecipeStats, "grade" | "score">; className?: string }) {
  const { grade, score } = recipeGrade;
  return (
    <span
      role="img"
      aria-label={recipeGradeLabel(grade, score)}
      title={grade ? `점수 ${score}` : undefined}
      className={cn("inline-flex shrink-0 items-center gap-1 text-caption whitespace-nowrap", grade ? "text-muted" : "text-muted", className)}
    >
      {grade ? (
        <>
          등급 <GradeSeal grade={grade} />
        </>
      ) : (
        RECIPE_GRADE_PENDING_LABEL
      )}
    </span>
  );
}
