// Phân công GV ↔ lớp (admin). role chu_nhiem → cập nhật cả class.homeroom_teacher_id.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { assignmentRoleToDb, mapAssignment } from "../lib/map";

export const assignmentRoutes = new Hono<AppEnv>();
assignmentRoutes.use("*", authMiddleware);

const createSchema = z.object({
  classId: z.string().trim().min(1),
  teacherId: z.string().trim().min(1),
  role: z.enum(["chu_nhiem", "bo_mon"]),
  subject: z.string().trim().max(80).optional(),
});

assignmentRoutes.post("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  const dbRole = assignmentRoleToDb(body.role);

  const cls = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE id = ?`, body.classId);
  if (!cls) throw new ApiError("CLASS_NOT_FOUND", 404);
  const t = await one<{ id: string }>(db, `SELECT id FROM dd_users WHERE id = ?`, body.teacherId);
  if (!t) throw new ApiError("TEACHER_NOT_FOUND", 404);

  const dup = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_class_teachers WHERE class_id = ? AND user_id = ? AND role = ?`, body.classId, body.teacherId, dbRole);
  if (dup && dup.n > 0) throw new ApiError("ASSIGNMENT_EXISTS", 409);

  await run(
    db,
    `INSERT INTO dd_class_teachers (class_id, user_id, role, subject, created_at) VALUES (?,?,?,?,?)`,
    body.classId, body.teacherId, dbRole, body.subject ?? null, nowIso(),
  );
  if (dbRole === "homeroom") {
    await run(db, `UPDATE dd_classes SET homeroom_teacher_id = ?, updated_at = ? WHERE id = ?`, body.teacherId, nowIso(), body.classId);
  }
  await writeAudit(db, { action: "assignment.create", actor_user_id: user.id, entity_type: "Assignment", entity_id: `${body.classId}:${body.teacherId}:${dbRole}`, after: body, ip: ipOf(c) });
  return ok(c, { item: mapAssignment({ class_id: body.classId, user_id: body.teacherId, role: dbRole, subject: body.subject ?? null }) }, 201);
});

// DELETE /:classId/:userId/:role — gỡ phân công (role = chu_nhiem|bo_mon).
assignmentRoutes.delete("/:classId/:userId/:role", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const classId = c.req.param("classId");
  const userId = c.req.param("userId");
  const dbRole = assignmentRoleToDb(c.req.param("role"));
  await run(db, `DELETE FROM dd_class_teachers WHERE class_id = ? AND user_id = ? AND role = ?`, classId, userId, dbRole);
  if (dbRole === "homeroom") {
    await run(db, `UPDATE dd_classes SET homeroom_teacher_id = NULL, updated_at = ? WHERE id = ? AND homeroom_teacher_id = ?`, nowIso(), classId, userId);
  }
  await writeAudit(db, { action: "assignment.delete", actor_user_id: user.id, entity_type: "Assignment", entity_id: `${classId}:${userId}:${dbRole}`, ip: ipOf(c) });
  return ok(c, { ok: true });
});
