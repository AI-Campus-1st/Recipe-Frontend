"use client";

import { ChefHat, ThumbsUp } from "lucide-react";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { errorMessage } from "@/lib/api/client";
import type { Recipe } from "@/lib/api/contracts";
import { canLikeRecipe } from "@/services/recipeStats";
import { useRequireAuth } from "@/features/auth/hooks";
import { useRecipeCook, useRecipeLike } from "./hooks";

/** Like and cooked toggles. Guests are sent to the login screen (with `next`); the owner cannot recommend their own recipe. */
export function RecipeReactionButtons({ recipe }: { recipe: Recipe }) {
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const recipeLike = useRecipeLike(recipe.id);
  const recipeCook = useRecipeCook(recipe.id);
  const liked = recipe.me?.liked ?? false;
  const cooked = recipe.me?.cooked ?? false;
  const likeAllowed = canLikeRecipe(recipe);

  const toggleLike = () =>
    requireAuth(() =>
      recipeLike.mutate(!liked, { onError: (err) => toast.show({ type: "error", message: `추천하지 못했어요. ${errorMessage(err)}` }) }),
    );
  const toggleCook = () =>
    requireAuth(() =>
      recipeCook.mutate(!cooked, { onError: (err) => toast.show({ type: "error", message: `조리 표시를 바꾸지 못했어요. ${errorMessage(err)}` }) }),
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 [&>*]:flex-1">
        <Button
          variant={liked ? "primary" : "secondary"}
          icon={<ThumbsUp className="size-4" aria-hidden />}
          aria-pressed={liked}
          disabled={!likeAllowed || recipeLike.isPending}
          onClick={toggleLike}
        >
          {liked ? "추천함" : "추천하기"}
        </Button>
        <Button
          variant={cooked ? "primary" : "secondary"}
          icon={<ChefHat className="size-4" aria-hidden />}
          aria-pressed={cooked}
          disabled={recipeCook.isPending}
          onClick={toggleCook}
        >
          {cooked ? "조리함 ✓" : "조리했어요"}
        </Button>
      </div>
      {!likeAllowed && <p className="text-caption text-muted">내가 올린 레시피는 추천할 수 없어요.</p>}
    </div>
  );
}
