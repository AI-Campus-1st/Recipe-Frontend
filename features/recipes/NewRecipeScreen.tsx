"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AddRecipeModal } from "./AddRecipeModal";

/** ＋ tab target. Hosts the existing add-recipe form until the dedicated register flow replaces it. */
export function NewRecipeScreen() {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <>
      <ScreenHeader title="레시피 등록" back />
      <AddRecipeModal
        open={open}
        onClose={() => {
          setOpen(false);
          router.replace("/recipes");
        }}
      />
    </>
  );
}
