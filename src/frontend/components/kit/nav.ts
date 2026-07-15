import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  ClipboardCheck,
  School,
  Users,
  CalendarCheck2,
  GraduationCap,
  UserCog,
  BarChart3,
  FileSpreadsheet,
  CalendarRange,
  Settings,
  ScrollText,
  Trash2,
  Wallet,
  CalendarOff,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { isAdmin } from "@/stores/auth";

export type NavItem = {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  /** Khoảng cách nhóm phía trên (px) trong sidebar. */
  mt?: number;
  /** Chỉ admin thấy mục này. */
  adminOnly?: boolean;
};

/** Nguồn duy nhất các mục điều hướng của Điểm Danh. */
export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", to: "/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
  { key: "attendance", to: "/diem-danh", label: "Điểm danh", icon: ClipboardCheck, mt: 8 },
  { key: "classes", to: "/lop-hoc", label: "Lớp học", icon: School },
  { key: "students", to: "/hoc-sinh", label: "Học sinh", icon: Users },
  { key: "fees", to: "/hoc-phi", label: "Học phí", icon: Wallet },
  { key: "leaves", to: "/bao-nghi", label: "Báo nghỉ", icon: CalendarOff },
  { key: "sessions", to: "/buoi-diem-danh", label: "Buổi điểm danh", icon: CalendarCheck2 },
  { key: "teachers", to: "/giao-vien", label: "Giáo viên", icon: GraduationCap, adminOnly: true },
  { key: "assignments", to: "/phan-cong", label: "Phân công", icon: UserCog, adminOnly: true },
  { key: "reports", to: "/bao-cao", label: "Báo cáo", icon: BarChart3, mt: 8 },
  { key: "import", to: "/nhap-excel", label: "Nhập Excel", icon: FileSpreadsheet, adminOnly: true },
  { key: "terms", to: "/hoc-ky", label: "Học kỳ & Danh mục", icon: CalendarRange, adminOnly: true },
  { key: "audit", to: "/nhat-ky", label: "Nhật ký hoạt động", icon: ScrollText, adminOnly: true },
  { key: "trash", to: "/thung-rac", label: "Thùng rác", icon: Trash2, adminOnly: true },
  { key: "settings", to: "/cai-dat", label: "Cài đặt", icon: Settings, mt: 8 },
];

/** 4 tab dưới đáy mobile + FAB Điểm danh ở giữa. */
export const BOTTOM_TAB_KEYS = ["dashboard", "classes", "students", "settings"];
export const FAB_KEY = "attendance";

export function canSee(item: NavItem, user: SessionUser | null): boolean {
  return item.adminOnly ? isAdmin(user) : true;
}

/** Mục hiển thị theo quyền (dùng cho sidebar + command palette). */
export function visibleNav(user: SessionUser | null): NavItem[] {
  return NAV_ITEMS.filter((i) => canSee(i, user));
}

/** Các màn phụ gom vào sheet "Danh sách" trên mobile (loại 4 tab + FAB). */
export function listSheetNav(user: SessionUser | null): NavItem[] {
  const inBar = new Set([...BOTTOM_TAB_KEYS, FAB_KEY]);
  return NAV_ITEMS.filter((i) => canSee(i, user) && !inBar.has(i.key));
}
