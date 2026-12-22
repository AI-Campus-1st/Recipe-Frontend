"use client";

import { ThumbsUp } from "lucide-react";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { errorMessage } from "@/lib/api/client";
import type { Recipe } from "@/lib/api/contracts";
import { canLikeRecipe } from "@/services/recipeStats";
import { usePendingAction, useRequireAuth } from "@/features/auth/hooks";
import { useRecipeLike } from "./hooks";

/**
 * Like toggle. Guests are sent to the login sheet and continue after login; the owner cannot recommend their own recipe.
 * Cooking is not a toggle any more: it follows the records made with `요리 완료 · 기록하기` (RECIPE-007).
 */
export function RecipeReactionButtons({ recipe }: { recipe: Recipe }) {
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const recipeLike = useRecipeLike(recipe.id);
  const liked = recipe.me?.liked ?? false;
  const likeAllowed = canLikeRecipe(recipe);
  // After login the cached guest copy has `me: null`; wait for the refetched one before continuing a pending tap.
  const viewerLoaded = !!recipe.me;

  const likeError = (err: unknown) => toast.show({ type: "error", message: `추천하지 못했어요. ${errorMessage(err)}` });
  const toggleLike = () =>
    requireAuth(() => recipeLike.mutate(!liked, { onError: likeError }), { reason: "like", pending: { key: "like" } });

  // A guest's tap continues after login: it sets the state they asked for (not a toggle), unless it already holds.
  usePendingAction("like", () => {
    if (likeAllowed && !liked) recipeLike.mutate(true, { onError: likeError });
  }, viewerLoaded);

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={liked ? "primary" : "secondary"}
        icon={<ThumbsUp className="size-4" aria-hidden />}
        aria-pressed={liked}
        disabled={!likeAllowed || recipeLike.isPending}
        onClick={toggleLike}
      >
        {liked ? "추천함" : "추천하기"}
      </Button>
      {!likeAllowed && <p className="text-caption text-muted">내가 올린 레시피는 추천할 수 없어요.</p>}
    </div>
  );
}
