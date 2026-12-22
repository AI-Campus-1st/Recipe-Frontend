import { MealsTab } from "@/features/meals/MealsTab";
import { ShoppingScreen } from "@/features/shopping/ShoppingScreen";

/** 식단 tab, 장보기 side. Mounts the weekly shopping list until the date-range list (UI-010) replaces it. */
export default function MealsShoppingPage() {
  return (
    <MealsTab view="shopping">
      <ShoppingScreen />
    </MealsTab>
  );
}
