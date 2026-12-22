import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Deep-green top field with the curved lower edge (home, 식단 tab, gates). The curve is an ellipse wider than the frame,
 * so only its flattened middle shows. `pb` leaves room for a card that overlaps the edge.
 */
export function GreenField({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={cn("relative isolate overflow-hidden text-on-primary", className ?? "pb-14")}>
      <div aria-hidden className="absolute inset-y-0 -inset-x-24 -z-10 rounded-[0_0_50%_50%/0_0_56px_56px] bg-primary" />
      {children}
    </section>
  );
}
