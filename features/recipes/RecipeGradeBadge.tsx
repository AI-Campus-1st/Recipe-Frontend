import { cn } from "@/lib/cn";
import type { RecipeStats } from "@/lib/api/contracts";
import { recipeGradeLabel } from "@/services/recipeStats";
import { RECIPE_GRADE_PENDING_LABEL, RECIPE_GRADE_STYLES } from "./constants";

/** `S`–`D` chip with the score in its label; `grade=null` reads "집계 중". Letter and text, never colour alone. */
export function RecipeGradeBadge({ recipeGrade, className }: { recipeGrade: Pick<RecipeStats, "grade" | "score">; className?: string }) {
  const { grade, score } = recipeGrade;
  return (
    <span
      role="img"
      aria-label={recipeGradeLabel(grade, score)}
      title={grade ? `점수 ${score}` : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-badge whitespace-nowrap",
        grade ? RECIPE_GRADE_STYLES[grade] : "bg-surface-soft text-muted ring-1 ring-inset ring-hairline",
        className,
      )}
    >
      {grade ? `등급 ${grade}` : RECIPE_GRADE_PENDING_LABEL}
    </span>
  );
}
