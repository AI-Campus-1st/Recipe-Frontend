import { AuthGuard } from "@/features/auth/AuthGuard";
import { ShoppingScreen } from "@/features/shopping/ShoppingScreen";

export default function ShoppingPage() {
  return (
    <AuthGuard>
      <ShoppingScreen />
    </AuthGuard>
  );
}
