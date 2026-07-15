// Nhập học sinh từ Excel (admin). Tự tạo lớp nếu chưa có; upsert HS theo mã.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { one, run, type DB } from "../lib/db";
import { genId, nextStudentCode } from "../lib/ids";
import { nowIso } from "../lib/time";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { genderFromVN } from "../lib/map";
import { getSettings } from "../lib/settings";

export const importRoutes = new Hono<AppEnv>();
importRoutes.use("*", authMiddleware);

const rowSchema = z.object({
  code: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1).max(120),
  classCode: z.string().trim().max(40).optional(),
  className: z.string().trim().max(80).optional(),
  guardian: z.string().trim().max(30).optional(),
  birthday: z.string().trim().max(20).optional(),
  gender: z.string().trim().max(10).optional(),
});
const importSchema = z.object({
  fileName: z.string().trim().max(200).default("import.xlsx"),
  schoolYear: z.string().trim().regex(/^\d{4}-\d{4}$/).optional(),
  rows: z.array(rowSchema).min(1).max(2000),
});

async function ensureClass(db: DB, code: string | undefined, name: string | undefined, schoolYear: string): Promise<string | null> {
  const rawCode = (code ?? "").toUpperCase().trim();
  const rawName = (name ?? "").trim();
  if (rawCode) {
    const byCode = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE code = ?`, rawCode);
    if (byCode) return byCode.id;
  }
  if (rawName) {
    const byName = await one<{ id: string }>(db, `SELECT id FROM dd_classes WHERE name = ?`, rawName);
    if (byName) return byName.id;
  }
  const label = rawCode || rawName;
  if (!label) return null;
  const m = label.match(/^(\d{1,2})/);
  let grade = m ? Number(m[1]) : 6;
  if (!(grade >= 1 && grade <= 12)) grade = 6;
  const id = genId("cls");
  const now = nowIso();
  await run(
    db,
    `INSERT INTO dd_classes (id, code, name, grade, school_year, status, created_at, updated_at) VALUES (?,?,?,?,?, 'active', ?, ?)`,
    id, rawCode || label.toUpperCase(), rawName || label, grade, schoolYear, now, now,
  );
  return id;
}

importRoutes.post("/students", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const body = await parseBody(c, importSchema);
  const settings = await getSettings(db);
  const schoolYear = body.schoolYear ?? settings.schoolYear;

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const [idx, row] of body.rows.entries()) {
    try {
      const classId = await ensureClass(db, row.classCode, row.className, schoolYear);
      if (!classId) { skipped++; errors.push(`Dòng ${idx + 1}: thiếu lớp`); continue; }

      const code = (row.code ?? "").trim();
      const existing = code ? await one<{ id: string }>(db, `SELECT id FROM dd_students WHERE student_code = ?`, code) : null;
      const now = nowIso();
      if (existing) {
        await run(
          db,
          `UPDATE dd_students SET full_name = ?, class_id = ?, guardian_phone = COALESCE(?, guardian_phone), date_of_birth = COALESCE(?, date_of_birth), gender = COALESCE(?, gender), updated_at = ? WHERE id = ?`,
          row.name, classId, row.guardian ?? null, row.birthday || null, genderFromVN(row.gender) , now, existing.id,
        );
        skipped++;
      } else {
        const finalCode = code || (await nextStudentCode(db, settings.studentPrefix || "HS", schoolYear));
        await run(
          db,
          `INSERT INTO dd_students (id, student_code, full_name, class_id, date_of_birth, gender, guardian_phone, status, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?, 'active', ?, ?)`,
          genId("stu"), finalCode, row.name, classId, row.birthday || null, genderFromVN(row.gender), row.guardian ?? null, now, now,
        );
        imported++;
      }
    } catch (e) {
      skipped++;
      errors.push(`Dòng ${idx + 1}: ${(e as Error).message ?? "lỗi"}`);
    }
  }

  const runId = genId("imp");
  await run(
    db,
    `INSERT INTO dd_import_runs (id, entity_type, status, total_rows, success_rows, error_rows, error_json, created_by, created_at, finished_at)
     VALUES (?,?, 'completed', ?, ?, ?, ?, ?, ?, ?)`,
    runId, body.fileName, body.rows.length, imported, skipped, errors.length ? JSON.stringify(errors.slice(0, 100)) : null, user.id, nowIso(), nowIso(),
  );
  await writeAudit(db, { action: "import.students", actor_user_id: user.id, entity_type: "Import", entity_id: runId, after: { imported, skipped, total: body.rows.length }, ip: ipOf(c) });
  return ok(c, { id: runId, fileName: body.fileName, total: body.rows.length, imported, skipped, errors: errors.slice(0, 20) }, 201);
});
