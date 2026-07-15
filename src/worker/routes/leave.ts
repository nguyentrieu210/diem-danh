// Báo nghỉ + dự định bù (v0.4).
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
import { assertClassAccess } from "../lib/permissions";
import { ipOf } from "../lib/http";
import { mapLeave, type LeaveRow } from "../lib/map";

export const leaveRoutes = new Hono<AppEnv>();
leaveRoutes.use("*", authMiddleware);

const SELECT_COLS = "id, student_id, class_id, leave_date, makeup_date, reason, status, created_at";

const createSchema = z.object({
  studentId: z.string().trim().min(1),
  classId: z.string().trim().optional(),
  leaveDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  makeupDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().trim().max(255).optional(),
});

leaveRoutes.post("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  if (body.classId) await assertClassAccess(db, user, body.classId);
  const st = await one<{ id: string }>(db, `SELECT id FROM dd_students WHERE id = ?`, body.studentId);
  if (!st) throw new ApiError("STUDENT_NOT_FOUND", 404);

  const id = genId("lv");
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_leave_requests (id, student_id, class_id, leave_date, makeup_date, reason, status, created_by, created_at, updated_at)
     VALUES (?,?,?,?,?,?, 'reported', ?, ?, ?)`,
    id, body.studentId, body.classId || null, body.leaveDate, body.makeupDate || null, body.reason ?? null, user.id, now, now,
  );
  const row = await one<LeaveRow>(db, `SELECT ${SELECT_COLS} FROM dd_leave_requests WHERE id = ?`, id);
  await writeAudit(db, { action: "leave.create", actor_user_id: user.id, entity_type: "Leave", entity_id: id, after: row, ip: ipOf(c) });
  return ok(c, { item: row ? mapLeave(row) : null }, 201);
});

const updateSchema = z.object({
  makeupDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  reason: z.string().trim().max(255).nullable().optional(),
  status: z.enum(["reported", "made_up", "cancelled"]).optional(),
});

leaveRoutes.put("/:id", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<LeaveRow>(db, `SELECT ${SELECT_COLS} FROM dd_leave_requests WHERE id = ?`, id);
  if (!before) throw new ApiError("NOT_FOUND", 404);
  if (before.class_id) await assertClassAccess(db, user, before.class_id);
  const body = await parseBody(c, updateSchema);

  const sets: string[] = [];
  const params: unknown[] = [];
  const put = (col: string, val: unknown) => { sets.push(`${col} = ?`); params.push(val); };
  if (body.makeupDate !== undefined) put("makeup_date", body.makeupDate || null);
  if (body.reason !== undefined) put("reason", body.reason || null);
  if (body.status !== undefined) put("status", body.status);
  put("updated_at", nowIso());
  params.push(id);
  await run(db, `UPDATE dd_leave_requests SET ${sets.join(", ")} WHERE id = ?`, ...params);
  const after = await one<LeaveRow>(db, `SELECT ${SELECT_COLS} FROM dd_leave_requests WHERE id = ?`, id);
  await writeAudit(db, { action: "leave.update", actor_user_id: user.id, entity_type: "Leave", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapLeave(after) : null });
});

leaveRoutes.delete("/:id", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<LeaveRow>(db, `SELECT ${SELECT_COLS} FROM dd_leave_requests WHERE id = ?`, id);
  if (!before) throw new ApiError("NOT_FOUND", 404);
  if (before.class_id) await assertClassAccess(db, user, before.class_id);
  await run(db, `DELETE FROM dd_leave_requests WHERE id = ?`, id);
  await writeAudit(db, { action: "leave.delete", actor_user_id: user.id, entity_type: "Leave", entity_id: id, before, ip: ipOf(c) });
  return ok(c, { ok: true });
});
