import type { RecipeGrade } from "@/lib/api/contracts";
import { cn } from "@/lib/cn";

/**
 * Grade badge (owner decision 2026-12-22, Muzli home): one pill with the full label "등급 S".
 * S = lime text on deep green (lime only on green), A = deep green on the soft green, B–D = the same pill as a quiet
 * neutral outline. `grade=null` (still tallied) reads "집계 중" in the outline style. The letter is always printed.
 */
const PILL_STYLES: Record<RecipeGrade, string> = {
  S: "bg-primary text-accent",
  A: "bg-primary-soft text-primary",
  B: "border border-border-strong text-body",
  C: "border border-border-strong text-body",
  D: "border border-border-strong text-body",
};

const BASE = "inline-flex shrink-0 items-center rounded-full px-2 py-1 text-caption leading-none font-bold whitespace-nowrap";

export function GradePill({ grade, pendingLabel, className }: { grade: RecipeGrade | null; pendingLabel?: string; className?: string }) {
  return (
    <span className={cn(BASE, grade ? PILL_STYLES[grade] : "border border-border-strong text-muted", className)}>
      {grade ? `등급 ${grade}` : pendingLabel}
    </span>
  );
}
