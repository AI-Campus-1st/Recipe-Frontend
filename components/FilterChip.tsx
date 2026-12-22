import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FilterChipProps {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

/** Toggle chip (44px touch target) for filters and quick sorts. The selection is `aria-pressed`, not colour alone. */
export function FilterChip({ selected, onClick, children, className }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "min-h-11 shrink-0 rounded-full border px-4 text-label",
        selected ? "border-secondary bg-primary-soft font-semibold text-ink" : "border-hairline bg-canvas text-body",
        className,
      )}
    >
      {children}
    </button>
  );
}
