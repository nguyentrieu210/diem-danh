// Đọc/ghi cấu hình trường (1 row dd_settings key='school', value_json = SchoolSettings JSON).
import { one, run, type DB } from "./db";
import { DEFAULT_SETTINGS, type SchoolSettings } from "./map";
import { nowIso } from "./time";

export async function getSettings(db: DB): Promise<SchoolSettings> {
  const row = await one<{ value_json: string }>(db, `SELECT value_json FROM dd_settings WHERE key = 'school'`);
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value_json) as Partial<SchoolSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(db: DB, s: SchoolSettings, updatedBy: string | null): Promise<void> {
  await run(
    db,
    `INSERT INTO dd_settings (key, value_json, updated_by, updated_at) VALUES ('school', ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    JSON.stringify(s),
    updatedBy,
    nowIso(),
  );
}
