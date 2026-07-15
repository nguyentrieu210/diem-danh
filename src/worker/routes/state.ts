// GET /api/state — trả toàn bộ dữ liệu dạng DemoState (khớp frontend) để nạp 1 lần.
// Scope: admin thấy toàn trường; teacher chỉ lớp được phân công.
import { Hono } from "hono";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { all, selectIn } from "../lib/db";
import { isAdmin, teacherClassIds } from "../lib/permissions";
import { authMiddleware } from "../middleware/auth";
import { getSettings } from "../lib/settings";
import { countsBySession } from "../lib/reports";
import { todayVN } from "../lib/time";
import {
  mapTeacher, mapClass, mapStudent, mapAssignment, mapSession, mapTerm, mapEnrollment, mapLeave,
  type UserRow, type ClassRow, type StudentRow, type AssignmentRow, type SessionRow, type TermRow, type TransferRow,
  type AttendanceStatus, type EnrollmentRow, type LeaveRow,
} from "../lib/map";

export const stateRoutes = new Hono<AppEnv>();
stateRoutes.use("*", authMiddleware);

// So sánh theo byte để khớp collation BINARY mặc định của SQLite (ORDER BY ... ASC).
const byBinary = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Giữ hàng đầu tiên theo id — cần khi selectIn chia lô làm DISTINCT lặp giữa các lô. */
function dedupeById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

