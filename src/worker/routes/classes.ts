// Lớp học — tạo/sửa (admin). GVCN đồng bộ cả cột denormalize lẫn dd_class_teachers(role='homeroom').
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, run } from "../lib/db";
import { genId, claimCounter, pad } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { mapClass, type ClassRow } from "../lib/map";

export const classRoutes = new Hono<AppEnv>();
classRoutes.use("*", authMiddleware);

const SELECT_COLS = "id, code, name, grade, school_year, status, room, homeroom_teacher_id, updated_at";

async function syncHomeroom(db: ReturnType<typeof tenantDb>, classId: string, teacherId: string | null) {
  await run(db, `DELETE FROM dd_class_teachers WHERE class_id = ? AND role = 'homeroom'`, classId);
  if (teacherId) {
    await run(
      db,
      `INSERT INTO dd_class_teachers (class_id, user_id, role, created_at) VALUES (?,?, 'homeroom', ?)
       ON CONFLICT(class_id, user_id, role) DO NOTHING`,
      classId, teacherId, nowIso(),
    );
  }
}

const createSchema = z.object({
  code: z.string().trim().max(32).optional(),
  name: z.string().trim().min(1).max(80),
  grade: z.coerce.number().int().min(1).max(12),
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/),
  homeroomTeacherId: z.string().trim().optional(),
  room: z.string().trim().max(32).optional(),
});

classRoutes.post("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);

  let code = (body.code ?? "").toUpperCase().trim();
  if (!code) code = `${body.grade}A${pad(await claimCounter(db, `class:${body.grade}`), 1)}`;
  const dup = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE code = ?`, code);
  if (dup) throw new ApiError("UNIQUE_CONFLICT", 409, "Mã lớp đã tồn tại.");

  const id = genId("cls");
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_classes (id, code, name, grade, school_year, status, room, homeroom_teacher_id, created_at, updated_at)
     VALUES (?,?,?,?,?, 'active', ?, ?, ?, ?)`,
    id, code, body.name, body.grade, body.schoolYear, body.room ?? null, body.homeroomTeacherId || null, now, now,
  );
  if (body.homeroomTeacherId) await syncHomeroom(db, id, body.homeroomTeacherId);

  const created = await one<ClassRow>(db, `SELECT ${SELECT_COLS} FROM dd_classes WHERE id = ?`, id);
  await writeAudit(db, { action: "class.create", actor_user_id: user.id, entity_type: "Class", entity_id: id, after: created, ip: ipOf(c) });
  return ok(c, { item: created ? mapClass(created) : null }, 201);
});

const updateSchema = z.object({
  code: z.string().trim().max(32).optional(),
  name: z.string().trim().min(1).max(80).optional(),
  grade: z.coerce.number().int().min(1).max(12).optional(),
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/).optional(),
  homeroomTeacherId: z.string().trim().optional(),
  room: z.string().trim().max(32).optional(),
  status: z.enum(["active", "archived"]).optional(),
});

classRoutes.put("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<ClassRow>(db, `SELECT ${SELECT_COLS} FROM dd_classes WHERE id = ?`, id);
  if (!before) throw new ApiError("CLASS_NOT_FOUND", 404);
  const body = await parseBody(c, updateSchema);

  if (body.code && body.code.toUpperCase() !== before.code) {
    const dup = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE code = ? AND id <> ?`, body.code.toUpperCase(), id);
    if (dup) throw new ApiError("UNIQUE_CONFLICT", 409, "Mã lớp đã tồn tại.");
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  const put = (col: string, val: unknown) => { sets.push(`${col} = ?`); params.push(val); };
  if (body.code !== undefined) put("code", body.code.toUpperCase());
  if (body.name !== undefined) put("name", body.name);
  if (body.grade !== undefined) put("grade", body.grade);
  if (body.schoolYear !== undefined) put("school_year", body.schoolYear);
  if (body.room !== undefined) put("room", body.room || null);
  if (body.homeroomTeacherId !== undefined) put("homeroom_teacher_id", body.homeroomTeacherId || null);
  if (body.status !== undefined) put("status", body.status);
  put("updated_at", nowIso());
  params.push(id);
  await run(db, `UPDATE dd_classes SET ${sets.join(", ")} WHERE id = ?`, ...params);
  if (body.homeroomTeacherId !== undefined) await syncHomeroom(db, id, body.homeroomTeacherId || null);

  const after = await one<ClassRow>(db, `SELECT ${SELECT_COLS} FROM dd_classes WHERE id = ?`, id);
  await writeAudit(db, { action: "class.update", actor_user_id: user.id, entity_type: "Class", entity_id: id, before, after, ip: ipOf(c) });
  return ok(c, { item: after ? mapClass(after) : null });
});

// DELETE /:id — LƯU TRỮ lớp (status=archived), không xóa cứng. Chặn nếu còn HS đang học.
classRoutes.delete("/:id", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const id = c.req.param("id");
  const before = await one<ClassRow>(db, `SELECT ${SELECT_COLS} FROM dd_classes WHERE id = ?`, id);
  if (!before) throw new ApiError("CLASS_NOT_FOUND", 404);
  const used = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM dd_students WHERE class_id = ? AND status = 'active'`, id);
  if (used && used.n > 0) throw new ApiError("CLASS_IN_USE", 409);
  await run(db, `UPDATE dd_classes SET status = 'archived', updated_at = ? WHERE id = ?`, nowIso(), id);
  await writeAudit(db, { action: "class.archive", actor_user_id: user.id, entity_type: "Class", entity_id: id, before, after: { status: "archived" }, ip: ipOf(c) });
  return ok(c, { ok: true });
});
