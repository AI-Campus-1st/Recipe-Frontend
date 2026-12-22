"use client";

import { useQuery } from "@tanstack/react-query";
import { meApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/queryKeys";
import { useAuth } from "@/features/auth/hooks";

/** `GET /me/summary` (등록·요리·받은 추천). Only runs for a signed-in account. */
export function useMySummary() {
  const { isAuthenticated } = useAuth();
  return useQuery({ queryKey: queryKeys.mySummary, queryFn: () => meApi.summary(), enabled: isAuthenticated });
}
