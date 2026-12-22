import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";

/** Public recipe browsing. Temporarily the same list as before; ranking and filters follow in later issues. */
export default function ExplorePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <RecipesScreen />
    </Suspense>
  );
}
