import { AuthGuard } from "@/features/auth/AuthGuard";
import { NewRecipeScreen } from "@/features/recipes/NewRecipeScreen";

export default function NewRecipePage() {
  return (
    <AuthGuard gate="add">
      <NewRecipeScreen />
    </AuthGuard>
  );
}
