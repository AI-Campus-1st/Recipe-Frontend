import { Suspense } from "react";
import { LoadingState } from "@/components/States";
import { SignupScreen } from "@/features/auth/SignupScreen";

export default function SignupPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <SignupScreen />
    </Suspense>
  );
}
