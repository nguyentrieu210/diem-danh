// DTO frontend Điểm Danh — khớp mapper backend (src/worker/lib/map.ts) + GET /api/state.
// Đây là nguồn chốt shape UI. camelCase.

export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export type LearningStatus = "dang_hoc" | "nghi" | "chuyen_truong";
export type SessionStatus = "open" | "submitted" | "locked";
export type AssignmentRole = "chu_nhiem" | "bo_mon";
export type TeacherRole = "admin" | "teacher";
export type Gender = "Nam" | "Nữ" | "Khác";
export type TermName = "HK1" | "HK2";
export type ClassStatus = "active" | "archived";

/** Người dùng phiên — khớp AuthUser backend (không bao giờ có password_hash). */
export type SessionUser = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  appRole: TeacherRole;
  status: string;
};

export type Teacher = {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  subjects: string;
  role: TeacherRole;
  isActive: boolean;
  avatarUrl: string;
};

export type ClassRecord = {
  id: string;
  code: string;
  name: string;
  grade: number;
  schoolYear: string;
  homeroomTeacherId: string;
  room: string;
  status: ClassStatus;
  updatedAt: string;
};

export type ClassHistoryItem = {
  id: string;
  fromClassId: string;
  toClassId: string;
  movedAt: string;
  movedBy: string;
  note: string;
};

export type Student = {
  id: string;
  code: string;
  name: string;
  classId: string;
  status: AttendanceStatus;
  learningStatus: LearningStatus;
  note: string;
  guardian: string;
  guardianName: string;
  birthday: string;
  gender: Gender;
  avatarUrl: string;
  classHistory?: ClassHistoryItem[];
};

export type Assignment = {
  id: string;
  classId: string;
  teacherId: string;
  role: AssignmentRole;
  subject: string;
};

export type SessionCounts = {
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
};

export type SessionRecord = {
  id: string;
  classId: string;
  date: string;
  label: string;
  status: SessionStatus;
  createdBy: string;
  updatedAt: string;
  note: string;
  counts: SessionCounts;
};

export type Term = {
  id: string;
  schoolYear: string;
  name: TermName;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
};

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

export type ImportRun = {
  id: string;
  fileName: string;
  total: number;
  imported: number;
  skipped: number;
  createdAt: string;
};

export type FeeStatus = "unpaid" | "paid" | "partial" | "waived";
export type LeaveStatus = "reported" | "made_up" | "cancelled";

/** 1 dòng = 1 HS ghi danh 1 lớp, kèm học phí lớp đó (mô hình trung tâm nhiều-nhiều). */
export type Enrollment = {
  id: string;
  studentId: string;
  classId: string;
  feeStatus: FeeStatus;
  feeAmount: number;
  feeNote: string;
  status: "active" | "left";
  joinedAt: string;
  studentName: string;
  studentCode: string;
  className: string;
  classCode: string;
};

export type Leave = {
  id: string;
  studentId: string;
  classId: string;
  leaveDate: string;
  makeupDate: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  studentName: string;
  className: string;
};

/** GET /api/state — nạp 1 lần toàn bộ dữ liệu phạm vi user. */
export type AppState = {
  teachers: Teacher[];
  classes: ClassRecord[];
  students: Student[];
  assignments: Assignment[];
  sessions: SessionRecord[];
  terms: Term[];
  settings: SchoolSettings;
  imports: ImportRun[];
  enrollments: Enrollment[];
  leaves: Leave[];
  audit: string[];
  me: SessionUser;
  today: string;
};

/** Một dòng trong lưới điểm danh — GET /api/sessions/:id/attendance. */
export type AttendanceItem = {
  studentId: string;
  name: string;
  code: string;
  status: AttendanceStatus;
  note: string;
  minutesLate: number;
};

export type AttendancePayload = {
  session: SessionRecord;
  items: AttendanceItem[];
};

/** GET /api/reports/dashboard */
export type DashboardReport = {
  classesNotMarked: number;
  absentToday: number;
  sessionsMarkedToday: number;
  warnCount: number;
  warnStudents: Array<{ id: string; name: string; count: number }>;
  trend: Array<{ date: string; rate: number }>;
};

/** GET /api/reports/attendance */
export type AttendanceReportRow = {
  studentId: string;
  code: string;
  name: string;
  classId: string;
  className: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  rate: number;
  warn: boolean;
};

export type AttendanceReport = {
  rows: AttendanceReportRow[];
  threshold: number;
  from: string | null;
  to: string | null;
};

/** GET /api/audit */
export type AuditItem = {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  ip: string;
  createdAt: string;
};

export type AuditPage = {
  items: AuditItem[];
  total: number;
  limit: number;
  offset: number;
};

/** GET /api/notifications */
export type AppNotification = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
};

export type NotificationsPayload = {
  items: AppNotification[];
  unread: number;
};

/** POST /api/files */
export type FileUploadResult = { key: string; url: string };
