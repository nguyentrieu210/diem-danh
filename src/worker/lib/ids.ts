// Sinh id + cấp mã tuần tự atomic (UPDATE ... RETURNING trên dd_counters).
import { genId } from "../../../packages/tenancy-kit/src";
import { one, run, type DB } from "./db";
import { nowIso } from "./time";
import { ApiError } from "./errors";

export { genId };

export function pad(n: number, width = 4): string {
  return String(n).padStart(width, "0");
}

/** Sinh mã HS duy nhất: lặp bộ đếm cho tới khi gặp mã CHƯA dùng (bỏ qua dải mã seed/nhập tay đã tồn tại). */
export async function nextStudentCode(db: DB, prefix: string, schoolYear: string): Promise<string> {
  const yr = schoolYear.slice(0, 4);
  for (let i = 0; i < 300; i++) {
    const cand = `${prefix}-${yr}-${pad(await claimCounter(db, `student:${schoolYear}`))}`;
    const exists = await one<{ id: string }>(db, `SELECT id FROM dd_students WHERE student_code = ?`, cand);
    if (!exists) return cand;
  }
  return `${prefix}-${yr}-${genId().slice(0, 6).toUpperCase()}`;
}

/** Cấp số kế tiếp cho 1 counter (nguyên tử). name ví dụ 'teacher', 'student:2026-2027'. */
export async function claimCounter(db: DB, name: string): Promise<number> {
  await run(db, `INSERT INTO dd_counters (name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING`, name);
  const row = await one<{ value: number }>(
    db,
    `UPDATE dd_counters SET value = value + 1, updated_at = ? WHERE name = ? RETURNING value`,
    nowIso(),
    name,
  );
  if (!row) throw new ApiError("INTERNAL", 500, "Không cấp được mã tự động.");
  return row.value;
}
