import { redirect } from "next/navigation";

/** Old URL of the shopping list; it is the 장보기 side of the 식단 tab now. */
export default function ShoppingPage() {
  redirect("/meals/shopping");
}
