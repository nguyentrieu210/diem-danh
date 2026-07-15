// Buổi điểm danh + bản ghi điểm danh. Điểm danh chỉ khi buổi chưa 'locked'.
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv, AuthUser } from "../types";
import { ok } from "../lib/respond";
import { ApiError } from "../lib/errors";
import { one, all, run, selectIn, type DB } from "../lib/db";
import { genId } from "../lib/ids";
import { nowIso, todayVN } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { assertClassAccess, isAdmin } from "../lib/permissions";
import { ipOf } from "../lib/http";
import { mapSession, ATTENDANCE_STATUSES, type SessionRow } from "../lib/map";
import { getSettings } from "../lib/settings";
import { unexcusedInMonth } from "../lib/reports";
import { notify, recipientsForClass } from "../lib/notify";

export const sessionRoutes = new Hono<AppEnv>();
sessionRoutes.use("*", authMiddleware);

const SELECT_COLS =
  "id, class_id, session_date, label, shift, status, created_by, teacher_id, note, updated_at";

function shiftFromLabel(label: string): "morning" | "afternoon" | "evening" | "period" {
  const l = label.toLowerCase();
  if (l.includes("sáng") || l.includes("sang")) return "morning";
  if (l.includes("chiều") || l.includes("chieu")) return "afternoon";
  if (l.includes("tối") || l.includes("toi")) return "evening";
  return "period";
}

async function loadSession(db: DB, id: string): Promise<SessionRow> {
  const s = await one<SessionRow>(db, `SELECT ${SELECT_COLS} FROM dd_sessions WHERE id = ?`, id);
  if (!s) throw new ApiError("SESSION_NOT_FOUND", 404);
  return s;
}

// POST / — get-or-create buổi theo (lớp, ngày, nhãn).
const createSchema = z.object({
  classId: z.string().trim().min(1),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  label: z.string().trim().min(1).max(50).default("Cả ngày"),
  note: z.string().trim().max(255).optional(),
});

