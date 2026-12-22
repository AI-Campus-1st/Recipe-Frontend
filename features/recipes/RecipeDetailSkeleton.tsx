import { RecipeImage } from "@/components/RecipeCard";
import { ScreenHeader } from "@/components/ScreenHeader";
import type { RecipeSummary } from "@/lib/api/contracts";
import { recipeTitle } from "@/lib/format";

function Bar({ className }: { className: string }) {
  return <div aria-hidden className={`animate-pulse rounded-sm bg-surface-strong ${className}`} />;
}

/**
 * Detail screen placeholder with the layout of `RecipeView`. When the list already knows the recipe,
 * `summary` fills in the image and title right away and only the rest stays as bars.
 */
export function RecipeDetailSkeleton({ summary }: { summary?: RecipeSummary }) {
  const title = summary ? recipeTitle(summary.title) : "레시피 상세";
  return (
    <>
      <ScreenHeader title={title} back />
      <div role="status" aria-busy="true" aria-label="레시피를 불러오는 중" className="page-x flex flex-col gap-6 pt-4">
        <section>
          {summary ? (
            <RecipeImage src={summary.imageUrl} alt={title} width={640} height={400} priority className="aspect-[16/10] w-full rounded-lg" />
          ) : (
            <div aria-hidden className="aspect-[16/10] w-full animate-pulse rounded-lg bg-surface-strong" />
          )}
          {summary ? <h2 className="mt-4 text-heading-lg text-ink">{title}</h2> : <Bar className="mt-4 h-8 w-2/3" />}
          <div className="mt-2 flex gap-2">
            <Bar className="h-6 w-16" />
            <Bar className="h-6 w-20" />
          </div>
        </section>
        <section className="flex flex-col gap-3">
          <Bar className="h-5 w-24" />
          {[0, 1, 2].map((i) => (
            <Bar key={i} className="h-12 w-full" />
          ))}
        </section>
        <section className="flex flex-col gap-3">
          <Bar className="h-5 w-16" />
          {[0, 1, 2, 3].map((i) => (
            <Bar key={i} className="h-8 w-full" />
          ))}
        </section>
      </div>
    </>
  );
}
