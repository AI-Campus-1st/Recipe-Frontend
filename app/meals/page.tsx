import { MealsTab } from "@/features/meals/MealsTab";
import { WeeklyScreen } from "@/features/meal-plans/WeeklyScreen";

/** 식단 tab, 캘린더 side. Mounts the weekly screen until the month calendar (UI-009) replaces it. */
export default function MealsPage() {
  return (
    <MealsTab view="calendar">
      <WeeklyScreen />
    </MealsTab>
  );
}
