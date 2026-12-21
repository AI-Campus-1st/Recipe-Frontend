import { AuthGuard } from "@/features/auth/AuthGuard";
import { WeeklyScreen } from "@/features/meal-plans/WeeklyScreen";

export default function WeeklyPage() {
  return (
    <AuthGuard>
      <WeeklyScreen />
    </AuthGuard>
  );
}
