"use client";

import { useAuth } from "@/features/auth/hooks";
import { GuestHome } from "./GuestHome";
import { HomeScreen } from "./HomeScreen";

export function HomeEntry() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <HomeScreen /> : <GuestHome />;
}
