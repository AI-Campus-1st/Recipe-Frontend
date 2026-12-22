import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import { AuthGuard } from "@/features/auth/AuthGuard";
import { RecipesScreen } from "@/features/recipes/RecipesScreen";

/** 내 레시피 tab: needs an account. Guests browse recipes at `/explore`. */
export default function RecipesPage() {
  return (
    <AuthGuard gate="recipes">
      <Suspense fallback={<LoadingState />}>
        <RecipesScreen mine />
      </Suspense>
    </AuthGuard>
  );
}
