import { redirect } from "next/navigation";

/** The cook-mode screen is gone; old `/cook/...` links land on the 식단 tab. */
export default function CookRedirectPage() {
  redirect("/meals");
}