sessionRoutes.post("/", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, createSchema);
  await assertClassAccess(db, user, body.classId);
  const date = body.date ?? todayVN();

  const existing = await one<SessionRow>(
    db,
    `SELECT ${SELECT_COLS} FROM dd_sessions WHERE class_id = ? AND session_date = ? AND COALESCE(label,'') = ?`,
    body.classId, date, body.label,
  );
  if (existing) return ok(c, { item: mapSession(existing), existed: true });

  const id = genId("ses");
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_sessions (id, class_id, session_date, label, shift, status, created_by, teacher_id, note, created_at, updated_at)
     VALUES (?,?,?,?,?, 'open', ?, ?, ?, ?, ?)`,
    id, body.classId, date, body.label, shiftFromLabel(body.label), user.id, user.id, body.note ?? null, now, now,
  );
  const created = await loadSession(db, id);
  await writeAudit(db, { action: "session.create", actor_user_id: user.id, entity_type: "Session", entity_id: id, after: created, ip: ipOf(c) });
  return ok(c, { item: mapSession(created), existed: false }, 201);
});

// Chuyển trạng thái buổi (submit/lock/reopen).
function makeTransition(action: string, to: "submitted" | "locked" | "open", stampSubmitted = false) {
  return async (c: Context<AppEnv>) => {
    const db = tenantDb(c);
    const user = c.get("user");
    const s = await loadSession(db, c.req.param("id") ?? "");
    await assertClassAccess(db, user, s.class_id);
    // Mở khóa buổi đã 'locked': chỉ admin.
    if (to === "open" && s.status === "locked" && !isAdmin(user)) throw new ApiError("PERMISSION_DENIED", 403);
    const now = nowIso();
    if (stampSubmitted) {
      await run(db, `UPDATE dd_sessions SET status = ?, submitted_at = ?, updated_at = ? WHERE id = ?`, to, now, now, s.id);
    } else {
      await run(db, `UPDATE dd_sessions SET status = ?, updated_at = ? WHERE id = ?`, to, now, s.id);
    }
    const after = await loadSession(db, s.id);
    await writeAudit(db, { action, actor_user_id: user.id, entity_type: "Session", entity_id: s.id, before: { status: s.status }, after: { status: to }, ip: ipOf(c) });
    return ok(c, { item: mapSession(after) });
  };
}

sessionRoutes.post("/:id/lock", makeTransition("session.lock", "locked"));

// Nộp buổi + bắn thông báo cảnh báo chuyên cần (HS vắng KP vượt ngưỡng trong tháng).
sessionRoutes.post("/:id/submit", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const s = await loadSession(db, c.req.param("id") ?? "");
  await assertClassAccess(db, user, s.class_id);
  const now = nowIso();
  await run(db, `UPDATE dd_sessions SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?`, now, now, s.id);
  await writeAudit(db, { action: "session.submit", actor_user_id: user.id, entity_type: "Session", entity_id: s.id, before: { status: s.status }, after: { status: "submitted" }, ip: ipOf(c) });
  try {
    const settings = await getSettings(db);
    const threshold = settings.absenceAlertThreshold ?? 3;
    const month = s.session_date.slice(0, 7);
    const unex = await unexcusedInMonth(db, [s.class_id], month);
    const over = [...unex.entries()].filter(([, n]) => n >= threshold);
    if (over.length) {
      const names = await selectIn<{ id: string; full_name: string }>(db, over.map(([id]) => id), (ph) => `SELECT id, full_name FROM dd_students WHERE id IN (${ph})`);
      const nameMap = new Map(names.map((n) => [n.id, n.full_name]));
      const list = over.map(([id, n]) => `${nameMap.get(id) ?? id} (${n} buổi)`).join(", ");
      const recips = await recipientsForClass(db, s.class_id);
      await notify(db, recips, { title: "Cảnh báo chuyên cần", body: `Tháng ${month}: ${list} vắng không phép ≥ ${threshold} buổi.` });
    }
  } catch {
    /* thông báo không được chặn nghiệp vụ nộp buổi */
  }
  const after = await loadSession(db, s.id);
  return ok(c, { item: mapSession(after) });
});

// Mở khóa buổi (admin nếu buổi đã 'locked') — nhập lý do, ghi audit.
sessionRoutes.post("/:id/reopen", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const s = await loadSession(db, c.req.param("id") ?? "");
  await assertClassAccess(db, user, s.class_id);
  if (s.status === "locked" && !isAdmin(user)) throw new ApiError("PERMISSION_DENIED", 403);
  let reason = "";
  try {
    const b = (await c.req.json()) as { reason?: unknown };
    if (typeof b?.reason === "string") reason = b.reason.slice(0, 255);
  } catch {
    /* body rỗng cũng được */
  }
  const now = nowIso();
  await run(db, `UPDATE dd_sessions SET status = 'open', updated_at = ? WHERE id = ?`, now, s.id);
  await writeAudit(db, { action: "session.reopen", actor_user_id: user.id, entity_type: "Session", entity_id: s.id, before: { status: s.status }, after: { status: "open", reason } , ip: ipOf(c) });
  const after = await loadSession(db, s.id);
  return ok(c, { item: mapSession(after) });
});

// GET /:id/attendance — danh sách HS của lớp + trạng thái (mặc định present nếu chưa ghi).
sessionRoutes.get("/:id/attendance", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const s = await loadSession(db, c.req.param("id"));
  await assertClassAccess(db, user, s.class_id);

  // Sĩ số lớp = học sinh ĐÃ GHI DANH vào lớp (mô hình 1 HS nhiều lớp).
  const students = await all<{ id: string; full_name: string; student_code: string }>(
    db,
    `SELECT st.id, st.full_name, st.student_code
       FROM dd_enrollments e JOIN dd_students st ON st.id = e.student_id
      WHERE e.class_id = ? AND e.status = 'active' AND st.status = 'active'
      ORDER BY st.full_name`,
    s.class_id,
  );
  const recorded = await all<{ student_id: string; status: string; note: string | null; minutes_late: number }>(
    db,
    `SELECT student_id, status, note, minutes_late FROM dd_attendance WHERE session_id = ?`,
    s.id,
  );
  const byId = new Map(recorded.map((r) => [r.student_id, r]));
  const items = students.map((st) => {
    const r = byId.get(st.id);
    return {
      studentId: st.id,
      name: st.full_name,
      code: st.student_code,
      status: (r?.status ?? "present") as string,
      note: r?.note ?? "",
      minutesLate: r?.minutes_late ?? 0,
    };
  });
  return ok(c, { session: mapSession(s), items });
});

// Upsert 1 bản ghi điểm danh.
async function upsertOne(db: DB, sessionId: string, studentId: string, status: string, note: string | null, userId: string) {
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_attendance (id, session_id, student_id, status, note, marked_by, marked_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)
     ON CONFLICT(session_id, student_id) DO UPDATE SET status = excluded.status, note = excluded.note, marked_by = excluded.marked_by, updated_at = excluded.updated_at`,
    genId("att"), sessionId, studentId, status, note, userId, now, now,
  );
}

