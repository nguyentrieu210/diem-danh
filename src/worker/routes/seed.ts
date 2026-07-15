// Tạo dữ liệu mẫu (admin) — chỉ chạy khi trường chưa có lớp nào (idempotent nhẹ).
import { Hono } from "hono";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { one, run, type DB } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso, todayVN } from "../lib/time";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import type { AttendanceStatus } from "../lib/map";

export const seedRoutes = new Hono<AppEnv>();
seedRoutes.use("*", authMiddleware);

const TEACHERS = [
  { name: "Nguyễn Thị Hà", email: "ha.nguyen@truong.edu.vn", subjects: "Toán", code: "GV-0001" },
  { name: "Trần Văn Minh", email: "minh.tran@truong.edu.vn", subjects: "Ngữ Văn", code: "GV-0002" },
  { name: "Lê Thị Hồng", email: "hong.le@truong.edu.vn", subjects: "Tiếng Anh", code: "GV-0003" },
  { name: "Phạm Quốc Bảo", email: "bao.pham@truong.edu.vn", subjects: "Vật Lý", code: "GV-0004" },
];
const CLASSES = [
  { code: "10A1", name: "Lớp 10A1", grade: 10, room: "P.201" },
  { code: "10A2", name: "Lớp 10A2", grade: 10, room: "P.202" },
  { code: "11B1", name: "Lớp 11B1", grade: 11, room: "P.301" },
  { code: "12C1", name: "Lớp 12C1", grade: 12, room: "P.401" },
];
const FIRST = ["An", "Bình", "Chi", "Dũng", "Em", "Phúc", "Giang", "Hoa", "Khoa", "Lan", "My", "Nam", "Oanh", "Quân", "Sơn"];
const LAST = ["Nguyễn Văn", "Trần Thị", "Lê Hoàng", "Phạm Minh", "Vũ Thị", "Đặng Quốc"];

async function insertStudent(db: DB, code: string, name: string, classId: string, guardian: string, gender: string) {
  const now = nowIso();
  const id = genId("stu");
  await run(
    db,
    `INSERT INTO dd_students (id, student_code, full_name, class_id, gender, guardian_phone, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?, 'active', ?, ?)`,
    id, code, name, classId, gender, guardian, now, now,
  );
  return id;
}

seedRoutes.post("/demo", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const existing = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_classes`);
  if ((existing?.n ?? 0) > 0) return ok(c, { skipped: true, reason: "Đã có dữ liệu — bỏ qua seed." });

  const now = nowIso();
  const year = "2026-2027";

  // Học kỳ hiện hành
  await run(db, `INSERT INTO dd_terms (id, name, school_year, start_date, end_date, status, created_at, updated_at) VALUES (?, 'HK1', ?, ?, ?, 'active', ?, ?)`,
    genId("term"), year, `${year.slice(0, 4)}-09-05`, `${year.slice(0, 4)}-12-31`, now, now);

  // Giáo viên
  const teacherIds: string[] = [];
  for (const t of TEACHERS) {
    const id = genId("usr");
    await run(db, `INSERT INTO dd_users (id, email, full_name, role, status, teacher_code, subjects, created_at, updated_at) VALUES (?,?,?, 'subject_teacher', 'active', ?, ?, ?, ?)`,
      id, t.email, t.name, t.code, t.subjects, now, now);
    teacherIds.push(id);
  }

  // Lớp + GVCN + học sinh
  const classIds: string[] = [];
  let studentSeq = 1;
  const today = todayVN();
  for (let ci = 0; ci < CLASSES.length; ci++) {
    const cl = CLASSES[ci];
    const gvcn = teacherIds[ci % teacherIds.length];
    const classId = genId("cls");
    await run(db, `INSERT INTO dd_classes (id, code, name, grade, school_year, status, room, homeroom_teacher_id, created_at, updated_at) VALUES (?,?,?,?,?, 'active', ?, ?, ?, ?)`,
      classId, cl.code, cl.name, cl.grade, year, cl.room, gvcn, now, now);
    classIds.push(classId);
    await run(db, `INSERT INTO dd_class_teachers (class_id, user_id, role, created_at) VALUES (?,?, 'homeroom', ?)`, classId, gvcn, now);

    // 12 học sinh/lớp
    const studentIds: string[] = [];
    for (let s = 0; s < 12; s++) {
      const name = `${LAST[(studentSeq + s) % LAST.length]} ${FIRST[(studentSeq * 3 + s) % FIRST.length]}`;
      const code = `HS-${year.slice(0, 4)}-${String(studentSeq).padStart(4, "0")}`;
      const gender = s % 2 === 0 ? "male" : "female";
      const guardian = `09${String(10000000 + studentSeq * 7).slice(0, 8)}`;
      studentIds.push(await insertStudent(db, code, name, classId, guardian, gender));
      studentSeq++;
    }

    // Buổi điểm danh hôm nay + vài trạng thái vắng để có dữ liệu cảnh báo.
    const sessionId = genId("ses");
    await run(db, `INSERT INTO dd_sessions (id, class_id, session_date, label, shift, status, created_by, teacher_id, created_at, updated_at) VALUES (?,?,?, 'Sáng', 'morning', 'submitted', ?, ?, ?, ?)`,
      sessionId, classId, today, gvcn, gvcn, now, now);
    for (let s = 0; s < studentIds.length; s++) {
      let st: AttendanceStatus = "present";
      if (s === 1) st = "absent";
      else if (s === 3) st = "late";
      else if (s === 5) st = "excused";
      await run(db, `INSERT INTO dd_attendance (id, session_id, student_id, status, marked_by, marked_at, updated_at) VALUES (?,?,?,?,?,?,?)`,
        genId("att"), sessionId, studentIds[s], st, gvcn, now, now);
    }
  }

  await writeAudit(db, { action: "seed.demo", actor_user_id: user.id, entity_type: "System", entity_id: "demo", after: { classes: classIds.length, teachers: teacherIds.length }, ip: ipOf(c) });
  return ok(c, { skipped: false, classes: classIds.length, teachers: teacherIds.length, students: studentSeq - 1 }, 201);
});
