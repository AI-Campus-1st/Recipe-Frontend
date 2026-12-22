import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";

/** Public recipe browsing: search, quick chips and the filter sheet (RECIPE-008). */
export default function ExplorePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <RecipesScreen />
    </Suspense>
  );
}
