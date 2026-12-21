import { AuthGuard } from "@/features/auth/AuthGuard";
import { HomeScreen } from "@/features/home/HomeScreen";
import { AUTH_ROUTES } from "@/lib/auth/constants";

export default function HomePage() {
  return (
    <AuthGuard guestRedirectTo={AUTH_ROUTES.recipes}>
      <HomeScreen />
    </AuthGuard>
  );
}
