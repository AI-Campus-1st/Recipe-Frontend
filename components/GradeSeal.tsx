import type { RecipeGrade } from "@/lib/api/contracts";
import { cn } from "@/lib/cn";

/**
 * Grade seal (#26): the product's signature mark. A square tile with the letter; S = lime letter on deep green
 * (lime only on green), A = deep green on the soft green. B–D stay quiet (muted on the neutral fill).
 * The letter is always printed, so colour is never the only cue.
 */
const SEAL_STYLES: Record<RecipeGrade, string> = {
  S: "bg-primary text-accent",
  A: "bg-primary-soft text-primary",
  B: "bg-surface-soft text-body",
  C: "bg-surface-soft text-muted",
  D: "bg-surface-soft text-muted",
};

export function GradeSeal({ grade, className }: { grade: RecipeGrade; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-caption leading-none font-bold", SEAL_STYLES[grade], className)}
    >
      {grade}
    </span>
  );
}
