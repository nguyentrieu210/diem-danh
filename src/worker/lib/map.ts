// Chuyển đổi row DB (snake_case tiếng Anh) ↔ DTO frontend (camelCase, khớp App.tsx demo).
// Frontend là nguồn chốt shape (giữ nguyên UI); backend map qua lại.

export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export type LearningStatus = "dang_hoc" | "nghi" | "chuyen_truong";
export type SessionStatusVN = "open" | "submitted" | "locked";
export type AssignmentRoleVN = "chu_nhiem" | "bo_mon";
export type TeacherRoleVN = "admin" | "teacher";
export type GenderVN = "Nam" | "Nữ" | "Khác";

export const ATTENDANCE_STATUSES: AttendanceStatus[] = ["present", "late", "absent", "excused"];

// ---- gender ----
export function genderToVN(g: unknown): GenderVN | "" {
  return g === "male" ? "Nam" : g === "female" ? "Nữ" : g === "other" ? "Khác" : "";
}
export function genderFromVN(g: string | null | undefined): "male" | "female" | "other" | null {
  return g === "Nam" ? "male" : g === "Nữ" ? "female" : g === "Khác" ? "other" : null;
}

// ---- student learning status ----
export function learningToDb(s: string): "active" | "inactive" | "transferred" {
  return s === "nghi" ? "inactive" : s === "chuyen_truong" ? "transferred" : "active";
}
export function learningFromDb(s: unknown): LearningStatus {
  return s === "inactive" ? "nghi" : s === "transferred" || s === "graduated" ? "chuyen_truong" : "dang_hoc";
}

// ---- assignment role ----
export function assignmentRoleToDb(r: string): "homeroom" | "subject" {
  return r === "chu_nhiem" ? "homeroom" : "subject";
}
export function assignmentRoleFromDb(r: unknown): AssignmentRoleVN {
  return r === "homeroom" ? "chu_nhiem" : "bo_mon";
}

// ---- teacher role ----
export function teacherRoleToDb(r: string): "admin" | "subject_teacher" {
  return r === "admin" ? "admin" : "subject_teacher";
}
export function teacherRoleFromDb(r: unknown): TeacherRoleVN {
  return r === "admin" ? "admin" : "teacher";
}

// ---- session status ----
export function sessionStatusFromDb(s: unknown): SessionStatusVN {
  return s === "locked" ? "locked" : s === "open" ? "open" : "submitted"; // approved → submitted
}
export function sessionStatusToDb(s: string): "open" | "submitted" | "locked" {
  return s === "locked" ? "locked" : s === "submitted" ? "submitted" : "open";
}

// ---------- Row types (chỉ khai cột dùng tới) ----------
export type UserRow = {
  id: string; email: string; full_name: string; phone: string | null;
  role: string; status: string; teacher_code: string | null; subjects: string | null;
  avatar_key?: string | null;
};
export type ClassRow = {
  id: string; code: string; name: string; grade: number; school_year: string;
  status: string; room: string | null; homeroom_teacher_id: string | null; updated_at: string;
};
export type StudentRow = {
  id: string; student_code: string; full_name: string; class_id: string;
  date_of_birth: string | null; gender: string | null; guardian_name: string | null;
  guardian_phone: string | null; status: string; note: string | null;
  avatar_key?: string | null;
};
export type AssignmentRow = { class_id: string; user_id: string; role: string; subject: string | null };
export type SessionRow = {
  id: string; class_id: string; session_date: string; label: string | null; shift: string;
  status: string; created_by: string | null; teacher_id: string | null; note: string | null; updated_at: string;
};
export type TermRow = {
  id: string; name: string; school_year: string; start_date: string; end_date: string; status: string;
};
export type TransferRow = {
  id: string; from_class_id: string | null; to_class_id: string | null; moved_at: string; moved_by: string | null; note: string | null;
};

// ---------- DTO mappers ----------
export function mapTeacher(r: UserRow) {
  return {
    id: r.id,
    code: r.teacher_code ?? "",
    name: r.full_name,
    phone: r.phone ?? "",
    email: r.email,
    subjects: r.subjects ?? "",
    role: teacherRoleFromDb(r.role),
    isActive: r.status === "active",
    avatarUrl: r.avatar_key ? `/api/files/${r.avatar_key}` : "",
  };
}

export function mapClass(r: ClassRow) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    grade: r.grade,
    schoolYear: r.school_year,
    homeroomTeacherId: r.homeroom_teacher_id ?? "",
    room: r.room ?? "",
    status: r.status === "archived" ? "archived" : "active",
    updatedAt: r.updated_at,
  };
}

