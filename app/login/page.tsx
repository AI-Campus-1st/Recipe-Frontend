import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import { LoginScreen } from "@/features/auth/LoginScreen";

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <LoginScreen />
    </Suspense>
  );
}
