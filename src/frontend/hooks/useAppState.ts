import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/apiClient";
import type { AppState } from "@/lib/types";

export const STATE_KEY = ["state"] as const;

/** Nạp toàn bộ dữ liệu (GET /api/state) — mọi màn dùng chung, mutation làm mới qua invalidateState(). */
export function useAppState() {
  return useQuery({
    queryKey: STATE_KEY,
    queryFn: () => api.get<AppState>("/state"),
    staleTime: 15_000,
  });
}

/** Hook trả hàm làm mới state sau khi ghi. */
export function useInvalidateState() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: STATE_KEY });
}