export function mapStudent(r: StudentRow, todayStatus: AttendanceStatus, history?: TransferRow[]) {
  return {
    id: r.id,
    code: r.student_code,
    name: r.full_name,
    classId: r.class_id,
    status: todayStatus,
    learningStatus: learningFromDb(r.status),
    note: r.note ?? "",
    guardian: r.guardian_phone ?? "",
    guardianName: r.guardian_name ?? "",
    birthday: r.date_of_birth ?? "",
    gender: genderToVN(r.gender) || "Khác",
    avatarUrl: r.avatar_key ? `/api/files/${r.avatar_key}` : "",
    ...(history && history.length
      ? {
          classHistory: history.map((h) => ({
            id: h.id,
            fromClassId: h.from_class_id ?? "",
            toClassId: h.to_class_id ?? "",
            movedAt: h.moved_at,
            movedBy: h.moved_by ?? "",
            note: h.note ?? "",
          })),
        }
      : {}),
  };
}

export function mapAssignment(r: AssignmentRow & { id?: string }) {
  return {
    id: r.id ?? `${r.class_id}-${r.user_id}-${r.role}`,
    classId: r.class_id,
    teacherId: r.user_id,
    role: assignmentRoleFromDb(r.role),
    subject: r.subject ?? "",
  };
}

export function mapSession(r: SessionRow) {
  return {
    id: r.id,
    classId: r.class_id,
    date: r.session_date,
    label: r.label ?? r.shift,
    status: sessionStatusFromDb(r.status),
    createdBy: r.created_by ?? r.teacher_id ?? "",
    updatedAt: r.updated_at,
    note: r.note ?? "",
  };
}

export function mapTerm(r: TermRow) {
  return {
    id: r.id,
    schoolYear: r.school_year,
    name: r.name === "HK2" ? "HK2" : "HK1",
    startDate: r.start_date,
    endDate: r.end_date,
    isCurrent: r.status === "active",
  };
}

// ---------- Settings ----------
export type SchoolSettings = {
  schoolName: string;
  schoolYear: string;
  autoLockTime: string;
  lateAfterMinutes: number;
  absenceAlertThreshold: number;
  allowTeacherEdit: boolean;
  notifyGuardian: boolean;
  studentPrefix: string;
  teacherPrefix: string;
  classPrefix: string;
  rooms: string[];
  shifts: string[];
  absenceReasons: string[];
};

// ---------- Ghi danh + học phí (v0.4 trung tâm) ----------
export type EnrollmentRow = {
  id: string; student_id: string; class_id: string;
  fee_status: string; fee_amount: number; fee_note: string | null; status: string; joined_at: string;
};
export function mapEnrollment(r: EnrollmentRow, extra?: { studentName?: string; studentCode?: string; className?: string; classCode?: string }) {
  return {
    id: r.id,
    studentId: r.student_id,
    classId: r.class_id,
    feeStatus: (["unpaid", "paid", "partial", "waived"].includes(r.fee_status) ? r.fee_status : "unpaid") as "unpaid" | "paid" | "partial" | "waived",
    feeAmount: r.fee_amount ?? 0,
    feeNote: r.fee_note ?? "",
    status: r.status === "left" ? "left" : "active",
    joinedAt: r.joined_at,
    studentName: extra?.studentName ?? "",
    studentCode: extra?.studentCode ?? "",
    className: extra?.className ?? "",
    classCode: extra?.classCode ?? "",
  };
}

export type LeaveRow = {
  id: string; student_id: string; class_id: string | null;
  leave_date: string; makeup_date: string | null; reason: string | null; status: string; created_at: string;
};
export function mapLeave(r: LeaveRow, extra?: { studentName?: string; className?: string }) {
  return {
    id: r.id,
    studentId: r.student_id,
    classId: r.class_id ?? "",
    leaveDate: r.leave_date,
    makeupDate: r.makeup_date ?? "",
    reason: r.reason ?? "",
    status: (["reported", "made_up", "cancelled"].includes(r.status) ? r.status : "reported") as "reported" | "made_up" | "cancelled",
    createdAt: r.created_at,
    studentName: extra?.studentName ?? "",
    className: extra?.className ?? "",
  };
}

export const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: "Trường THPT Demo",
  schoolYear: "2026-2027",
  autoLockTime: "10:30",
  lateAfterMinutes: 15,
  absenceAlertThreshold: 3,
  allowTeacherEdit: true,
  notifyGuardian: false,
  studentPrefix: "HS",
  teacherPrefix: "GV",
  classPrefix: "",
  rooms: ["P.201", "P.202", "P.203", "P.301", "P.302"],
  shifts: ["Sáng - Ca 1", "Sáng - Ca 2", "Chiều - Ca 1", "Chiều - Ca 2", "Tối - Ca 1", "Tối - Ca 2"],
  absenceReasons: ["Ốm", "Việc gia đình", "Khám bệnh", "Không phép", "Đi trễ xe"],
};
