import type { AttendanceStatus, LearningStatus, SessionStatus, TermName, Gender, FeeStatus, LeaveStatus } from "@/lib/types";

/* ===========================================================================
 * NGÀY — lưu ISO (yyyy-mm-dd), hiển thị dd/MM/yyyy.
 * ========================================================================= */

export function formatDateVN(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.slice(0, 10);
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** dd/MM. Dùng cho nhãn trục biểu đồ ngắn. */
export function formatDayMonth(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : iso;
}

/** ISO datetime → dd/MM/yyyy HH:mm. */
export function formatDateTimeVN(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = iso.slice(0, 16).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : formatDateVN(iso);
}

/* ===========================================================================
 * SĐT — nhóm chữ số kiểu VN (0xxx xxx xxx).
 * ========================================================================= */

export function formatPhone(p: string | null | undefined): string {
  const digits = String(p ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  if (digits.length === 11) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  return digits;
}

/* ===========================================================================
 * SỐ / % — tabular.
 * ========================================================================= */

/** Tỷ lệ phần trăm (0..100), làm tròn 1 chữ số. mẫu 0 → 0. */
export function pct(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function formatPct(value: number): string {
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

export function initials(name: string | null | undefined): string {
  return (
    (name ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "?"
  );
}

/** Bỏ dấu tiếng Việt (tìm không dấu trong combobox / cmdk). */
export function deburr(s: string): string {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

/* ===========================================================================
 * TRẠNG THÁI ĐIỂM DANH.
 * ========================================================================= */

export const ATTENDANCE_ORDER: AttendanceStatus[] = ["present", "late", "absent", "excused"];

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: "Có mặt",
  late: "Đi trễ",
  absent: "Vắng KP",
  excused: "Vắng CP",
};

/** Nhãn dài (dùng trong menu/tooltip). */
export const ATTENDANCE_LABELS_LONG: Record<AttendanceStatus, string> = {
  present: "Có mặt",
  late: "Đi trễ",
  absent: "Vắng không phép",
  excused: "Vắng có phép",
};

/** Tông màu (nền mờ + chữ) cho badge trạng thái điểm danh. */
export const ATTENDANCE_TONE: Record<AttendanceStatus, string> = {
  present: "bg-success/12 text-success",
  late: "bg-warning/15 text-warning",
  absent: "bg-danger/12 text-danger",
  excused: "bg-info/12 text-info",
};

/** Màu nút chọn (nền đặc) khi trạng thái đang active — dùng ở lưới điểm danh. */
export const ATTENDANCE_SOLID: Record<AttendanceStatus, string> = {
  present: "bg-success text-white border-success",
  late: "bg-warning text-white border-warning",
  absent: "bg-danger text-white border-danger",
  excused: "bg-info text-white border-info",
};

export function attendanceLabel(s: AttendanceStatus): string {
  return ATTENDANCE_LABELS[s] ?? s;
}

/** Vắng (tính chuyên cần): absent + excused. */
export function isAbsentLike(s: AttendanceStatus): boolean {
  return s === "absent" || s === "excused";
}

/* ===========================================================================
 * TRẠNG THÁI HỌC TẬP HỌC SINH.
 * ========================================================================= */

export const LEARNING_LABELS: Record<LearningStatus, string> = {
  dang_hoc: "Đang học",
  nghi: "Nghỉ học",
  chuyen_truong: "Chuyển trường",
};

export const LEARNING_TONE: Record<LearningStatus, string> = {
  dang_hoc: "bg-success/12 text-success",
  nghi: "bg-muted text-muted-foreground",
  chuyen_truong: "bg-warning/15 text-warning",
};

export const LEARNING_OPTIONS: Array<{ value: LearningStatus; label: string }> = [
  { value: "dang_hoc", label: "Đang học" },
  { value: "nghi", label: "Nghỉ học" },
  { value: "chuyen_truong", label: "Chuyển trường" },
];

/* ===========================================================================
 * TRẠNG THÁI BUỔI ĐIỂM DANH.
 * ========================================================================= */

export const SESSION_LABELS: Record<SessionStatus, string> = {
  open: "Đang mở",
  submitted: "Đã nộp",
  locked: "Đã khóa",
};

export const SESSION_TONE: Record<SessionStatus, string> = {
  open: "bg-primary/12 text-primary",
  submitted: "bg-success/12 text-success",
  locked: "bg-locked/15 text-locked",
};

/* ===========================================================================
 * KHÁC.
 * ========================================================================= */

export const GENDER_OPTIONS: Gender[] = ["Nam", "Nữ", "Khác"];

export const TERM_LABELS: Record<TermName, string> = {
  HK1: "Học kỳ 1",
  HK2: "Học kỳ 2",
};

/* ===========================================================================
 * TIỀN VND — số nguyên đồng → "1.234.567 đ".
 * ========================================================================= */

export function formatVND(n: number | null | undefined): string {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.trunc(n) : 0;
  return `${v.toLocaleString("vi-VN")} đ`;
}

/** Chuỗi người dùng gõ → số nguyên đồng ≥ 0. */
export function parseVND(s: string): number {
  const digits = String(s ?? "").replace(/[^\d]/g, "");
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? n : 0;
}

/* ===========================================================================
 * HỌC PHÍ (ghi danh) + BÁO NGHỈ.
 * ========================================================================= */

export const FEE_STATUS_LABELS: Record<FeeStatus, string> = {
  unpaid: "Chưa đóng",
  paid: "Đã đóng",
  partial: "Đóng 1 phần",
  waived: "Miễn",
};

export const FEE_STATUS_TONE: Record<FeeStatus, string> = {
  unpaid: "bg-danger/12 text-danger",
  paid: "bg-success/12 text-success",
  partial: "bg-warning/15 text-warning",
  waived: "bg-muted text-muted-foreground",
};

export const FEE_STATUS_OPTIONS: Array<{ value: FeeStatus; label: string }> = [
  { value: "unpaid", label: "Chưa đóng" },
  { value: "paid", label: "Đã đóng" },
  { value: "partial", label: "Đóng 1 phần" },
  { value: "waived", label: "Miễn" },
];

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  reported: "Đã báo",
  made_up: "Đã bù",
  cancelled: "Đã hủy",
};

export const LEAVE_STATUS_TONE: Record<LeaveStatus, string> = {
  reported: "bg-warning/15 text-warning",
  made_up: "bg-success/12 text-success",
  cancelled: "bg-muted text-muted-foreground",
};
