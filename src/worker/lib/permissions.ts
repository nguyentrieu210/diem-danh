// RBAC DiemDanh: role phẳng (admin|teacher) + scope quan hệ (GV chỉ lớp được phân công).
import { all, one, type DB } from "./db";
import { ApiError } from "./errors";
import type { AuthUser } from "../types";

export function isAdmin(user: AuthUser): boolean {
  return user.appRole === "admin";
}

/** Danh sách class_id mà GV được phân công (chủ nhiệm hoặc bộ môn). */
export async function teacherClassIds(db: DB, userId: string): Promise<string[]> {
  const rows = await all<{ class_id: string }>(
    db,
    `SELECT DISTINCT class_id FROM dd_class_teachers WHERE user_id = ?`,
    userId,
  );
  return rows.map((r) => r.class_id);
}

/** Admin: toàn quyền. GV: chỉ lớp được phân công, không thì 403. */
export async function assertClassAccess(db: DB, user: AuthUser, classId: string): Promise<void> {
  if (isAdmin(user)) return;
  const row = await one<{ n: number }>(
    db,
    `SELECT COUNT(*) AS n FROM dd_class_teachers WHERE user_id = ? AND class_id = ?`,
    user.id,
    classId,
  );
  if (!row || row.n === 0) throw new ApiError("NO_CLASS_ACCESS", 403);
}
