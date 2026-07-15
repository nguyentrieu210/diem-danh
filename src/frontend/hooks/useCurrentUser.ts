import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/apiClient";
import { useAuthStore } from "@/stores/auth";
import type { SessionUser } from "@/lib/types";

/**
 * Boot: gọi GET /api/auth/me (cookie). Có phiên → setUser; 401 → onUnauthorized (đã xử lý trong apiClient).
 * Gọi 1 lần ở App root. Trả { user, ready }.
 */
export function useCurrentUser() {
  const user = useAuthStore((s) => s.user);
  const ready = useAuthStore((s) => s.ready);
  const setUser = useAuthStore((s) => s.setUser);
  const setReady = useAuthStore((s) => s.setReady);

  const query = useQuery({
    queryKey: ["auth", "me"],
    queryFn: () => api.get<{ user: SessionUser }>("/auth/me"),
    enabled: !ready,
    retry: false,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (query.isSuccess && query.data?.user) setUser(query.data.user);
    else if (query.isError) setReady(true); // apiClient.onUnauthorized đã xóa user
  }, [query.isSuccess, query.isError, query.data, setUser, setReady]);

  return { user, ready };
}
