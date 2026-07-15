// Thông báo in-app — fan-out mỗi người 1 dòng trong dd_notifications.
import { all, run, type DB } from "./db";
import { genId } from "./ids";
import { nowIso } from "./time";

export async function notify(
  db: DB,
  userIds: string[],
  n: { title: string; body: string },
): Promise<void> {
  const uniq = [...new Set(userIds)].filter(Boolean);
  if (uniq.length === 0) return;
  const now = nowIso();
  for (const uid of uniq) {
    await run(
      db,
      `INSERT INTO dd_notifications (id, recipient_user_id, channel, title, body, status, created_at)
       VALUES (?,?, 'in_app', ?, ?, 'queued', ?)`,
      genId("ntf"),
      uid,
      n.title,
      n.body,
      now,
    );
  }
}

/** Danh sách user cần nhận cảnh báo của 1 lớp: mọi admin + GV được phân công lớp đó. */
export async function recipientsForClass(db: DB, classId: string): Promise<string[]> {
  const admins = await all<{ id: string }>(db, `SELECT id FROM dd_users WHERE role = 'admin' AND status = 'active'`);
  const teachers = await all<{ user_id: string }>(db, `SELECT DISTINCT user_id FROM dd_class_teachers WHERE class_id = ?`, classId);
  return [...admins.map((a) => a.id), ...teachers.map((t) => t.user_id)];
}