async function guardEditable(db: DB, sessionId: string, user: AuthUser): Promise<SessionRow> {
  const s = await loadSession(db, sessionId);
  await assertClassAccess(db, user, s.class_id);
  if (s.status === "locked") throw new ApiError("SESSION_LOCKED", 409);
  return s;
}

const oneSchema = z.object({
  studentId: z.string().trim().min(1),
  status: z.enum(["present", "late", "absent", "excused"]),
  note: z.string().trim().max(255).optional(),
});

sessionRoutes.put("/:id/attendance/one", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, oneSchema);
  const s = await guardEditable(db, c.req.param("id"), user);
  await upsertOne(db, s.id, body.studentId, body.status, body.note ?? null, user.id);
  await writeAudit(db, { action: "attendance.mark", actor_user_id: user.id, entity_type: "Attendance", entity_id: `${s.id}:${body.studentId}`, after: { status: body.status }, ip: ipOf(c) });
  return ok(c, { ok: true });
});

const bulkSchema = z.object({
  studentIds: z.array(z.string().trim().min(1)).min(1),
  status: z.enum(["present", "late", "absent", "excused"]),
  note: z.string().trim().max(255).optional(),
});

sessionRoutes.put("/:id/attendance/bulk", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, bulkSchema);
  const s = await guardEditable(db, c.req.param("id"), user);
  for (const sid of body.studentIds) await upsertOne(db, s.id, sid, body.status, body.note ?? null, user.id);
  await writeAudit(db, { action: "attendance.bulk", actor_user_id: user.id, entity_type: "Session", entity_id: s.id, after: { status: body.status, count: body.studentIds.length }, ip: ipOf(c) });
  return ok(c, { updated: body.studentIds.length });
});

const replaceSchema = z.object({
  items: z.array(z.object({
    studentId: z.string().trim().min(1),
    status: z.enum(["present", "late", "absent", "excused"]),
    note: z.string().trim().max(255).optional(),
  })).min(1),
});

// PUT /:id/attendance — ghi cả buổi (danh sách items).
sessionRoutes.put("/:id/attendance", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, replaceSchema);
  const s = await guardEditable(db, c.req.param("id"), user);
  for (const it of body.items) {
    if (!ATTENDANCE_STATUSES.includes(it.status)) continue;
    await upsertOne(db, s.id, it.studentId, it.status, it.note ?? null, user.id);
  }
  await writeAudit(db, { action: "attendance.save", actor_user_id: user.id, entity_type: "Session", entity_id: s.id, after: { count: body.items.length }, ip: ipOf(c) });
  return ok(c, { updated: body.items.length });
});
