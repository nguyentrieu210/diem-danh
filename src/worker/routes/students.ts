// Học sinh — tạo (admin/GVCN), chuyển lớp (ghi lịch sử), chuyển lớp hàng loạt.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId, nextStudentCode } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { assertClassAccess } from "../lib/permissions";
import { ipOf } from "../lib/http";
import { mapStudent, genderFromVN, learningToDb, type StudentRow } from "../lib/map";
import { getSettings } from "../lib/settings";

export const studentRoutes = new Hono<AppEnv>();
studentRoutes.use("*", authMiddleware);

const SELECT_COLS =
  "id, student_code, full_name, class_id, date_of_birth, gender, guardian_name, guardian_phone, status, note, avatar_key";

const createSchema = z.object({
  code: z.string().trim().max(32).optional(),
  name: z.string().trim().min(2).max(120),
  classId: z.string().trim().min(1),
  guardian: z.string().trim().max(20).optional(),
  guardianName: z.string().trim().max(120).optional(),
  birthday: z.string().trim().optional(),
  gender: z.enum(["Nam", "Nữ", "Khác"]).optional(),
  note: z.string().trim().max(500).optional(),
  learningStatus: z.enum(["dang_hoc", "nghi", "chuyen_truong"]).optional(),
});

studentRoutes.post("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  await assertClassAccess(db, user, body.classId);

  const cls = await one<{ id: string; school_year: string }>(db, `SELECT id, school_year FROM dd_classes WHERE id = ?`, body.classId);
  if (!cls) throw new ApiError("CLASS_NOT_FOUND", 404);

  const settings = await getSettings(db);
  let code = (body.code ?? "").trim();
  if (code) {
    const dup = await one<{ id: string }>(db, `SELECT id FROM dd_students WHERE student_code = ?`, code);
    if (dup) throw new ApiError("UNIQUE_CONFLICT", 409, "Mã học sinh đã tồn tại.");
  } else {
    code = await nextStudentCode(db, settings.studentPrefix || "HS", cls.school_year);
  }

  const id = genId("stu");
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_students (id, student_code, full_name, class_id, date_of_birth, gender, guardian_name, guardian_phone, status, note, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, code, body.name, body.classId, body.birthday || null, genderFromVN(body.gender),
    body.guardianName ?? null, body.guardian ?? null, learningToDb(body.learningStatus ?? "dang_hoc"), body.note ?? null, now, now,
  );
  // Ghi danh HS vào lớp (nền cho mô hình nhiều lớp + học phí).
  await run(db, `INSERT INTO dd_enrollments (id, student_id, class_id, status, joined_at, created_at, updated_at) VALUES (?,?,?, 'active', ?, ?, ?) ON CONFLICT(student_id, class_id) DO NOTHING`, genId("enr"), id, body.classId, now, now, now);
  const created = await one<StudentRow>(db, `SELECT ${SELECT_COLS} FROM dd_students WHERE id = ?`, id);
  await writeAudit(db, { action: "student.create", actor_user_id: user.id, entity_type: "Student", entity_id: id, after: created, ip: ipOf(c) });
  return ok(c, { item: created ? mapStudent(created, "present") : null }, 201);
});

const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    guardian: z.string().trim().max(20).nullable().optional(),
    guardianName: z.string().trim().max(120).nullable().optional(),
    birthday: z.string().trim().nullable().optional(),
    gender: z.enum(["Nam", "Nữ", "Khác"]).optional(),
    note: z.string().trim().max(500).nullable().optional(),
    learningStatus: z.enum(["dang_hoc", "nghi", "chuyen_truong"]).optional(),
    avatarKey: z.string().trim().max(200).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Không có trường nào để cập nhật." });

