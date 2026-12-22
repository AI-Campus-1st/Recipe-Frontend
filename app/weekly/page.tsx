import { redirect } from "next/navigation";

/** Old URL of the weekly meal screen; the 식단 tab (calendar) replaced it. */
export default function WeeklyPage() {
  redirect("/meals");
}
