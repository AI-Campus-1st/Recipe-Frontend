import { AuthGuard } from "@/features/auth/AuthGuard";
import { MyScreen } from "@/features/my/MyScreen";

export default function MyPage() {
  return (
    <AuthGuard gate="my">
      <MyScreen />
    </AuthGuard>
  );
}
