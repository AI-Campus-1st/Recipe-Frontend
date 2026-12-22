import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

interface RatingStarsProps {
  rating: number;
  /** `on-primary`: lime stars for the deep-green hero; default: amber on paper/white. */
  tone?: "default" | "on-primary";
  className?: string;
}

/** Five SVG stars (1–5), read as `별점 n점` by screen readers. Replaces the ★ text glyphs. */
export function RatingStars({ rating, tone = "default", className }: RatingStarsProps) {
  return (
    <span role="img" aria-label={`별점 ${rating}점`} className={cn("inline-flex items-center gap-1", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(
            "size-4",
            n <= rating
              ? tone === "on-primary"
                ? "fill-accent text-accent"
                : "fill-warning text-warning"
              : tone === "on-primary"
                ? "fill-white/25 text-white/25"
                : "fill-surface-strong text-surface-strong",
          )}
          
        />
      ))}
    </span>
  );
}