stateRoutes.get("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const admin = isAdmin(user);

  const classIds = admin ? null : await teacherClassIds(db, user.id);

  // Users/teachers: mọi người thấy danh sách GV (để hiển thị tên GVCN, người tạo...).
  const users = await all<UserRow>(
    db,
    `SELECT id, email, full_name, phone, role, status, teacher_code, subjects, avatar_key FROM dd_users ORDER BY full_name`,
  );

  // Classes
  let classRows: ClassRow[];
  if (admin) {
    classRows = await all<ClassRow>(db, `SELECT id, code, name, grade, school_year, status, room, homeroom_teacher_id, updated_at FROM dd_classes ORDER BY grade, code`);
  } else {
    classRows = await selectIn<ClassRow>(db, classIds!, (ph) => `SELECT id, code, name, grade, school_year, status, room, homeroom_teacher_id, updated_at FROM dd_classes WHERE id IN (${ph}) ORDER BY grade, code`);
    classRows.sort((a, b) => a.grade - b.grade || byBinary(a.code, b.code));
  }
  const visibleClassIds = classRows.map((r) => r.id);

  // Students ĐÃ GHI DANH trong các lớp thấy được (mô hình 1 HS nhiều lớp)
  let studentRows: StudentRow[] = [];
  let assignmentRows: AssignmentRow[] = [];
  let sessionRows: SessionRow[] = [];
  let transferRows: TransferRow[] = [];
  type EnrollJoined = EnrollmentRow & { student_name: string; student_code: string; class_name: string; class_code: string };
  type LeaveJoined = LeaveRow & { student_name: string; class_name: string | null };
  let enrollmentRows: EnrollJoined[] = [];
  let leaveRows: LeaveJoined[] = [];
  if (visibleClassIds.length > 0) {
    // DISTINCT theo lô: 1 HS học nhiều lớp có thể xuất hiện ở >1 lô → dedupe + sắp lại theo tên.
    studentRows = dedupeById(
      await selectIn<StudentRow>(db, visibleClassIds, (ph) => `SELECT DISTINCT st.id, st.student_code, st.full_name, st.class_id, st.date_of_birth, st.gender, st.guardian_name, st.guardian_phone, st.status, st.note, st.avatar_key FROM dd_students st JOIN dd_enrollments e ON e.student_id = st.id WHERE e.class_id IN (${ph}) AND e.status = 'active' ORDER BY st.full_name`),
    );
    studentRows.sort((a, b) => byBinary(a.full_name, b.full_name));
    assignmentRows = await selectIn<AssignmentRow>(db, visibleClassIds, (ph) => `SELECT class_id, user_id, role, subject FROM dd_class_teachers WHERE class_id IN (${ph})`);
    sessionRows = await selectIn<SessionRow>(db, visibleClassIds, (ph) => `SELECT id, class_id, session_date, label, shift, status, created_by, teacher_id, note, updated_at FROM dd_sessions WHERE class_id IN (${ph}) ORDER BY session_date DESC, updated_at DESC`);
    enrollmentRows = await selectIn<EnrollJoined>(db, visibleClassIds, (ph) => `SELECT e.id, e.student_id, e.class_id, e.fee_status, e.fee_amount, e.fee_note, e.status, e.joined_at, st.full_name AS student_name, st.student_code AS student_code, cl.name AS class_name, cl.code AS class_code FROM dd_enrollments e JOIN dd_students st ON st.id = e.student_id JOIN dd_classes cl ON cl.id = e.class_id WHERE e.class_id IN (${ph}) AND e.status = 'active' ORDER BY cl.grade, cl.code, st.full_name`);
    const studentIds = studentRows.map((s) => s.id);
    if (studentIds.length > 0) {
      // Chia lô theo student — mỗi HS nằm trọn 1 lô nên thứ tự moved_at trong từng HS vẫn đúng.
      transferRows = await selectIn<TransferRow>(db, studentIds, (ph) => `SELECT id, student_id, from_class_id, to_class_id, moved_at, moved_by, note FROM dd_class_transfers WHERE student_id IN (${ph}) ORDER BY moved_at DESC`);
      // LIMIT 500 chỉ đúng trong từng lô → gộp, sắp theo ngày giảm dần, cắt 500 toàn cục.
      leaveRows = (await selectIn<LeaveJoined>(db, studentIds, (ph) => `SELECT lv.id, lv.student_id, lv.class_id, lv.leave_date, lv.makeup_date, lv.reason, lv.status, lv.created_at, st.full_name AS student_name, cl.name AS class_name FROM dd_leave_requests lv JOIN dd_students st ON st.id = lv.student_id LEFT JOIN dd_classes cl ON cl.id = lv.class_id WHERE lv.student_id IN (${ph}) ORDER BY lv.leave_date DESC LIMIT 500`))
        .sort((a, b) => byBinary(b.leave_date, a.leave_date))
        .slice(0, 500);
    }
  }

  const termRows = await all<TermRow>(db, `SELECT id, name, school_year, start_date, end_date, status FROM dd_terms ORDER BY school_year DESC, name`);

  // Trạng thái điểm danh "hôm nay": lấy từ buổi hôm nay của mỗi lớp.
  const today = todayVN();
  const todaySessionIds = sessionRows.filter((s) => s.session_date === today).map((s) => s.id);
  const statusByStudent = new Map<string, AttendanceStatus>();
  if (todaySessionIds.length > 0) {
    const attRows = await selectIn<{ student_id: string; status: string }>(db, todaySessionIds, (ph) => `SELECT student_id, status FROM dd_attendance WHERE session_id IN (${ph})`);
    for (const a of attRows) statusByStudent.set(a.student_id, a.status as AttendanceStatus);
  }

  // Group transfers theo student
  const transfersByStudent = new Map<string, TransferRow[]>();
  for (const t of transferRows) {
    const sid = (t as unknown as { student_id: string }).student_id;
    const arr = transfersByStudent.get(sid) ?? [];
    arr.push(t);
    transfersByStudent.set(sid, arr);
  }

  const sessionCounts = await countsBySession(db, sessionRows.map((s) => s.id));

  const settings = await getSettings(db);

  const importRows = await all<{ id: string; entity_type: string; total_rows: number; success_rows: number; error_rows: number; created_at: string }>(
    db,
    `SELECT id, entity_type, total_rows, success_rows, error_rows, created_at FROM dd_import_runs ORDER BY created_at DESC LIMIT 30`,
  );
  const auditRows = await all<{ action: string; entity_type: string; created_at: string }>(
    db,
    `SELECT action, entity_type, created_at FROM dd_audit_logs ORDER BY created_at DESC LIMIT 60`,
  );

  return ok(c, {
    teachers: users.map(mapTeacher),
    classes: classRows.map(mapClass),
    students: studentRows.map((s) => mapStudent(s, statusByStudent.get(s.id) ?? "present", transfersByStudent.get(s.id))),
    assignments: assignmentRows.map((a) => mapAssignment(a)),
    sessions: sessionRows.map((s) => ({ ...mapSession(s), counts: sessionCounts.get(s.id) ?? { present: 0, late: 0, absent: 0, excused: 0, total: 0 } })),
    terms: termRows.map(mapTerm),
    enrollments: enrollmentRows.map((r) => mapEnrollment(r, { studentName: r.student_name, studentCode: r.student_code, className: r.class_name, classCode: r.class_code })),
    leaves: leaveRows.map((r) => mapLeave(r, { studentName: r.student_name, className: r.class_name ?? "" })),
    settings,
    imports: importRows.map((i) => ({ id: i.id, fileName: i.entity_type, total: i.total_rows, imported: i.success_rows, skipped: i.error_rows, createdAt: i.created_at })),
    audit: auditRows.map((a) => `${a.created_at.slice(11, 16)} - ${a.action} (${a.entity_type})`),
    me: user,
    today,
  });
});
