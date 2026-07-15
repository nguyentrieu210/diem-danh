// Cấu hình trường (admin). Nhận partial → merge → lưu.
import { Hono } from "hono";
import { z } from "zod";
import { tenantDb } from "../../../packages/tenancy-kit/src";
import type { AppEnv } from "../types";
import { ok } from "../lib/respond";
import { parseBody } from "../lib/validate";
import { writeAudit } from "../lib/audit";
import { authMiddleware } from "../middleware/auth";
import { requireAdmin } from "../middleware/permission";
import { ipOf } from "../lib/http";
import { getSettings, saveSettings } from "../lib/settings";

export const settingsRoutes = new Hono<AppEnv>();
settingsRoutes.use("*", authMiddleware);

const patchSchema = z
  .object({
    schoolName: z.string().max(160).optional(),
    schoolYear: z.string().max(20).optional(),
    autoLockTime: z.string().max(10).optional(),
    lateAfterMinutes: z.coerce.number().int().min(0).max(240).optional(),
    absenceAlertThreshold: z.coerce.number().int().min(0).max(100).optional(),
    allowTeacherEdit: z.boolean().optional(),
    notifyGuardian: z.boolean().optional(),
    studentPrefix: z.string().max(10).optional(),
    teacherPrefix: z.string().max(10).optional(),
    classPrefix: z.string().max(10).optional(),
    rooms: z.array(z.string().max(40)).max(200).optional(),
    shifts: z.array(z.string().max(40)).max(200).optional(),
    absenceReasons: z.array(z.string().max(60)).max(200).optional(),
  })
  .partial();

settingsRoutes.get("/", async (c) => {
  return ok(c, { settings: await getSettings(tenantDb(c)) });
});

settingsRoutes.put("/", requireAdmin, async (c) => {
  const db = tenantDb(c);
  const user = c.get("user");
  const patch = await parseBody(c, patchSchema);
  const current = await getSettings(db);
  const merged = { ...current, ...patch };
  await saveSettings(db, merged, user.id);
  await writeAudit(db, { action: "settings.update", actor_user_id: user.id, entity_type: "Settings", entity_id: "school", after: patch, ip: ipOf(c) });
  return ok(c, { settings: merged });
});
