import { create } from "zustand";
import type { SessionUser } from "@/lib/types";

/** Phiên bằng cookie — không lưu token. Chỉ giữ user + trạng thái sẵn sàng. */
type AuthState = {
  user: SessionUser | null;
  ready: boolean;
  sessionExpired: boolean;
  setUser: (u: SessionUser | null) => void;
  setReady: (v: boolean) => void;
  logout: () => void;
  /** Bị 401: xóa user; chỉ báo "hết phiên" nếu TRƯỚC đó đang đăng nhập (tránh toast lúc boot). */
  onUnauthorized: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  ready: false,
  sessionExpired: false,
  setUser: (user) => set({ user, ready: true, sessionExpired: false }),
  setReady: (ready) => set({ ready }),
  logout: () => set({ user: null, ready: true, sessionExpired: false }),
  onUnauthorized: () => set((s) => ({ user: null, ready: true, sessionExpired: s.user != null })),
}));

/** appRole === "admin". */
export function isAdmin(user: SessionUser | null): boolean {
  return user?.appRole === "admin";
}
