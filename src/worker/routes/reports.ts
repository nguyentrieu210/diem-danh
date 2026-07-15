// Báo cáo chuyên cần — tổng hợp SERVER-side (thay N-request client).
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { all, one, selectIn } from "../lib/db";
import { parseQuery } from "../lib/validate";
import { authMiddleware } from "../middleware/auth";
import { isAdmin, teacherClassIds, assertClassAccess } from "../lib/permissions";
import { getSettings } from "../lib/settings";
import { todayVN } from "../lib/time";
import { statsForClasses, unexcusedInMonth } from "../lib/reports";

export const reportRoutes = new Hono<AppEnv>();
reportRoutes.use("*", authMiddleware);

async function scopeClassIds(db: ReturnType<typeof tenantDb>, user: import("../types").AuthUser): Promise<string[]> {
  if (isAdmin(user)) {
    const rows = await all<{ id: string }>(db, `SELECT id FROM dd_classes WHERE status = 'active'`);
    return rows.map((r) => r.id);
  }
  return teacherClassIds(db, user.id);
}

const attendanceQuery = z.object({
  classId: z.string().trim().optional(),
  termId: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

reportRoutes.get("/attendance", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const q = parseQuery(c, attendanceQuery);
  const settings = await getSettings(db);

  let classIds: string[];
  if (q.classId) { await assertClassAccess(db, user, q.classId); classIds = [q.classId]; }
  else classIds = await scopeClassIds(db, user);

  let from = q.from;
  let to = q.to;
  if (q.termId) {
    const term = await one<{ start_date: string; end_date: string }>(db, `SELECT start_date, end_date FROM dd_terms WHERE id = ?`, q.termId);
    if (term) { from = term.start_date; to = term.end_date; }
  }

  const stats = await statsForClasses(db, classIds, from, to);
  // Mỗi ghi danh có class_id nằm trọn 1 lô → không trùng khi chia lô theo classIds.
  const students = await selectIn<{ id: string; student_code: string; full_name: string; class_id: string }>(
    db,
    classIds,
    (ph) => `SELECT st.id, st.student_code, st.full_name, e.class_id
           FROM dd_enrollments e JOIN dd_students st ON st.id = e.student_id
          WHERE e.class_id IN (${ph}) AND e.status = 'active' AND st.status = 'active'
          ORDER BY st.full_name`,
  );
  const classNames = new Map(
    (await selectIn<{ id: string; name: string }>(db, classIds, (ph) => `SELECT id, name FROM dd_classes WHERE id IN (${ph})`)).map((r) => [r.id, r.name]),
  );

  const threshold = settings.absenceAlertThreshold ?? 3;
  const rows = students.map((s) => {
    const st = stats.get(s.id) ?? { present: 0, late: 0, absent: 0, excused: 0, total: 0, rate: 100 };
    return {
      studentId: s.id,
      code: s.student_code,
      name: s.full_name,
      classId: s.class_id,
      className: classNames.get(s.class_id) ?? "",
      present: st.present, late: st.late, absent: st.absent, excused: st.excused,
      total: st.total, rate: st.rate,
      warn: st.absent >= threshold,
    };
  });
  return ok(c, { rows, threshold, from: from ?? null, to: to ?? null });
});

reportRoutes.get("/dashboard", async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const settings = await getSettings(db);
  const classIds = await scopeClassIds(db, user);
  const today = todayVN();
  const month = today.slice(0, 7);
  const threshold = settings.absenceAlertThreshold ?? 3;

  if (classIds.length === 0) {
    return ok(c, { classesNotMarked: 0, absentToday: 0, sessionsMarkedToday: 0, warnCount: 0, warnStudents: [], trend: [] });
  }
  const marked = await selectIn<{ class_id: string }>(db, classIds, (ph) => `SELECT DISTINCT class_id FROM dd_sessions WHERE class_id IN (${ph}) AND session_date = ?`, { trailing: [today] });
  const markedSet = new Set(marked.map((m) => m.class_id));
  const classesNotMarked = classIds.filter((id) => !markedSet.has(id)).length;

  // COUNT(DISTINCT student) không cộng dồn được qua lô (1 HS học nhiều lớp) → lấy id rồi gộp bằng Set.
  const absStudents = await selectIn<{ student_id: string }>(db, classIds, (ph) => `SELECT DISTINCT a.student_id FROM dd_attendance a JOIN dd_sessions s ON s.id = a.session_id WHERE s.class_id IN (${ph}) AND s.session_date = ? AND a.status IN ('absent','excused')`, { trailing: [today] });
  const absentToday = new Set(absStudents.map((r) => r.student_id)).size;

  // COUNT(*) buổi: mỗi buổi thuộc đúng 1 lô nên cộng dồn số đếm từng lô là chính xác.
  const sesRows = await selectIn<{ n: number }>(db, classIds, (ph) => `SELECT COUNT(*) AS n FROM dd_sessions WHERE class_id IN (${ph}) AND session_date = ? AND status IN ('submitted','approved','locked')`, { trailing: [today] });
  const sessionsMarkedToday = sesRows.reduce((s, r) => s + r.n, 0);

  const unexcused = await unexcusedInMonth(db, classIds, month);
  const warnIds = [...unexcused.entries()].filter(([, n]) => n >= threshold).map(([id]) => id);
  let warnStudents: { id: string; name: string; count: number }[] = [];
  if (warnIds.length) {
    const names = await selectIn<{ id: string; full_name: string; class_id: string }>(db, warnIds, (ph) => `SELECT id, full_name, class_id FROM dd_students WHERE id IN (${ph})`);
    warnStudents = names.map((s) => ({ id: s.id, name: s.full_name, count: unexcused.get(s.id) ?? 0 }));
  }

  // Xu hướng 7 ngày gần nhất (tỷ lệ có mặt theo ngày). GROUP BY ngày phải gộp qua các lô lớp.
  const trendRows = await selectIn<{ d: string; present: number; total: number }>(
    db,
    classIds,
    (ph) => `SELECT s.session_date AS d,
            SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS present,
            COUNT(*) AS total
       FROM dd_attendance a JOIN dd_sessions s ON s.id = a.session_id
      WHERE s.class_id IN (${ph}) AND s.session_date >= date(?, '-6 day')
      GROUP BY s.session_date`,
    { trailing: [today] },
  );
  const trendByDate = new Map<string, { present: number; total: number }>();
  for (const r of trendRows) {
    const t = trendByDate.get(r.d) ?? { present: 0, total: 0 };
    t.present += r.present;
    t.total += r.total;
    trendByDate.set(r.d, t);
  }
  const trend = [...trendByDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([date, t]) => ({ date, rate: t.total > 0 ? Math.round((t.present / t.total) * 1000) / 10 : 0 }));

  return ok(c, {
    classesNotMarked,
    absentToday,
    sessionsMarkedToday,
    warnCount: warnIds.length,
    warnStudents,
    trend,
  });
});