// PUT /:id — sửa hồ sơ HS (admin hoặc GV phụ trách lớp của HS). Gồm đánh dấu nghỉ/chuyển + ảnh.
studentRoutes.put("/:id", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<StudentRow>(db, `SELECT ${SELECT_COLS} FROM dd_students WHERE id = ?`, id);
  if (!before) throw new ApiError("STUDENT_NOT_FOUND", 404);
  await assertClassAccess(db, user, before.class_id);
  const body = await parseBody(c, updateSchema);

  const sets: string[] = [];
  const params: unknown[] = [];
  const put = (col: string, val: unknown) => { sets.push(`${col} = ?`); params.push(val); };
  if (body.name !== undefined) put("full_name", body.name);
  if (body.guardian !== undefined) put("guardian_phone", body.guardian || null);
  if (body.guardianName !== undefined) put("guardian_name", body.guardianName || null);
  if (body.birthday !== undefined) put("date_of_birth", body.birthday || null);
  if (body.gender !== undefined) put("gender", genderFromVN(body.gender));
  if (body.note !== undefined) put("note", body.note || null);
  if (body.learningStatus !== undefined) put("status", learningToDb(body.learningStatus));
  if (body.avatarKey !== undefined) put("avatar_key", body.avatarKey || null);
  put("updated_at", nowIso());
  params.push(id);
  await run(db, `UPDATE dd_students SET ${sets.join(", ")} WHERE id = ?`, ...params);

  const after = await one<StudentRow>(db, `SELECT ${SELECT_COLS} FROM dd_students WHERE id = ?`, id);
  await writeAudit(db, { action: "student.update", actor_user_id: user.id, entity_type: "Student", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapStudent(after, "present") : null });
});

async function doMove(db: ReturnType<typeof tenantDb>, actorId: string, actorName: string, studentId: string, toClassId: string, ip: string | null) {
  const st = await one<StudentRow>(db, `SELECT ${SELECT_COLS} FROM dd_students WHERE id = ?`, studentId);
  if (!st) throw new ApiError("STUDENT_NOT_FOUND", 404);
  if (st.class_id === toClassId) return st;
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_class_transfers (id, student_id, from_class_id, to_class_id, moved_at, moved_by, created_at) VALUES (?,?,?,?,?,?,?)`,
    genId("mv"), studentId, st.class_id, toClassId, now, actorId, now,
  );
  await run(db, `UPDATE dd_students SET class_id = ?, updated_at = ? WHERE id = ?`, toClassId, now, studentId);
  await run(db, `INSERT INTO dd_enrollments (id, student_id, class_id, status, joined_at, created_at, updated_at) VALUES (?,?,?, 'active', ?, ?, ?) ON CONFLICT(student_id, class_id) DO UPDATE SET status='active', updated_at=excluded.updated_at`, genId("enr"), studentId, toClassId, now, now, now);
  await writeAudit(db, { action: "student.move_class", actor_user_id: actorId, entity_type: "Student", entity_id: studentId, before: { class_id: st.class_id }, after: { class_id: toClassId }, ip });
  return { ...st, class_id: toClassId };
}

const moveSchema = z.object({ classId: z.string().trim().min(1) });

studentRoutes.put("/:id/move-class", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, moveSchema);
  await assertClassAccess(db, user, body.classId);
  const target = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE id = ?`, body.classId);
  if (!target) throw new ApiError("CLASS_NOT_FOUND", 404);
  const st = await doMove(db, user.id, user.full_name, c.req.param("id"), body.classId, ipOf(c));
  return ok(c, { item: mapStudent(st as StudentRow, "present") });
});

const bulkMoveSchema = z.object({ classId: z.string().trim().min(1), studentIds: z.array(z.string().trim().min(1)).min(1) });

studentRoutes.post("/bulk-move-class", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, bulkMoveSchema);
  await assertClassAccess(db, user, body.classId);
  const target = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE id = ?`, body.classId);
  if (!target) throw new ApiError("CLASS_NOT_FOUND", 404);
  let moved = 0;
  for (const sid of body.studentIds) {
    await doMove(db, user.id, user.full_name, sid, body.classId, ipOf(c));
    moved++;
  }
  return ok(c, { moved });
});
