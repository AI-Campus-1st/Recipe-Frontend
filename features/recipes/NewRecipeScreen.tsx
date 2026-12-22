"use client";

import { ClipboardPaste, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { ScreenHeader } from "@/components/ScreenHeader";
import { TextInput } from "@/components/TextInput";
import { useToast } from "@/components/Toast";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { DuplicateRecipeDetails } from "@/lib/api/contracts";
import { clearDraft, readDraft, saveDraft } from "@/lib/auth/prompts";
import { recipeTitle } from "@/lib/format";
import { useRequireAuth } from "@/features/auth/hooks";
import { useImportRecipe } from "./hooks";
import { SUPPORTED_SOURCES, validateRecipeUrl } from "./labels";
import { ManualRecipeModal } from "./ManualRecipeModal";

/** Typed values survive the login round trip and a forced re-login (session expiry) in this tab; cleared after a successful add. */
const DRAFT_NAME = "add-recipe";

/**
 * ＋ tab target (RECIPE-009): paste a link and let the AI build the recipe. Guests can type the link first; pressing
 * the button asks them to log in and the link is still here afterwards. Registering moves on to 내 레시피, where the
 * progress card and the review section wait. Manual input is the secondary path.
 */
export function NewRecipeScreen() {
  const router = useRouter();
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const importRecipe = useImportRecipe();
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<DuplicateRecipeDetails["existingRecipe"] | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [canPaste, setCanPaste] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);

  // Browser-only: the saved draft and the clipboard API are read after hydration so the server markup matches.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of browser storage */
    setUrl(readDraft(DRAFT_NAME)?.url ?? "");
    setCanPaste(typeof navigator !== "undefined" && typeof navigator.clipboard?.readText === "function");
    setDraftLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    if (draftLoaded && url) saveDraft(DRAFT_NAME, { url });
  }, [draftLoaded, url]);

  const changeUrl = (value: string) => {
    setUrl(value);
    setDuplicate(null);
    if (urlError) setUrlError(null);
  };

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) changeUrl(text);
      else toast.show({ type: "info", message: "클립보드가 비어 있어요." });
    } catch {
      toast.show({ type: "info", message: "클립보드를 읽지 못했어요. 링크를 직접 붙여넣어 주세요." });
    }
  };

  const register = () => {
    importRecipe.mutate(
      { url: url.trim() },
      {
        onSuccess: (recipe) => {
          // A soft-deleted recipe of the same source comes back as it was instead of a new import.
          toast.show({
            type: "success",
            message: recipe.status === "importing" ? "AI가 레시피를 분석하고 있어요. 끝나면 검토해 주세요." : "삭제했던 레시피를 다시 불러왔어요.",
          });
          clearDraft(DRAFT_NAME);
          router.push(`/recipes?highlight=${encodeURIComponent(recipe.id)}`);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.code === "duplicate_recipe") {
            setDuplicate((err.details as DuplicateRecipeDetails).existingRecipe);
            toast.show({ type: "info", message: "이미 저장된 레시피예요." });
            return;
          }
          if (err instanceof ApiError && err.fieldErrors.url) {
            setUrlError(err.fieldErrors.url);
            return;
          }
          // The link stays so the user can retry.
          toast.show({ type: "error", message: `레시피를 등록하지 못했어요. ${errorMessage(err)}` });
        },
      },
    );
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const error = validateRecipeUrl(url);
    setUrlError(error);
    if (error) return;
    requireAuth(register, { reason: "add-recipe" });
  };

  return (
    <>
      <ScreenHeader title="레시피 등록" back />
      <div className="page-x pt-6 pb-10">
        <h2 className="text-heading-lg text-ink">
          링크만 붙여넣으면
          <br />
          AI가 레시피로 만들어요
        </h2>
        <p className="mt-2 text-body-md text-muted">{SUPPORTED_SOURCES.join(" · ")} 지원</p>

        <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-3">
          <TextInput
            label="레시피 링크"
            required
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            value={url}
            onChange={(event) => changeUrl(event.target.value)}
            error={urlError}
          />
          {canPaste && (
            <Button variant="secondary" size="sm" className="self-start rounded-full" icon={<ClipboardPaste className="size-4" aria-hidden />} onClick={paste}>
              클립보드에서 붙여넣기
            </Button>
          )}
          {duplicate && (
            <div role="status" className="rounded-md border border-hairline bg-surface-soft p-3">
              <p className="text-body-md text-ink">
                이미 저장된 레시피예요: <strong>{recipeTitle(duplicate.title)}</strong>
              </p>
              <p className="mt-1 text-caption text-muted">수집 결과를 바꾸려면 기존 레시피에서 수정을 요청해 주세요.</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                onClick={() => router.push(`/recipes?highlight=${encodeURIComponent(duplicate.id)}`)}
              >
                기존 레시피 보기
              </Button>
            </div>
          )}
          <Button type="submit" size="lg" className="mt-2" icon={<Sparkles className="size-4" aria-hidden />} loading={importRecipe.isPending}>
            AI로 등록하기
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3 text-caption text-muted" role="separator">
          <span className="h-px flex-1 bg-hairline" />
          또는
          <span className="h-px flex-1 bg-hairline" />
        </div>
        <Button variant="secondary" size="lg" onClick={() => requireAuth(() => setManualOpen(true), { reason: "add-recipe" })} disabled={importRecipe.isPending}>
          직접 입력하기
        </Button>

        <ul className="mt-6 list-disc space-y-1 pl-5 text-body-md text-muted">
          <li>레시피 이름은 AI가 자동으로 정해요.</li>
          <li>분석은 보통 1분 안팎이에요. 끝나면 내 레시피에서 검토하고 저장해요.</li>
        </ul>
      </div>
      <ManualRecipeModal open={manualOpen} onClose={() => setManualOpen(false)} />
    </>
  );
}
