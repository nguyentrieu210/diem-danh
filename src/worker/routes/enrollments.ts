// Ghi danh HS ↔ lớp (nhiều-nhiều) + học phí theo từng lớp (v0.4 trung tâm).
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { assertClassAccess } from "../lib/permissions";
import { ipOf } from "../lib/http";
import { mapEnrollment, type EnrollmentRow } from "../lib/map";

export const enrollmentRoutes = new Hono<AppEnv>();
enrollmentRoutes.use("*", authMiddleware);

const SELECT_COLS = "id, student_id, class_id, fee_status, fee_amount, fee_note, status, joined_at";

// POST / — ghi danh 1 HS vào 1 lớp (upsert; đang 'left' thì kích hoạt lại).
const createSchema = z.object({
  studentId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
  feeAmount: z.coerce.number().int().min(0).optional(),
  feeStatus: z.enum(["unpaid", "paid", "partial", "waived"]).optional(),
  feeNote: z.string().trim().max(255).optional(),
});

enrollmentRoutes.post("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  await assertClassAccess(db, user, body.classId);

  const st = await one<{ id: string }>(db, `SELECT id FROM dd_students WHERE id = ?`, body.studentId);
  if (!st) throw new ApiError("STUDENT_NOT_FOUND", 404);
  const cls = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE id = ?`, body.classId);
  if (!cls) throw new ApiError("CLASS_NOT_FOUND", 404);

  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_enrollments (id, student_id, class_id, fee_status, fee_amount, fee_note, status, joined_at, created_at, updated_at)
     VALUES (?,?,?,?,?,?, 'active', ?, ?, ?)
     ON CONFLICT(student_id, class_id) DO UPDATE SET status = 'active', fee_status = excluded.fee_status, fee_amount = excluded.fee_amount, fee_note = excluded.fee_note, updated_at = excluded.updated_at`,
    genId("enr"), body.studentId, body.classId, body.feeStatus ?? "unpaid", body.feeAmount ?? 0, body.feeNote ?? null, now, now, now,
  );
  const row = await one<EnrollmentRow>(db, `SELECT ${SELECT_COLS} FROM dd_enrollments WHERE student_id = ? AND class_id = ?`, body.studentId, body.classId);
  await writeAudit(db, { action: "enrollment.create", actor_user_id: user.id, entity_type: "Enrollment", entity_id: row?.id ?? "", after: { studentId: body.studentId, classId: body.classId }, ip: ipOf(c) });
  return ok(c, { item: row ? mapEnrollment(row) : null }, 201);
});

// PUT /:id/fee — cập nhật học phí của 1 ghi danh.
const feeSchema = z.object({
  feeStatus: z.enum(["unpaid", "paid", "partial", "waived"]).optional(),
  feeAmount: z.coerce.number().int().min(0).optional(),
  feeNote: z.string().trim().max(255).nullable().optional(),
});

enrollmentRoutes.put("/:id/fee", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<EnrollmentRow>(db, `SELECT ${SELECT_COLS} FROM dd_enrollments WHERE id = ?`, id);
  if (!before) throw new ApiError("NOT_FOUND", 404);
  await assertClassAccess(db, user, before.class_id);
  const body = await parseBody(c, feeSchema);

  const sets: string[] = [];
  const params: unknown[] = [];
  const put = (col: string, val: unknown) => { sets.push(`${col} = ?`); params.push(val); };
  if (body.feeStatus !== undefined) put("fee_status", body.feeStatus);
  if (body.feeAmount !== undefined) put("fee_amount", body.feeAmount);
  if (body.feeNote !== undefined) put("fee_note", body.feeNote || null);
  put("updated_at", nowIso());
  params.push(id);
  await run(db, `UPDATE dd_enrollments SET ${sets.join(", ")} WHERE id = ?`, ...params);
  const after = await one<EnrollmentRow>(db, `SELECT ${SELECT_COLS} FROM dd_enrollments WHERE id = ?`, id);
  await writeAudit(db, { action: "enrollment.fee", actor_user_id: user.id, entity_type: "Enrollment", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapEnrollment(after) : null });
});

// DELETE /:id — gỡ ghi danh (admin).
enrollmentRoutes.delete("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<EnrollmentRow>(db, `SELECT ${SELECT_COLS} FROM dd_enrollments WHERE id = ?`, id);
  if (!before) throw new ApiError("NOT_FOUND", 404);
  await run(db, `DELETE FROM dd_enrollments WHERE id = ?`, id);
  await writeAudit(db, { action: "enrollment.delete", actor_user_id: user.id, entity_type: "Enrollment", entity_id: id, before, ip: ipOf(c) });
  return ok(c, { ok: true });
});
